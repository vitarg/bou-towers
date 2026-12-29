import assert from 'node:assert/strict'
import test from 'node:test'
import { AulBattle, waves } from '../src/aul/battle.js'
import { heroStart, onTrail, troopStart } from '../src/aul/map.js'

const total = waves.reduce((sum,wave) => sum + wave.count,0)

function run(game, seconds) {
  for (let frame=0; frame<Math.round(seconds*60); frame++) game.tick()
}

function until(game, condition, seconds=90) {
  for (let frame=0; frame<seconds*60 && !condition(); frame++) game.tick()
  assert.ok(condition(), `Фаза ${game.phase}, прошло ${game.phaseTime.toFixed(2)} с`)
}

function ford(game, kind) {
  return game.sites.find(s => s.kind === kind && s.lane === 'ford')
}

function purchase(game, kind) {
  const site = ford(game,kind)
  Object.assign(game.hero,{x:site.x,z:5})
  assert.ok(game.buy(site))
  return site
}

function night(game) {
  assert.ok(game.startNight())
  run(game,2)
  assert.equal(game.phase,'night')
  assert.equal(game.phaseTime,0)
  assert.equal(game.enemies.length,1)
  return game.enemies[0]
}

function patrol(game,crossings,aim=true) {
  let next = 0, direction = 0
  for (let frame=0; frame<90*60 && game.phase==='night'; frame++) {
    if (game.phaseTime >= crossings[next]) {
      direction = -Math.sign(game.hero.z)
      next++
    }
    if (game.hero.z*direction >= 4.8) direction = 0
    if (aim && !game.hero.cooldown) game.shoot()
    game.tick(0,direction,true)
  }
  assert.equal(game.phase,'dawn')
}

test('Отметка меняет приоритет огня, сохраняется вдали и снимается после выстрела насмерть', () => {
  const game=new AulBattle()
  const first=night(game)
  run(game,.75)
  const second=game.enemies[1]
  Object.assign(game.hero,{x:-7,z:5})
  assert.equal(game.target,first)
  game.cycleTarget()
  assert.equal(game.target,second)
  game.designate(second)
  assert.equal(game.target,first)
  game.designate(second)
  game.hero.x=-5.7
  assert.equal(game.mark,second)
  assert.equal(game.target,first)
  game.hero.x=-7
  assert.ok(game.shoot())
  assert.equal(second.hp,0)
  assert.equal(game.mark,null)
  assert.equal(game.target,first)
})

test('Разгон на дороге даёт один удар, тяжёлого бойца он задерживает меньше', () => {
  for (const heavy of [false,true]) {
    const game=new AulBattle()
    const enemy=night(game)
    Object.assign(enemy,{x:-6,z:5,heavy,hp:heavy?95:32})
    Object.assign(game.hero,{x:-2,z:5,lastAttack:game.time})
    for(let i=0;i<34;i++)game.tick(-1,0,true)
    const h=game.hero
    assert.equal(enemy.hp,heavy?83:8)
    assert.equal(h.hp,h.maxHp)
    assert.ok(Math.abs(enemy.staggerUntil-h.lastCharge-(heavy?.28:.68))<1e-6)
    const x=enemy.x
    run(game,.1)
    assert.equal(enemy.x,x)
    assert.equal(h.run,0)
  }
})

test('Шаг, узкая тропа и закрытые ворота исключают удар с разгона', () => {
  const game=new AulBattle()
  purchase(game,'gate')
  const enemy=night(game)
  const h=game.hero
  Object.assign(enemy,{x:-1.45,z:5})
  Object.assign(h,{x:2,z:5,lastAttack:game.time})
  for(let i=0;i<36;i++)game.tick(-1,0,true)
  assert.ok(h.run>1.6 && h.x>-1 && h.x-enemy.x<1.16)
  assert.equal(enemy.hp,32)
  game.tick(-1,0)
  assert.equal(h.run,0)
  for(let i=0;i<30;i++)game.tick(0,-1,true)
  assert.ok(onTrail(h))
  assert.equal(h.run,0)
  assert.equal(h.lastCharge,-Infinity)
})

