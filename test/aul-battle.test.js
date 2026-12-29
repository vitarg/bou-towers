import assert from 'node:assert/strict'
import test from 'node:test'
import { AulBattle, waves } from '../src/aul/battle.js'
import { heroStart, onTrail, troopStart } from '../src/aul/map.js'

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

test('Обе группы следуют расписанию разведки, пустая дорога между ними не завершает ночь', () => {
  const game = new AulBattle()
  night(game)
  const times = [0]
  while (game.phase === 'night' && game.phaseTime < 15) {
    for (const enemy of game.enemies) enemy.hp = 0
    game.tick()
    if (game.enemies.length) times.push(Math.round(game.phaseTime*10)/10)
  }
  assert.deepEqual(waves,[{at:0,count:4},{at:12,count:4}])
  assert.deepEqual(times,[0,.7,1.4,2.1,12,12.7,13.4,14.1])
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
  until(game,() => game.phaseTime >= 11)
  assert.ok(game.guards.every(g => g.x < 2 && g.z >= 3.9))
  until(game,() => game.phase === 'dawn')
  run(game,.5)
  assert.ok(game.hero.x < 4)
  assert.ok(game.guards.every(g => g.x < 3))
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
  assert.equal(game.hero.hp,75)
  assert.equal(enemy.hp,18)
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
  game.spawned = 8
  for (const site of game.sites) if (site.kind === 'house') site.hp = 0
  Object.assign(game.hero,{x:-3,z:5})
  assert.ok(game.shoot())
  assert.equal(game.phase,'dawn')
  assert.equal(game.gold,7)
  assert.equal(game.income.total,1)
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

test('Мельница или башня с воротами позволяют дойти до второго утра и получить доход один раз', () => {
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
    until(game,() => game.phase !== 'night')
    assert.equal(game.phase,'dawn')
    if (kind === 'tower') assert.ok(shots.includes(building))
    const income = kind === 'mill' ? 5 : 3
    assert.equal(game.gold,income)
    assert.equal(game.income.total,income)
    until(game,() => game.phase === 'morning')
    assert.ok(game.guards.every(g => g.hp === 50 && g.x > 8))
    assert.equal(game.hero.hp,75)
    assert.equal(game.startNight(),false)
    run(game,30)
    assert.equal(game.gold,income)
  }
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
  until(game,() => gate.hp < gate.maxHp)
  assert.equal(mill.hp,mill.maxHp)
  until(game,() => !mill.hp)
  assert.equal(gate.hp,0)
  Object.assign(game.hero,{x:5,z:5})
  game.shoot()
  until(game,() => game.phase !== 'night')
  assert.equal(game.phase,'dawn')
  assert.deepEqual(game.income,{yard:1,houses:[1,1],mill:0,total:3})
  assert.equal(mill.hp,55)
  assert.equal(gate.hp,80)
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
  game.spawned = 8
  for (const site of game.road) site.hp = site === game.home ? 7 : 0
  Object.assign(enemy,{x:game.home.x-1.5,z:game.home.z,hp:14})
  for (const guard of game.guards) guard.hp = 0
  game.tick()
  assert.equal(game.enemies.length,0)
  assert.equal(game.phase,'lost')
  assert.equal(game.income,null)
  assert.equal(game.gold,6)
  const time = game.time
  run(game,3)
  assert.equal(game.time,time)
})
