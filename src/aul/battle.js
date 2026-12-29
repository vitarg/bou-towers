import { behindGate, createSites, heroStart, income, nearestSite, onTrail, purchase, ride, spawn, travel, troopGoal, troopStart } from './map.js'

export const waves = [
  {at:0,lane:'ford',count:4,heavy:0},
  {at:10,lane:'pass',count:3,heavy:0},
  {at:22,lane:'ford',count:5,heavy:2},
  {at:34,lane:'pass',count:3,heavy:1},
]
const arrivals = waves.flatMap(({at,lane,count,heavy}) => Array.from({length:count}, (_,i) => ({
  at:at + .7*i, lane, heavy:i<heavy, z:(lane==='ford'?1:-1)*(spawn.z + (i%2 ? .4 : -.5)),
})))
const step = 1/60
const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
const decay = t => t <= step + 1e-8 ? 0 : t-step
const formation = [[-.5,-.35], [0,.45], [.5,-.35]]
function position(point, i, hero) {
  // When the rider stops, keep the squad alongside the horse until it
  // moves clear of the rally point. Leave room for the open gate leaves.
  if (hero && dist(hero,point)<1.5 && !onTrail(hero)) {
    if (point.x<6.8 && Math.abs(point.z)>=3.9) {
      const lane=Math.sign(point.z)
      return {x:Math.max(point.x,hero.x)+(i===1?1.9:1.13),z:lane*(4.08+i*.58)}
    }
    return {x:point.x+(i-1)*.86,z:point.z+(hero.z>point.z+.2 || point.z>2?-1:1)*1.5}
  }
  const [dx,dz] = formation[i]
  return {x:point.x+dx, z:point.z+dz}
}

function fighter(point, hp, yaw) {
  return {...point, hp, maxHp:hp, yaw, speed:0, lastAttack:-Infinity}
}

function nearest(from, candidates, range=Infinity) {
  let target = null
  for (const candidate of candidates) {
    if (!candidate.hp) continue
    const distance = dist(from,candidate)
    if (distance < range || (!target && distance === range)) {
      target = candidate
      range = distance
    }
  }
  return target
}

// Slide past a neighbour at a bend, queue up behind one blocking the road.
function march(unit,goal,speed,ranks) {
  const next = {x:unit.x,z:unit.z}
  travel(next,goal,speed*step)
  for (const other of ranks) {
    if (other === unit || !other.hp) continue
    const gap = dist(next,other)
    if (gap && gap < .7) {
      next.x = other.x + (next.x-other.x)*.7/gap
      next.z = other.z + (next.z-other.z)*.7/gap
    }
  }
  travel(unit,next,speed*step)
}

export class AulBattle {
  constructor(emit=()=>{}) {
    this.emit = emit
    this.time = 0
    this.phase = 'day'
    this.phaseTime = 0
    this.gold = 6
    this.sites = createSites()
    this.home = this.sites.find(s => s.kind === 'home')
    this.homeHp = this.home.hp
    this.lastLane = null
    this.losses = []
    this.hero = {...fighter(heroStart,75,-Math.PI/2), cooldown:0, wounded:0, run:0, lastCharge:-Infinity}
    this.mark = null
    this.guards = formation.map((_,i) => fighter(position(troopStart,i),50,-Math.PI/2))
    this.following = false
    this.flag = {...troopStart}
    this.enemies = []
    this.spawned = 0
    this.income = null
  }

  get target() {
    if (!this.hero.hp) return null
    if (this.mark?.hp && dist(this.hero,this.mark)<=4.5) return this.mark
    return nearest(this.hero,this.enemies,4.5)
  }

  designate(enemy) {
    if (this.phase!=='night' || !this.hero.hp) return
    const previous=this.mark
    this.mark=enemy?.hp && this.enemies.includes(enemy) && enemy!==this.mark ? enemy : null
    if(previous!==this.mark)this.emit('mark',this.mark)
  }

  cycleTarget() {
    const nearby=this.enemies.filter(e=>dist(this.hero,e)<=4.5)
    if(nearby.length) this.designate(nearby[(nearby.indexOf(this.target)+1)%nearby.length])
  }

