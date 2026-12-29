import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, preview } from '../src/battle.js'
import { maps, towers, units } from '../src/campaign.js'

function finishWave(game) {
  const limit = game.time + 120
  while (game.state === 'active' && game.time < limit) game.tick()
  assert.notEqual(game.state, 'active', 'Волна не закончилась за две минуты')
}

test('На паузе стоят и бой, и экономика. После снятия можно строить и улучшать', () => {
  const game = new Battle(0)
  assert.ok(game.build(2, 'archer'))
  assert.ok(game.start())
  game.tick()
  const { time, gold } = game
  const { progress } = game.enemies[0]
  game.paused = true
  for (let frame = 0; frame < 60; frame++) game.tick()
  assert.equal(game.time, time)
  assert.equal(game.enemies[0].progress, progress)
  assert.equal(game.build(0, 'archer'), false)
  assert.equal(game.upgrade(2), false)
  assert.equal(game.sell(2), false)
  assert.equal(game.gold, gold)

  game.paused = false
  assert.ok(game.upgrade(2))
  assert.ok(game.build(0, 'archer'))
  assert.equal(game.gold, gold - towers.archer.upgrade - towers.archer.price)
  assert.equal(game.build(3, 'rifle'), false)
  assert.ok(game.sell(0))
  assert.equal(game.gold, gold - towers.archer.upgrade)
  finishWave(game)
  assert.equal(game.refund(2), Math.floor((towers.archer.price + towers.archer.upgrade) * .75))
})

test('Повтор возвращает только первые башни и списывает их цену один раз', () => {
  const game = new Battle(0)
  game.build(0, 'archer')
  game.build(1, 'rifle')
  assert.equal(game.opening, undefined)
  game.start()
  assert.equal(game.opening.cost, 180)
  game.build(2, 'archer')
  finishWave(game)
  game.sell(1)
  game.start()

  const replay = new Battle(0)
  assert.equal(replay.gold, 260)
  assert.ok(replay.restore(game.opening))
  assert.equal(replay.restore(game.opening), false)
  assert.equal(replay.gold, 80)
  assert.equal(replay.pads[0].tower.kind, 'archer')
  assert.equal(replay.pads[1].tower.kind, 'rifle')
  assert.equal(replay.pads[2].tower, null)
  assert.equal(replay.pads[0].tower.shots, 0)
  assert.equal(replay.hero, null)
  assert.ok(replay.start())
  assert.equal(replay.opening.cost, 180)
})

test('Повтор учитывает улучшение и продажу до старта, пропускает пустую расстановку и чужую карту', () => {
  const game = new Battle(0)
  game.build(1, 'archer')
  game.upgrade(1)
  game.build(3, 'archer')
  game.sell(3)
  game.start()
  game.sell(1)
  const replay = new Battle(0)
  assert.ok(replay.restore(game.opening))
  assert.equal(replay.pads[1].tower.level, 1)
  assert.equal(replay.pads[3].tower, null)
  assert.equal(replay.gold, 100)
  assert.ok(replay.sell(1))
  assert.equal(replay.gold, 260)
  replay.start()
  assert.equal(replay.opening, undefined)
  assert.equal(replay.restore(game.opening), false)

  const next = new Battle(1)
  assert.equal(next.restore(game.opening), false)
  assert.equal(next.gold, next.map.coins)
  assert.ok(next.pads.every(p=>!p.tower))
})

test('Без обороны аул теряет прочность, поражение не даёт выплату', () => {
  const game = new Battle(0)
  const [{ infantry }] = preview(game.map, 0)
  game.start()
  finishWave(game)
  assert.equal(game.hp, game.map.hp - infantry * units.infantry.damage)
  assert.equal(game.state, 'ready')
  assert.equal(game.alerts.length,1)
  assert.equal(game.alerts[0].end,game.time)
  assert.ok(Math.abs(game.leaks[0].breachTime-game.alerts[0].start-3.6)<1/60)
  assert.equal(game.leaks.at(-1).villageHp,game.hp)
  game.start()
  finishWave(game)
  assert.equal(game.state, 'lost')
  assert.equal(game.alerts.length,2)
  assert.equal(game.alerts[1].previousEnd,game.alerts[0].end)
  assert.equal(game.alerts[1].end,Infinity)
  assert.equal(game.hp, 0)
  assert.equal(game.gold, game.map.coins + game.map.bonus)
  assert.equal(game.start(), false)
})

test('Тревога начинается у ворот и заканчивается даже при победе без прорыва', () => {
  const b=new Battle(0)
  b.wave=b.map.waves.length-1
  b.start()
  b.queue.length=0
  b.spawn({kind:'cavalry',path:0})
  const rider=b.enemies[0]
  rider.progress=b.roads[0].length-units.cavalry.speed*3.65
  b.tick()
  assert.equal(b.alerts.length,0)
  b.tick(.05)
  assert.equal(b.alerts[0].start,b.time)
  assert.equal(b.alerts[0].end,Infinity)
  b.damage(rider,rider.hp)
  b.tick()
  assert.equal(b.state,'won')
  assert.equal(b.alerts[0].end,b.time)
  assert.equal(b.leaks.length,0)
})

// Очередь покупок между волнами. Повторный выбор площадки улучшает башню.
const plans = [
  [[2,'archer'], [5,'rifle'], [0,'cannon'], [5], [2], [0], [1,'rifle']],
  [[7,'cannon'], [5,'rifle'], [3,'archer'], [5], [7], [3], [2,'rifle'], [2], [6,'rifle'], [6], [8,'archer']],
  [[1,'cannon'], [7,'archer'], [5,'rifle'], [5], [1], [7], [2,'cannon'], [2], [3,'archer'], [3], [6,'rifle'], [6], [4,'rifle'], [4]],
]

test('Все карты проходимы, на второй и третьей остаётся резерв на башню', t => {
  let duration = 0
  for (const [index, map] of maps.entries()) {
    let reward = 0
    const game = new Battle(index, (event, enemy) => {
      if (event === 'kill') reward += units[enemy.kind].gold
    })
    const reserve = index ? towers.archer.price : 0
    const plan = [...plans[index]]
    for (const wave of map.waves) {
      while (plan.length) {
        const [id, kind] = plan[0]
        const price = kind ? towers[kind].price : towers[game.pads[id].tower.kind].upgrade
        if (game.gold - price < reserve) break
        assert.ok(kind ? game.build(id, kind) : game.upgrade(id))
        plan.shift()
      }
      const { gold } = game
      reward = 0
      assert.ok(game.start())
      assert.equal(game.count, wave.reduce((sum, group) => sum + group.count, 0))
      finishWave(game)
      assert.ok(game.hp > 0, map.name)
      game.tick()
      assert.equal(game.gold, gold + reward + map.bonus)
    }
    assert.equal(game.state, 'won')
    duration += game.time
    t.diagnostic(`${map.name} — ${Math.round(game.time)} с, прочность ${game.hp}/${map.hp}`)
  }
  assert.ok(duration > 14 * 60 && duration < 18 * 60, `Продолжительность боёв ${duration} с`)
})