test('Начало защиты, проверка места и цены при оплате, запрет ночной стройки', () => {
  const game = new AulBattle()
  run(game,30)
  assert.equal(game.gold,6)
  assert.equal(game.guards.length,3)
  assert.equal(game.sites.filter(s => s.built).length,3)
  assert.equal(game.buy(ford(game,'mill')),false)
  const mill = purchase(game,'mill')
  assert.equal(mill.hp,55)
  assert.equal(game.buy(mill),false)
  const tower = ford(game,'tower')
  Object.assign(game.hero,{x:tower.x,z:5})
  assert.equal(game.buy(tower),false)
  assert.equal(game.gold,2)
  const gate = ford(game,'gate')
  Object.assign(game.hero,{x:gate.x,z:5})
  night(game)
  assert.equal(game.buy(gate),false)
  assert.equal(game.startNight(),false)
  assert.equal(game.gold,2)
})

test('Обе дороги следуют расписанию разведки, пауза между группами не завершает ночь', () => {
  const game = new AulBattle()
  night(game)
  const seen = []
  while (game.phase === 'night' && game.phaseTime < 45) {
    for (const enemy of game.enemies) {
      assert.equal(enemy.lane,enemy.z > 0 ? 'ford' : 'pass')
      assert.equal(enemy.hp,enemy.heavy ? 95 : 32)
      seen.push([Math.round(game.phaseTime*10),enemy.lane,enemy.heavy])
      enemy.hp = 0
    }
    game.tick()
  }
  assert.deepEqual(seen,waves.flatMap(({at,lane,count,heavy}) =>
    Array.from({length:count},(_,i) => [at*10+7*i,lane,i<heavy])))
  assert.equal(game.spawned,total)
  assert.equal(game.phase,'dawn')
})

test('Подмога с Перевала доходит через двор, на рассвете все возвращаются домой', () => {
  const game = new AulBattle()
  purchase(game,'tower')
  purchase(game,'gate')
  Object.assign(game.hero,troopStart)
  assert.ok(game.command())
  Object.assign(game.hero,{x:0,z:-5})
  run(game,10)
  assert.ok(game.guards.every(g => g.z < -3.9))
  night(game)
  assert.equal(game.following,true)
  for (let frame=0; frame<300 && !onTrail(game.hero); frame++) game.tick(0,1,true)
  assert.ok(onTrail(game.hero))
  assert.equal(game.command(),false)
  for (let frame=0; frame<300 && game.hero.z<4.8; frame++) game.tick(0,1,true)
  assert.ok(game.hero.z >= 4.8)
  assert.ok(game.command())
  assert.equal(game.following,false)
  assert.equal(game.canCommand(),false)
  until(game,() => game.target)
  assert.ok(game.shoot())
  until(game,() => game.phaseTime >= 11)
  assert.ok(game.guards.every(g => g.x < 2 && g.z >= 3.9))
  const squad = game.guards
  patrol(game,[13,25,37])
  run(game,.5)
  assert.ok(game.hero.x < 4)
  const survivors = squad.filter(g => g.hp)
  assert.ok(survivors.length > 0 && survivors.every(g => g.x < 3))
  until(game,() => game.phase === 'morning')
  assert.equal(game.hero.x,heroStart.x)
  assert.equal(game.hero.z,heroStart.z)
  assert.ok(game.guards.every(g => g.x > 8 && g.z < 3))
})

test('Прицельный выстрел выбирает первого из равноудалённых, без цели заряд сохраняется', () => {
  const game = new AulBattle()
  const first = night(game)
  assert.equal(game.shoot(),false)
  assert.equal(game.hero.cooldown,0)
  run(game,.7)
  const second = game.enemies[1]
  Object.assign(game.hero,{x:0,z:5})
  Object.assign(first,{x:-3,z:5})
  Object.assign(second,{x:3,z:5})
  assert.equal(game.target,first)
  assert.ok(game.shoot())
  assert.equal(game.hero.cooldown,10)
  assert.equal(game.target,second)
  assert.equal(game.shoot(),false)
  run(game,10)
  assert.equal(game.hero.cooldown,0)
})

