import { Battle, cooldowns, heroDelay, kinds, onMap } from './battle.js'
import { availableHeroes, heroes, maps, towers, units } from './campaign.js'

const key = 'bou:run'
const version = 1
const integer = (n, min, max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max
const timer = (n, max) => Number.isFinite(n) && n >= 0 && n <= max
const angle = n => Number.isFinite(n) && Math.abs(n) <= Math.PI
const point = ({x,z}) => ({x,z})

export function snapshot(b, event) {
  // 'wave' is emitted after the opening is recorded, before the first tick.
  if (b.state !== 'ready' && !(event === 'wave' && b.state === 'active' && b.time === b.started)) return null
  const h = b.hero
  return {
    version, index:b.index, wave:b.wave, gold:b.gold, hp:b.hp, kills:b.kills,
    towers:b.pads.filter(p=>p.tower).map(({id,tower})=>{
      const {kind, level, shots, kills, yaw, cd} = tower
      return {id, kind, level, shots, kills, yaw, cd:Math.max(0,cd)}
    }),
    opening:b.opening?.sites.map(({id,kind,level})=>({id,kind,level})) ?? [],
    hero:h && {
      kind:h.kind, ...point(h), yaw:h.yaw, cd:h.cd, cooldowns:[...h.cooldowns],
      area:h.area && point(h.area),
    },
  }
}

function validHero(h, index) {
  if (!maps[index].hero) return h === null
  return onMap(h) && angle(h.yaw) && availableHeroes(index).includes(h.kind) && timer(h.cd,heroDelay) &&
    Array.isArray(h.cooldowns) && h.cooldowns.length === cooldowns.length &&
    cooldowns.every((max,i)=>timer(h.cooldowns[i],max)) && (h.area === null || onMap(h.area))
}

function validSites(sites, map) {
  if (!Array.isArray(sites) || sites.length > map.pads.length) return false
  const used = new Set()
  for (const site of sites) {
    if (!integer(site?.id,0,map.pads.length-1) || used.has(site.id) || !kinds.includes(site.kind) ||
        !integer(site.level,0,towers[site.kind].levels.length-1)) return false
    used.add(site.id)
  }
  return true
}

const cost = sites => sites.reduce((sum,{kind,level})=>sum+towers[kind].price+level*towers[kind].upgrade,0)

// Recreate a fresh preparation without replaying purchases, kills or wave rewards.
export function restoreRun(run, done=0, emit, painted) {
  if (run?.version !== version || !integer(run.index,0,maps.length-1) || run.index > done) return null
  const {index, wave, gold, hp, kills, hero, opening} = run
  const map = maps[index]
  if (!integer(wave,0,map.waves.length-1) || !integer(hp,1,map.hp) || !validHero(hero,index) ||
      !validSites(opening,map) || cost(opening) > map.coins || !validSites(run.towers,map)) return null

  // Enemy numbering determines which side of the road the next unit takes.
  let serial = 0, budget = map.coins + wave*map.bonus
  for (const groups of map.waves.slice(0,wave)) {
    for (const {kind,count} of groups) {
      serial += count
      budget += count*units[kind].gold
    }
  }
  const remaining = budget-cost(run.towers)
  if (!integer(gold,0,remaining) || !integer(kills,0,serial)) return null
  if (!wave && (hp !== map.hp || gold !== remaining || hero?.cd || hero?.cooldowns.some(Boolean))) return null
  let credited = 0
  for (const t of run.towers) {
    if (!integer(t.shots,0) || !integer(t.kills,0,kills) || !angle(t.yaw) ||
        !timer(t.cd,towers[t.kind].levels[t.level].delay) || (!wave && t.shots) ||
        (!t.shots && (t.kills || t.cd))) return null
    credited += t.kills
  }
  if (credited > kills) return null

  const b = new Battle(index,emit,painted)
  Object.assign(b,{wave,gold,hp,kills,serial})
  // The village uses past breaches to show damage to its walls.
  if (hp < map.hp) b.leaks.push({villageHp:hp,breachTime:-1})
  for (const {id,kind,level,shots,kills,yaw,cd} of run.towers) {
    b.pads[id].tower = {kind,level,shots,kills,yaw,cd,lastShot:-1}
  }
  if (opening.length) b.opening = {map,sites:opening,cost:cost(opening)}
  if (hero) {
    const {kind,x,z,yaw,cd,area} = hero
    Object.assign(b.hero,{kind,x,z,yaw,cd,path:[point(hero)],cooldowns:[...hero.cooldowns]})
    if ((kind === 'idris' && b.hero.areaTime > 0) !== !!area) return null
    if (area) b.hero.area = {...point(area),range:heroes[kind].skills[1].range}
  }
  return b
}

export function runStorage(storage) {
  // Even reading the localStorage property can throw in a restricted browser.
  try { storage ??= globalThis.localStorage } catch {}
  function clear() {
    try { storage?.removeItem(key) } catch {}
  }
  return {
    clear,
    load(done, emit, painted) {
      try {
        const raw = storage?.getItem(key)
        if (raw == null) return null
        const b = restoreRun(JSON.parse(raw),done,emit,painted)
        if (b) return b
      } catch {}
      clear()
      return null
    },
    save(b, event) {
      if (!storage) return
      if (b.ended) return clear()
      const run = snapshot(b,event)
      if (!run) return
      try { storage?.setItem(key,JSON.stringify(run)) } catch {}
    },
  }
}