  buy(site) {
    if (this.phase !== 'day' || !site?.price || this.gold < site.price || nearestSite(this) !== site) return false
    this.gold -= site.price
    purchase(site)
    this.emit('built',site)
    return true
  }

  canCommand() {
    if (!this.hero.hp || (this.phase !== 'day' && this.phase !== 'night')) return false
    return this.following ? !onTrail(this.hero) : !!nearest(this.hero,this.guards,2)
  }

  command() {
    if (!this.canCommand()) return false
    this.following = !this.following
    this.flag = troopGoal(this.hero)
    this.emit('order',this.flag)
    return true
  }

  changePhase(phase) {
    this.phase = phase
    this.phaseTime = 0
  }

  startNight() {
    if (this.phase !== 'day') return false
    this.changePhase('dusk')
    return true
  }

  shoot() {
    const target = this.target
    if (this.phase !== 'night' || this.hero.cooldown || !target) return false
    this.hero.cooldown = 10
    this.resolve([{type:'shot', source:this.hero, target, damage:40}])
    return true
  }

  tick(dx=0,dz=0,gallop=false) {
    if (this.phase === 'morning' || this.phase === 'lost') return
    this.time += step
    this.phaseTime += step
    if (this.phase === 'dawn') {
      this.returnHome()
      return
    }
    if (this.phase === 'dusk' && this.phaseTime >= 2-1e-8) this.changePhase('night')
    const arrival = arrivals[this.spawned]
    if (this.phase === 'night' && arrival && arrival.at <= this.phaseTime+1e-8) {
      const {lane,heavy,z} = arrival
      this.enemies.push({...fighter({x:spawn.x,z},heavy?95:32,Math.PI/2), lane, heavy})
      this.spawned++
    }

    const hero = this.hero
    const heading=hero.yaw
    hero.cooldown = decay(hero.cooldown)
    if (hero.wounded) {
      const arrived = travel(hero,heroStart,5*step,true)
      hero.wounded = Math.max(arrived ? 0 : step, decay(hero.wounded))
      if (!hero.wounded) hero.hp = hero.maxHp
    } else {
      ride(hero,dx,dz,(gallop ? 5 : 3.5)*step)
    }
    const destination = this.following ? troopGoal(hero) : this.flag
    // On the shortcut the squad heads for the exit, but cannot plant its flag there yet.
    if (this.following && !onTrail(hero)) this.flag = destination
    const hits = []
    const nearby = this.following ? [] : this.enemies.filter(e => dist(this.flag,e)<=2)
    this.guards.forEach((guard,i) => {
      if (!guard.hp) return
      const target = nearest(guard,nearby.filter(e => !behindGate(guard,e,this.sites)))
      if (target && dist(guard,target) <= 1) {
        guard.speed = 0
        this.attack(hits,guard,target,12,1.2)
      } else march(guard,target ?? position(destination,i,hero),2,this.guards)
    })
    if (this.phase !== 'night') return
    this.charge(hits,gallop,heading)
    this.attack(hits,hero,this.target,14,1,'shot')
    for (const site of this.sites) {
      if (site.kind === 'tower' && site.hp) {
        this.attack(hits,site,nearest(site,this.enemies,5+site.r),16,1.4,'shot')
      }
    }
    const allies = [hero,...this.guards]
    for (const enemy of this.enemies) {
      if (this.time<enemy.staggerUntil) {
        enemy.speed=0
        continue
      }
      const building = this.sites.find(s => s.lane === enemy.lane && s.hp) ?? this.home
      const target = nearest(enemy,allies.filter(a => !behindGate(enemy,a,this.sites)),1)
      if (target || dist(enemy,building) <= 1+building.r) {
        enemy.speed = 0
        this.attack(hits,enemy,target ?? building,enemy.heavy?15:7,enemy.heavy?1.6:1.2)
      } else {
        this.advance(enemy,building)
      }
    }
    this.resolve(hits)
  }