test('За воротами герой защищён от удара, смена цели не ускоряет удар пехоты', () => {
  const game = new AulBattle()
  const gate = purchase(game,'gate')
  const enemy = night(game)
  Object.assign(game.hero,{x:-.65,z:5})
  Object.assign(enemy,{x:-1.55,z:5})
  game.tick()
  assert.equal(gate.hp,73)
  assert.equal(gate.lastHit,game.time)
  assert.equal(game.hero.hp,75)
  assert.equal(enemy.hp,18)
  assert.equal(enemy.lastHit,game.time)
  game.hero.x = -1.2
  run(game,1)
  assert.equal(game.hero.hp,75)
  run(game,.2)
  assert.equal(game.hero.hp,68)
})

test('Потеря последнего защитника снимает приказ до возвращения отряда на рассвете', () => {
  const game = new AulBattle()
  Object.assign(game.hero,troopStart)
  assert.ok(game.command())
  const enemy = night(game)
  const [last,second,third] = game.guards
  second.hp = third.hp = 0
  Object.assign(last,{x:-4,z:5,hp:7})
  Object.assign(enemy,{x:-4.5,z:5})
  game.tick()
  assert.equal(last.hp,0)
  assert.equal(game.following,false)
  assert.equal(game.command(),false)
  game.spawned = total
  for (const site of game.sites) if (site.kind === 'house') site.hp = 0
  Object.assign(game.hero,{x:-3,z:5})
  assert.ok(game.shoot())
  assert.equal(game.phase,'dawn')
  assert.equal(game.gold,7)
  assert.equal(game.income.total,1)
  assert.deepEqual(game.losses,['pass-house','ford-house'])
  until(game,() => game.phase === 'morning')
  assert.ok(game.guards.every(g => g.hp === 50))
})

test('Ранение останавливает приказ и стрельбу, конь возвращает героя во двор за время перевязки', () => {
  const game = new AulBattle()
  Object.assign(game.hero,troopStart)
  assert.ok(game.command())
  const enemy = night(game)
  Object.assign(game.hero,{x:-5,z:5,hp:7})
  Object.assign(enemy,{x:-5.5,z:5})
  game.tick()
  assert.equal(game.hero.hp,0)
  assert.equal(game.hero.wounded,8)
  assert.equal(game.following,false)
  assert.equal(game.command(),false)
  assert.equal(game.shoot(),false)
  run(game,1)
  assert.ok(game.hero.x > -5 && game.hero.x < 1)
  run(game,6.99)
  assert.equal(game.hero.hp,0)
  game.tick()
  assert.equal(game.hero.wounded,0)
  assert.equal(game.hero.hp,75)
  assert.equal(game.hero.x,heroStart.x)
})

test('С мельницей всадник возвращается к Броду, с башней остаётся на Перевале. Оба дома целы', () => {
  for (const kind of ['mill','tower']) {
    const shots = []
    const game = new AulBattle((type,source) => { if (type === 'shot') shots.push(source) })
    Object.assign(game.hero,troopStart)
    assert.ok(game.command())
    const building = purchase(game,kind)
    purchase(game,'gate')
    Object.assign(game.hero,{x:0,z:5})
    assert.ok(game.command())
    run(game,7)
    night(game)
    patrol(game,kind === 'mill' ? [13,25,37] : [13])
    if (kind === 'tower') assert.ok(shots.includes(building))
    const income = kind === 'mill' ? 5 : 3
    assert.equal(game.gold,income)
    assert.equal(game.income.total,income)
    assert.deepEqual(game.losses,['ford-gate'])
    assert.equal(game.homeHp,game.home.maxHp)
    assert.equal(game.lastLane,null)
    until(game,() => game.phase === 'morning')
    assert.ok(game.guards.every(g => g.hp === 50 && g.x > 8))
    assert.equal(game.hero.hp,75)
    assert.equal(game.startNight(),false)
    run(game,30)
    assert.equal(game.gold,income)
  }
})

