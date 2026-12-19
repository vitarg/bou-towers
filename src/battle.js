import { CatmullRomCurve3, Vector3 } from 'three'
import { maps, towers, units, heroes, heroKinds } from './campaign.js'
import { riverProfile } from './terrain.js'
import { heroPath } from './hero-path.js'

export const step = 1 / 60
export const kinds = Object.keys(towers)
export const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
export const cooldowns = [24,16]
export const heroRange = 4
export const onMap = p => Number.isFinite(p?.x) && Number.isFinite(p.z) && Math.abs(p.x)<=16 && Math.abs(p.z)<=8
const decay = (time,dt) => time<=dt+1e-8 ? 0 : time-dt

export function route(points) {
  const spline = new CatmullRomCurve3(points.map(([x,z]) => new Vector3(x,0,z)))
  spline.arcLengthDivisions = 600
  const length = spline.getLength()
  const samples = spline.getSpacedPoints(Math.ceil(length*12))
  const directions = samples.slice(1).map((b,i)=>{
    const a = samples[i]
    const yaw = Math.atan2(b.x-a.x,b.z-a.z)
    return {yaw, cos:Math.cos(yaw), sin:Math.sin(yaw)}
  })
  return {
    length, samples,
    at(s, offset=0, out={}) {
      const t = Math.min(1, Math.max(0, s/length)) * (samples.length - 1)
      const i = Math.min(samples.length - 2, Math.floor(t))
      const a = samples[i], b = samples[i+1]
      const {yaw,cos,sin} = directions[i]
      out.x = a.x+(b.x-a.x)*(t-i)+offset*cos
      out.z = a.z+(b.z-a.z)*(t-i)-offset*sin
      out.yaw = yaw
      return out
    },
  }
}

export function preview(map, wave) {
  return map.paths.map((_, path) => {
    const totals = {}
    for (const row of map.waves[wave]) if (row.path === path) totals[row.kind] = (totals[row.kind] || 0) + row.count
    return totals
  })
}

export class Battle {
  constructor(index, emit=()=>{}, painted=true) {
    this.map = maps[index]
    this.index = index
    this.emit = emit
    this.gold = this.map.coins
    this.hp = this.map.hp
    this.roads = this.map.paths.map(route)
    this.river = route(this.map.river).samples
    this.setTerrain(painted)
    this.pads = this.map.pads.map(([x,z],id)=>({x,z,id,tower:null}))
    this.wave = 0
    this.time = 0
    this.state = 'ready'
    this.paused = false
    this.kills = 0
    this.enemies = []
    this.shots = []
    this.leaks = []
    this.serial = 0
    const [x,z] = this.map.hero
    this.hero = {
      kind:'zelimkhan', x,z, goal:{x,z}, speed:0, yaw:.35, cd:0, lastAction:-1,
      cooldowns:[0,0], posts:[], area:null, trail:false,
      get support() { return decay(this.cooldowns[0],cooldowns[0]-6) },
      get areaTime() { return decay(this.cooldowns[1],cooldowns[1]-5) },
      get chime() { return this.kind==='idris' && this.support>0 },
    }
  }

  get ended() { return this.state === 'lost' || this.state === 'won' }

  selectHero(kind, completed=0) {
    const index = heroKinds.indexOf(kind)
    if (this.state!=='ready' || this.wave || index<0 || index>completed) return false
    this.hero.kind = kind
    return true
  }

  setTerrain(painted) {
    if (this.painted===painted) return
    this.painted = painted
    this.water = riverProfile(this.river,this.index,painted)
    this.heroGoal = heroPath(this,painted)
    if (this.hero) this.hero.goal = this.heroGoal(this.hero,this.hero.goal)
  }

  moveHero(point) {
    if (this.paused || this.ended || !onMap(point)) return false
    this.hero.goal = this.heroGoal(this.hero,point)
    this.hero.trail = false
    return true
  }

  watchPositions() {
    // Keep the preview and the actual posts clear of pads and the map edge.
    const h = this.hero, spots = []
    for (const [dx,dz] of [[-1,0],[1,0],[1,1],[-1,-1],[-1,1],[1,-1],[0,1],[0,-1]]) {
      const r = 1.6/Math.hypot(dx,dz)
      const post = {x:h.x+r*dx, z:h.z+r*dz}
      if (onMap(post)) spots.push(post)
    }
    const open = spots.filter(p=>this.pads.every(pad=>dist(pad,p)>=1.35))
    return (open.length>=2 ? open : spots).slice(0,2)
  }

