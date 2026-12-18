import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, route, step, dist, onMap } from '../src/battle.js'
import { units } from '../src/campaign.js'

function advance(game, ticks) {
  for (let i=0; i<ticks; i++) game.tick()
}

const near = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, `${actual} ≠ ${expected}`)

// Прямая дорога и один противник, чтобы радиусы и время не зависели от карты.
function duel(hero, enemy='officer') {
  const game = new Battle(0)
  if (hero !== game.hero.kind) assert.ok(game.selectHero(hero, 2))
  assert.ok(game.moveHero({x:0, z:0}))
  advance(game, 240)
  game.roads = [route([[0,0],[50,0]])]
  game.start()
  game.queue = []
  game.spawn({kind:enemy, path:0})
  return game
}

test('Герои открываются по главам, смена доступна только до первой волны', () => {
  const game = new Battle(0)
  assert.equal(game.hero.kind, 'zelimkhan')
  assert.equal(game.selectHero('leyla', 0), false)
  assert.ok(game.selectHero('leyla', 1))
  assert.equal(game.selectHero('idris', 1), false)
  assert.equal(game.hero.kind, 'leyla')
  assert.ok(game.selectHero('idris', 2))
  assert.equal(game.useSkill(0), false)
  game.start()
  assert.equal(game.selectHero('zelimkhan', 2), false)
})

test('Рывок ускоряет атаки и движение, Горная тропа ведёт к цели без телепортации', () => {
  const game = duel('zelimkhan', 'infantry')
  const gold = game.gold
  assert.ok(game.useSkill(0))
  game.moveHero({x:2, z:0})
  game.tick()
  near(game.hero.x, 10.4*step)
  assert.ok(game.useSkill(1, {x:3, z:0}))
  game.tick()
  near(game.hero.x, (10.4+15.6)*step)
  advance(game, 70)
  near(game.hero.x, 3)
  assert.equal(game.kills, 1)
  assert.equal(game.gold, gold + units.infantry.gold + game.map.bonus)
  assert.equal(game.state, 'ready')
  assert.equal(game.selectHero('leyla', 2), false)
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

test('Дозорные обходят площадки башен и остаются на карте у её края', () => {
  const game = new Battle(2)
  game.selectHero('leyla',2)
  game.start()
  assert.ok(game.useSkill(0))
  assert.equal(game.hero.posts.length,2)
  for (const p of game.hero.posts) assert.ok(game.pads.every(pad=>dist(pad,p)>1.2))

  const edge = duel('leyla')
  edge.moveHero({x:16,z:-8})
  advance(edge,240)
  assert.ok(edge.useSkill(0))
  const [a,b] = edge.hero.posts
  assert.ok(onMap(a) && onMap(b) && dist(a,b)>1)
})

test('Предпросмотр Дозора не тратит умение и показывает места после перемещения Лейлы', () => {
  for (const point of [{x:3,z:0},{x:1.75,z:6.5},{x:-16,z:8}]) {
    const game = new Battle(1)
    game.selectHero('leyla',1)
    game.build(6,'archer')
    game.start()
    const initial = game.watchPositions()
    game.moveHero(point)
    advance(game,300)
    const shown = game.watchPositions()
    assert.notDeepEqual(shown,initial)
    assert.equal(shown.length,2)
    assert.ok(shown.every(p=>onMap(p) && game.pads.every(pad=>dist(pad,p)>=1.35)))
    assert.equal(game.hero.cooldowns[0],0)
    assert.deepEqual(game.hero.posts,[])
    assert.ok(game.useSkill(0))
    assert.deepEqual(game.hero.posts.map(({x,z})=>({x,z})),shown)
    assert.equal(game.useSkill(0),false)
  }
})

test('Два дозорных атакуют вместе с Лейлой и остаются на месте ровно 6 секунд', () => {
  const game = duel('leyla')
  const [enemy] = game.enemies
  assert.ok(game.useSkill(0))
  game.moveHero({x:-10, z:0})
  game.tick()
  assert.equal(enemy.max-enemy.hp, 3*18)
  advance(game, 358)
  assert.deepEqual(game.hero.posts.map(p=>p.x).sort((a,b)=>a-b), [-1.6,1.6])
  assert.equal(game.hero.x, -10)
  game.tick()
  assert.equal(game.hero.posts.length, 0)
})

test('Заслон замедляет командира слабее и не складывается с замедлением башни', () => {
  const game = duel('leyla')
  game.spawn({kind:'infantry', path:0})
  const [chief, foot] = game.enemies
  assert.equal(game.useSkill(1, {x:NaN, z:0}), false)
  assert.ok(game.useSkill(1, {x:0, z:0}))
  game.tick()
  near(chief.progress, units.officer.speed*step*.8)
  near(foot.progress, units.infantry.speed*step*.5)
  chief.slow = .6
  chief.until = game.time+1
  const before = chief.progress
  game.tick()
  near(chief.progress-before, units.officer.speed*step*.6)
  advance(game, 298)
  assert.equal(game.hero.area, null)
  const progress = foot.progress
  game.tick()
  near(foot.progress-progress, units.infantry.speed*step)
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
