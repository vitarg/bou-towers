import { CatmullRomCurve3, Vector3 } from 'three'
import { maps, towers, units, heroes, availableHeroes } from './campaign.js'
import { riverProfile } from './terrain.js'
import { heroPath } from './hero-path.js'

export const step = 1 / 60
export const kinds = Object.keys(towers)
export const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z)
export const cooldowns = [24,16]
export const heroRange = 4
export const heroDelay = 32*step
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
    this.pads = this.map.pads.map(([x,z],id)=>({x,z,id,tower:null}))
    this.wave = 0
    this.time = 0
    this.state = 'ready'
    this.paused = false
    this.kills = 0
    this.enemies = []
    this.shots = []
    this.leaks = []
    this.alerts = []
    this.serial = 0
    const [kind] = availableHeroes(index)
    const [x,z] = this.map.hero ?? []
    this.hero = kind ? {
      kind, x,z, path:[{x,z}], speed:0, yaw:.35, cd:0, lastAction:-1,
      cooldowns:[0,0], area:null, trail:false,
      get goal() { return this.path.at(-1) },
      get support() { return decay(this.cooldowns[0],cooldowns[0]-6) },
      get areaTime() { return decay(this.cooldowns[1],cooldowns[1]-5) },
      get chime() { return this.kind==='idris' && this.support>0 },
    } : null
    this.setTerrain(painted)
  }

  get ended() { return this.state === 'lost' || this.state === 'won' }

  selectHero(kind) {
    if (this.state!=='ready' || this.wave || !availableHeroes(this.index).includes(kind)) return false
    this.hero.kind = kind
    return true
  }

  setTerrain(painted) {
    if (this.painted===painted) return
    this.painted = painted
    this.water = riverProfile(this.river,this.index,painted)
    if (!this.hero) return
    this.findPath = heroPath(this,painted)
    this.reroute()
  }

  reroute() {
    const h = this.hero
    if (h) h.path = this.findPath(h,h.goal)
  }

  moveHero(point) {
    if (!this.hero || this.paused || this.ended || !onMap(point)) return false
    this.hero.path = this.findPath(this.hero,point)
    this.hero.trail = false
    return true
  }

  useSkill(slot, point) {
    const h = this.hero
    if (!h || this.paused || this.state!=='active' || (slot!==0 && slot!==1) || h.cooldowns[slot]) return false
    if (slot===1) {
      if (!onMap(point)) return false
      if (h.kind==='zelimkhan') {
        this.moveHero(point)
        h.trail = true
      } else h.area = {x:point.x,z:point.z,range:heroes[h.kind].skills[1].range}
    }
    h.cooldowns[slot] = cooldowns[slot]
    this.emit('skill',heroes[h.kind].skills[slot].icon)
    return true
  }

  walkHero(dt) {
    const h = this.hero
    const speed = h.trail ? 15.6 : h.kind==='zelimkhan' && h.support && this.state==='active' ? 10.4 : 5.2
    let remaining = speed*dt
    // Spend the whole stride even if a turn falls between ticks.
    while (true) {
      const next = h.path[0], d = dist(h,next)
      if (d>0) h.yaw = Math.atan2(next.x-h.x,next.z-h.z)
      if (remaining<d) {
        h.x += (next.x-h.x)*remaining/d
        h.z += (next.z-h.z)*remaining/d
        h.speed = speed
        return
      }
      h.x = next.x
      h.z = next.z
      if (h.path.length===1) break
      remaining -= d
      h.path.shift()
    }
    h.speed = 0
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
    if (!target) return
    origin.cd = heroDelay
    if (!origin.speed) origin.yaw = Math.atan2(target.x-origin.x,target.z-origin.z)
    origin.lastAction = this.time
    this.emit('assist',{origin,target})
    this.damage(target,18)
  }

  heroActions(dt) {
    const h = this.hero
    this.heroAttack(h,h.kind==='zelimkhan' && h.support ? 2*dt : dt)
    for (let i=0;i<2;i++) h.cooldowns[i] = decay(h.cooldowns[i],dt)
    if (!h.areaTime) h.area = null
  }

  build(id, kind) {
    const pad = this.pads[id]
    if (this.ended || this.paused || pad.tower || this.gold < towers[kind].price) return false
    this.gold -= towers[kind].price
    pad.tower = {kind, level:0, cd:0, yaw: Math.PI*.12, lastShot:-1, shots:0, kills:0}
    this.reroute()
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
    this.reroute()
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
      this.opening = sites.length ? {map:this.map,sites,cost:this.map.coins-this.gold} : undefined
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

  targetFor(pad, margin = 0) {
    const t = pad.tower
    const {range, splash, slow} = towers[t.kind].levels[t.level]
    const reach = range + margin
    let best = -Infinity, target
    for (const e of this.enemies) {
      if (e.hp <= e.reserved || Math.abs(pad.x-e.x) > reach || Math.abs(pad.z-e.z) > reach) continue
      if (dist(pad,e) > reach) continue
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
    return target
  }

  attack(pad, dt) {
    const t = pad.tower
    t.cd -= this.hero?.chime && dist(this.hero,pad)<=heroes.idris.skills[0].range ? dt*1.5 : dt
    if (t.cd > 0) return
    const {damage, delay, splash, slow} = towers[t.kind].levels[t.level]
    const target = this.targetFor(pad)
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
    const area = this.hero?.area
    if (area && dist(e,area)<=area.range) amount = Math.round(amount*1.2)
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
    if (this.hero) this.walkHero(dt)
    if (this.state !== 'active') return
    while (this.queue.length && this.queue[0].at <= this.time-this.started) this.spawn(this.queue.shift())
    for (const e of this.enemies) {
      if (e.until <= this.time) e.slow=1
      e.pace = e.slow
      e.progress += units[e.kind].speed * dt * e.pace
      const road = this.roads[e.path]
      road.at(e.progress,e.offset,e)
      // Allow the same time to reach shelter even when cavalry leads the wave.
      const last = this.alerts.at(-1)
      if (last?.end !== Infinity && road.length-e.progress <= units[e.kind].speed*3.6) {
        this.alerts.push({start:this.time, end:Infinity, previousEnd:last?.end})
      }
      if (e.progress >= road.length) {
        e.hp = 0
        this.hp = Math.max(0, this.hp-units[e.kind].damage)
        e.breachTime = this.time
        e.villageHp = this.hp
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
    if (this.hero) this.heroActions(dt)
    if (this.enemies.some(e=>e.hp<=0)) this.enemies = this.enemies.filter(e=>e.hp>0)
    if (!this.queue.length && !this.enemies.length && !this.shots.length) {
      const alarm = this.alerts.at(-1)
      if (alarm?.end === Infinity) alarm.end = this.time
      if (this.hero) this.hero.trail = false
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