  useSkill(slot, point) {
    const h = this.hero
    if (this.paused || this.state!=='active' || (slot!==0 && slot!==1) || h.cooldowns[slot]) return false
    if (slot===1) {
      if (!onMap(point)) return false
      if (h.kind==='zelimkhan') {
        this.moveHero(point)
        h.trail = true
      } else h.area = {x:point.x,z:point.z,range:heroes[h.kind].skills[1].range}
    } else if (h.kind==='leyla') {
      h.posts = this.watchPositions().map(p=>({...p,cd:0,yaw:h.yaw,lastAction:-1}))
    }
    h.cooldowns[slot] = cooldowns[slot]
    this.emit('skill',heroes[h.kind].skills[slot].icon)
    return true
  }

  walkHero(dt) {
    const h = this.hero, d = dist(h,h.goal)
    h.speed = 0
    if (d>0) {
      const {x,z} = h.goal
      h.speed = h.trail ? 15.6 : h.kind==='zelimkhan' && h.support && this.state==='active' ? 10.4 : 5.2
      h.yaw = Math.atan2(x-h.x,z-h.z)
      const fraction = h.speed*dt/d
      if (fraction<1) {
        h.x += (x-h.x)*fraction
        h.z += (z-h.z)*fraction
        return
      }
      h.x = x
      h.z = z
      h.speed = 0
    }
    h.trail = false
  }

  heroAttack(origin, dt) {
    origin.cd = decay(origin.cd,dt)
    if (origin.cd) return
    let target, nearest = Infinity
    for (const e of this.enemies) {
      if (e.hp<=e.reserved || dist(origin,e)>heroRange) continue
      const left = this.roads[e.path].length-e.progress
      if (left<nearest) { nearest=left; target=e }
    }
    if (origin!==this.hero) origin.cd = 1
    if (!target) return
    if (origin===this.hero) origin.cd = 32*step
    if (!origin.speed) origin.yaw = Math.atan2(target.x-origin.x,target.z-origin.z)
    origin.lastAction = this.time
    this.emit('assist',{origin,target})
    this.damage(target,18)
  }

  heroActions(dt) {
    const h = this.hero
    this.heroAttack(h,h.kind==='zelimkhan' && h.support ? 2*dt : dt)
    for (const post of h.posts) this.heroAttack(post,dt)
    for (let i=0;i<2;i++) h.cooldowns[i] = decay(h.cooldowns[i],dt)
    if (!h.support) h.posts.length = 0
    if (!h.areaTime) h.area = null
  }

  build(id, kind) {
    const pad = this.pads[id]
    if (this.ended || this.paused || pad.tower || this.gold < towers[kind].price) return false
    this.gold -= towers[kind].price
    pad.tower = {kind, level:0, cd:0, yaw: Math.PI*.12, lastShot:-1, shots:0, kills:0}
    this.emit('build',pad)
    return true
  }

  upgrade(id) {
    const pad = this.pads[id], t = pad.tower
    if (this.ended || this.paused || !t || t.level || this.gold < towers[t.kind].upgrade) return false
    this.gold -= towers[t.kind].upgrade
    t.level = 1
    t.cd = 0
    this.emit('upgrade',pad)
    return true
  }

  refund(id) {
    const t = this.pads[id].tower, def = towers[t.kind]
    return Math.floor((def.price + def.upgrade * t.level) * (t.shots ? .75 : 1))
  }

  sell(id) {
    const pad = this.pads[id]
    if (this.ended || this.paused || !pad.tower) return false
    this.gold += this.refund(id)
    pad.tower = null
    this.emit('sell',pad)
    return true
  }

  restore(opening) {
    if (opening?.map !== this.map || this.paused || this.wave || this.state !== 'ready' ||
        this.gold < opening.cost || this.pads.some(p=>p.tower)) return false
    for (const {id,kind,level} of opening.sites) {
      this.build(id,kind)
      if (level) this.upgrade(id)
    }
    return true
  }

  start() {
    if (this.paused || this.state !== 'ready') return false
    if (!this.wave) {
      // Copy the layout before the first shot, without live cooldowns or kills.
      const sites = this.pads.filter(p=>p.tower).map(({id,tower})=>({id,kind:tower.kind,level:tower.level}))
      if (sites.length) this.opening = {map:this.map,sites,cost:this.map.coins-this.gold}
    }
    this.state = 'active'
    this.started = this.time
    this.queue = []
    this.breaches = 0
    for (const row of this.map.waves[this.wave]) {
      for (let i=0; i<row.count; i++) this.queue.push({...row, at:row.start+i*row.gap})
    }
    this.queue.sort((a,b)=>a.at-b.at)
    this.count = this.queue.length
    this.emit('wave')
    return true
  }