test('Без отряда у ворот всадник за те же три переезда не спасает мельницу', () => {
  const game = new AulBattle()
  purchase(game,'mill')
  purchase(game,'gate')
  Object.assign(game.hero,{x:0,z:5})
  night(game)
  patrol(game,[13,25,37])
  assert.ok(game.losses.includes('ford-mill'))
  assert.equal(game.income.mill,0)
})

test('Без прицельных выстрелов прорыв с Перевала оставляет след в отчёте после ремонта', () => {
  const game = new AulBattle()
  assert.ok(game.command())
  purchase(game,'mill')
  purchase(game,'gate')
  Object.assign(game.hero,{x:0,z:5})
  assert.ok(game.command())
  run(game,10)
  night(game)
  patrol(game,[13,25,37],false)
  assert.ok(game.homeHp > 0 && game.homeHp < game.home.maxHp)
  assert.equal(game.lastLane,'pass')
  assert.equal(game.home.hp,game.home.maxHp)
  assert.equal(game.income.total,4)
})

test('После прорыва ворот враги ломают мельницу, её ремонт не приносит монет задним числом', () => {
  const game = new AulBattle()
  const mill = purchase(game,'mill')
  const gate = purchase(game,'gate')
  Object.assign(game.hero,troopStart)
  assert.ok(game.command())
  Object.assign(game.hero,{x:4,z:5})
  assert.ok(game.command())
  Object.assign(game.hero,heroStart)
  night(game)
  until(game,() => game.spawned === waves[0].count)
  game.spawned = total // Изолируем прорыв первой группы.
  until(game,() => gate.hp < gate.maxHp)
  assert.equal(mill.hp,mill.maxHp)
  until(game,() => !mill.hp)
  assert.equal(gate.hp,0)
  Object.assign(game.hero,{x:5,z:5})
  game.shoot()
  until(game,() => game.phase !== 'night')
  assert.equal(game.phase,'dawn')
  assert.deepEqual(game.income,{yard:1,houses:[1,1],mill:0,total:3})
  assert.deepEqual(game.losses,['ford-gate','ford-mill'])
  assert.equal(mill.hp,55)
  assert.equal(gate.hp,80)
})

test('Если просто начать ночь, колонны не слипаются у домов и разбивают родовую башню', () => {
  const game = new AulBattle()
  night(game)
  let gap = Infinity
  for (let frame=0; frame<90*60 && game.phase==='night'; frame++) {
    game.tick()
    game.enemies.forEach((unit,i) => {
      for (let j=0; j<i; j++) {
        const other = game.enemies[j]
        gap = Math.min(gap, Math.hypot(unit.x-other.x,unit.z-other.z))
      }
    })
  }
  assert.ok(gap > .6)
  assert.equal(game.phase,'lost')
  assert.equal(game.income,null)
  assert.equal(game.homeHp,0)
  assert.equal(game.lastLane,'pass')
  assert.deepEqual(game.losses,['pass-house','ford-house','yard-home'])
})

test('Когда вся защита осталась у Перевала, пехота проходит мимо пустых мест и разбивает дом и башню', () => {
  const ruined = []
  const game = new AulBattle((type,site) => { if (type === 'ruin') ruined.push(site) })
  Object.assign(game.hero,troopStart)
  assert.ok(game.command())
  Object.assign(game.hero,{x:0,z:-5})
  run(game,10)
  night(game)
  until(game,() => game.phase !== 'night')
  assert.equal(game.phase,'lost')
  assert.deepEqual(ruined,[ford(game,'house'),game.home])
})

test('Падение родовой башни в момент гибели последнего врага означает поражение', () => {
  const game = new AulBattle()
  const enemy = night(game)
  game.spawned = total
  ford(game,'house').hp = 0
  game.home.hp = 7
  Object.assign(enemy,{x:game.home.x-1.5,z:game.home.z,hp:14})
  for (const guard of game.guards) guard.hp = 0
  game.tick()
  assert.equal(game.enemies.length,0)
  assert.equal(game.phase,'lost')
  assert.equal(game.lastLane,'ford')
  assert.equal(game.income,null)
  assert.equal(game.gold,6)
  const time = game.time
  run(game,3)
  assert.equal(game.time,time)
})