  // Only a sustained forward gallop can break a line. Turning on the
  // spot, steering through the shortcut or backing up loses the run-up.
  charge(hits,gallop,heading) {
    const h=this.hero
    if (!gallop || !h.hp || h.speed<4.2 || onTrail(h) || Math.cos(h.yaw-heading)<.94) {
      h.run=0
      return
    }
    h.run+=Math.min(h.speed,5)*step
    if (h.run<1.6 || this.time-h.lastCharge<1.2) return
    const dx=Math.sin(h.yaw), dz=Math.cos(h.yaw)
    const target=nearest(h,this.enemies.filter(e=>{
      const x=e.x-h.x, z=e.z-h.z
      return x*dx+z*dz>0 && Math.abs(x*dz-z*dx)<.62 && !behindGate(h,e,this.sites)
    }),1.16)
    if(!target) return
    h.lastCharge=this.time
    h.run=0
    target.staggerUntil=this.time+(target.heavy?.28:.68)
    hits.push({type:'charge',source:h,target,damage:Math.round((target.heavy?12:24)*Math.min(1,h.speed/5))})
  }

  advance(enemy,building) {
    // Stay on the road until the turn towards the next occupied site.
    const turn = Math.min(5,building.x-1.6)
    const goal = enemy.x < turn ? {x:turn,z:enemy.z} : building
    march(enemy,goal,enemy.heavy?1:1.25,this.enemies)
  }

  attack(hits,source,target,damage,interval,type='hit') {
    if (!target || this.time-source.lastAttack < interval-1e-8) return
    source.lastAttack = this.time
    if (!source.speed) source.yaw = Math.atan2(target.x-source.x,target.z-source.z)
    hits.push({type,source,target,damage})
  }

  resolve(hits) {
    // Resolve every attack started on this step before deciding how the night ends.
    for (const {type,source,target,damage} of hits) {
      this.emit(type,source,target)
      if (!target.hp) continue
      target.lastHit = this.time
      target.hp = Math.max(0,target.hp-damage)
      if (target === this.home) this.lastLane = source.lane
      if (target.hp) continue
      if (target === this.hero) {
        target.wounded = 8
        this.following = false
        this.emit('wound',target,source)
      } else if (target.built) this.emit('ruin',target,source)
    }
    if (!this.mark?.hp || !this.hero.hp) this.mark=null
    if (!this.guards.some(g => g.hp)) this.following = false
    this.enemies = this.enemies.filter(e => e.hp)
    if (!this.home.hp) {
      this.recordLosses()
      this.changePhase('lost')
      this.emit('lost',this.home)
    } else if (this.spawned === arrivals.length && !this.enemies.length) {
      this.dawn()
    }
  }

  recordLosses() {
    this.homeHp = this.home.hp
    this.losses = this.sites.filter(s => s.built && !s.hp).map(s => s.id)
  }

  dawn() {
    this.recordLosses()
    const yard = income(this.home)
    const houses = this.sites.filter(s => s.kind === 'house').map(income)
    const mill = income(this.sites.find(s => s.kind === 'mill'))
    const total = yard + houses[0] + houses[1] + mill
    this.income = {yard,houses,mill,total}
    this.gold += total
    for (const site of this.sites) if (site.built) site.hp = site.maxHp
    this.following = false
    this.flag = {...troopStart}
    // Replacements leave the courtyard while the survivors walk home.
    this.guards=this.guards.map((g,i)=>g.hp?g:fighter({x:9.55,z:.5*i},50,-Math.PI/2))
    this.changePhase('dawn')
    this.emit('dawn')
  }

  returnHome() {
    const hero = this.hero
    let ready = travel(hero,heroStart,5*step,true)
    if (ready) {
      hero.hp = hero.maxHp
      hero.wounded = hero.cooldown = 0
    }
    this.guards.forEach((guard,i) => {
      const goal = position(this.flag,i)
      if (travel(guard,goal,2*step)) guard.hp = guard.maxHp
      else ready = false
    })
    if (ready && this.phaseTime >= 3-1e-8) this.changePhase('morning')
  }
}