  spawn({kind, path}) {
    const id = this.serial++
    const max = Math.round(units[kind].hp*(1 + this.wave*.095 + this.index*.115))
    const offset = (id%2 ? 1 : -1) * (units[kind].horse ? .19 : .31) * Math.sign(this.map.village[0])
    const e = { id, kind, path, hp:max, max, offset, progress:0, slow:1, pace:1, until:0,
      hit:-20, reserved:0, ...this.roads[path].at(0,offset) }
    this.enemies.push(e)
    this.emit('spawn',e)
  }

  attack(pad, dt) {
    const t = pad.tower
    t.cd -= this.hero.chime && dist(this.hero,pad)<=heroes.idris.skills[0].range ? dt*1.5 : dt
    if (t.cd > 0) return
    const {range, damage, delay, splash, slow} = towers[t.kind].levels[t.level]
    let best = -Infinity, target
    for (const e of this.enemies) {
      if (e.hp <= e.reserved || Math.abs(pad.x-e.x) > range || Math.abs(pad.z-e.z) > range) continue
      if (dist(pad,e) > range) continue
      // Самый близкий к воротам по времени, с приоритетом по типу цели.
      let score = -(this.roads[e.path].length - e.progress) / units[e.kind].speed
      if (t.kind === 'rifle') score += units[e.kind].horse ? 150 : e.kind === 'guard' ? 70 : 0
      if (slow && e.until > this.time + .6) score -= 2.8
      if (splash) {
        for (const other of this.enemies) {
          if (other.hp > other.reserved && dist(other,e) < splash) score += 3
        }
      }
      if (score > best) { best=score; target=e }
    }
    if (!target) return
    t.yaw = Math.atan2(target.x-pad.x,target.z-pad.z)
    t.cd = delay
    t.lastShot = this.time
    t.shots++
    const flight = t.kind === 'rifle' ? .06 : t.kind === 'archer' ? .23 : .34
    const hit = slow && target.kind==='guard' ? Math.ceil(damage*.45) : damage
    const shot = {pad, tower:t, target, damage:hit, slow, splash, time:this.time, flight}
    target.reserved += hit
    this.shots.push(shot)
    this.emit('fire',shot)
  }

  impact(shot) {
    const {target,damage,slow,splash,tower} = shot
    target.reserved -= damage
    this.emit('impact',shot)
    for (const e of splash ? this.enemies : [target]) {
      if (e.hp <= 0 || (splash && dist(e,target) > splash)) continue
      if (slow) {
        e.slow = Math.min(e.slow,slow)
        e.until = this.time+1.6
      }
      this.damage(e,damage,tower)
    }
  }

  damage(e,amount,tower) {
    const {kind,area} = this.hero
    if (kind==='idris' && area && dist(e,area)<=area.range) amount = Math.round(amount*1.2)
    e.hit = this.time
    e.hp -= amount
    if (e.hp<=0) {
      this.gold += units[e.kind].gold
      this.kills++
      if (tower) tower.kills++
      this.emit('kill',e)
    }
  }

  tick(dt=step) {
    if (this.paused || this.ended) return
    this.time += dt
    this.walkHero(dt)
    if (this.state !== 'active') return
    while (this.queue.length && this.queue[0].at <= this.time-this.started) this.spawn(this.queue.shift())
    const block = this.hero.kind==='leyla' && this.hero.area
    for (const e of this.enemies) {
      if (e.until <= this.time) e.slow=1
      e.pace = block && dist(e,block)<=block.range ? Math.min(e.slow,e.kind==='officer'?.8:.5) : e.slow
      e.progress += units[e.kind].speed * dt * e.pace
      const road = this.roads[e.path]
      road.at(e.progress,e.offset,e)
      if (e.progress >= road.length) {
        e.hp = 0
        this.hp = Math.max(0, this.hp-units[e.kind].damage)
        this.leaks.push(e)
        this.breaches++
        this.emit('leak',e)
        if (!this.hp) { this.state='lost'; this.emit('lose',e); return }
      }
    }
    if (this.shots.length) {
      this.shots = this.shots.filter(shot=>{
        if (this.time < shot.time + shot.flight) return true
        this.impact(shot)
        return false
      })
    }
    for (const pad of this.pads) if (pad.tower) this.attack(pad,dt)
    this.heroActions(dt)
    if (this.enemies.some(e=>e.hp<=0)) this.enemies = this.enemies.filter(e=>e.hp>0)
    if (!this.queue.length && !this.enemies.length && !this.shots.length) {
      this.hero.trail = false
      this.gold += this.map.bonus
      if (this.wave === this.map.waves.length-1) {
        this.state='won'
        this.emit('win')
      } else {
        this.wave++
        this.state='ready'
        this.emit('clear')
      }
    }
  }
}
