import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, route, step } from '../src/battle.js'
import { units } from '../src/campaign.js'

function advance(game, ticks) {
  for (let i=0; i<ticks; i++) game.tick()
}

const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, `${actual} ≠ ${expected}`)

// Прямая дорога и один противник, чтобы радиусы и время не зависели от карты.
function duel(hero, enemy='officer') {
  const game = new Battle(2)
  assert.ok(game.selectHero(hero))
  assert.ok(game.moveHero({x:0, z:0}))
  advance(game, 240)
  game.roads = [route([[0,0],[50,0]])]
  game.start()
  game.queue = []
  game.spawn({kind:enemy, path:0})
  return game
}

test('В Долине Аргуна нет героя, команд и выстрелов даже после смены графики', () => {
  const events = []
  const game = new Battle(0, event=>events.push(event))
  assert.equal(game.hero, null)
  for (const kind of ['zelimkhan','idris']) assert.equal(game.selectHero(kind), false)
  game.setTerrain(false)
  game.start()
  const point = {x:0,z:0}
  assert.equal(game.moveHero(point), false)
  assert.equal(game.useSkill(0), false)
  assert.equal(game.useSkill(1,point), false)
  game.setTerrain(true)
  advance(game, 60*60)
  assert.equal(game.hero, null)
  assert.equal(game.kills, 0)
  assert.ok(!events.includes('assist') && !events.includes('skill'))
})

test('Во второй главе доступен Зелимхан, в третьей можно выбрать Идриса до первой волны', () => {
  const second = new Battle(1)
  assert.equal(second.hero.kind, 'zelimkhan')
  assert.ok(second.selectHero('zelimkhan'))
  assert.equal(second.selectHero('idris'), false)
  assert.equal(second.hero.kind, 'zelimkhan')
  const game = new Battle(2)
  assert.equal(game.hero.kind, 'zelimkhan')
  assert.ok(game.selectHero('idris'))
  assert.equal(game.hero.kind, 'idris')
  assert.equal(game.useSkill(0), false)
  game.start()
  assert.equal(game.selectHero('zelimkhan'), false)
})

test('Ускорение удваивает темп атак и бега, Горная тропа ведёт к цели без телепортации', () => {
  const game = duel('zelimkhan', 'infantry')
  const gold = game.gold
  assert.ok(game.useSkill(0))
  game.moveHero({x:2, z:0})
  game.tick()
  near(game.hero.x, 10.4*step)
  assert.ok(game.useSkill(1, {x:3, z:0}))
  game.tick()
  near(game.hero.x, (10.4+15.6)*step)
  // В третьей главе пехотинец выдерживает пять попаданий. Шестое — на 81-м такте.
  advance(game, 78)
  near(game.hero.x, 3)
  assert.equal(game.kills, 0)
  game.tick()
  assert.equal(game.kills, 1)
  assert.equal(game.gold, gold + units.infantry.gold + game.map.bonus)
  assert.equal(game.state, 'ready')
  assert.equal(game.selectHero('idris'), false)
  const cooldowns = [...game.hero.cooldowns]
  advance(game, 120)
  assert.deepEqual(game.hero.cooldowns, cooldowns)
})

test('Пауза останавливает движение и восстановление обоих умений', () => {
  const game = duel('zelimkhan')
  game.paused = true
  assert.equal(game.moveHero({x:2,z:0}), false)
  assert.equal(game.useSkill(0), false)
  game.paused = false
  assert.ok(game.useSkill(0))
  assert.ok(game.useSkill(1, {x:-8, z:0}))
  game.paused = true
  advance(game, 60)
  near(game.hero.x, 0)
  assert.deepEqual(game.hero.cooldowns, [24,16])
  game.paused = false
  advance(game, 16*60)
  assert.ok(game.useSkill(1, {x:0, z:0}))
  assert.equal(game.useSkill(0), false)
  advance(game, 8*60)
  assert.ok(game.useSkill(0))
  assert.equal(game.useSkill(1, {x:1, z:0}), false)
})

test('Перезвон действует только рядом с Идрисом и перемещается вместе с ним', () => {
  const game = duel('idris')
  for (const id of [0,1]) {
    Object.assign(game.pads[id], {x:0, z:id ? -6 : 4.5})
    game.build(id, 'archer')
  }
  function check(fast, slow) {
    fast.cd = slow.cd = 2
    advance(game, 60)
    near(fast.cd, .5)
    near(slow.cd, 1)
  }
  const [a,b] = game.pads.map(p=>p.tower)
  assert.ok(game.useSkill(0))
  check(a,b)
  game.moveHero({x:0, z:-6})
  advance(game, 75)
  check(b,a)
})

test('Метка усиливает атаки Идриса и урон по площади только внутри круга', () => {
  const game = duel('idris')
  const [inside] = game.enemies
  assert.equal(game.useSkill(1, {x:NaN, z:0}), false)
  assert.ok(game.useSkill(1, {x:-1.9, z:0}))
  game.tick()
  assert.equal(inside.max-inside.hp, 22)
  game.spawn({kind:'officer', path:0})
  const outside = game.enemies[1]
  outside.progress = 1
  Object.assign(game.pads[0], {x:0, z:3})
  game.build(0, 'cannon')
  advance(game, 24)
  assert.equal(inside.max-inside.hp, 22+48)
  assert.equal(outside.max-outside.hp, 40)
})
