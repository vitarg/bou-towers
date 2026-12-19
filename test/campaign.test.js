import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/battle.js'
import { availableHeroes, heroKinds, readProgress } from '../src/campaign.js'

test('Победы открывают героев только для следующих глав', () => {
  assert.deepEqual(heroKinds, ['zelimkhan','idris'])
  assert.deepEqual(availableHeroes(0), [])
  assert.deepEqual(availableHeroes(1), ['zelimkhan'])
  assert.deepEqual(availableHeroes(2), ['zelimkhan','idris'])
})

test('Прогресс определяет стартовую главу, а сохранённый выбор действует только на доступных картах', () => {
  for (const [saved, expected] of [[null,'zelimkhan'], ['0','zelimkhan'], ['1','zelimkhan'],
    ['2','idris'], ['zelimkhan','zelimkhan'], ['idris','idris'], ['unknown','zelimkhan']]) {
    for (const [done, start] of [[null,0], ['1',1], ['2',2], ['3',2]]) {
      const progress = readProgress(done, saved)
      assert.equal(progress.done, Number(done))
      assert.equal(progress.index, start)
      for (let index=start; index>=0; index--) {
        const game = new Battle(index)
        game.selectHero(progress.hero)
        if (index===0) assert.equal(game.hero, null)
        else assert.equal(game.hero.kind, index===1 ? 'zelimkhan' : expected)
      }
    }
  }
})

test('Три башни выдерживают пять волн Долины Аргуна без потерь и помощи героя', () => {
  const game = new Battle(0, event => {
    assert.notEqual(event, 'assist')
    assert.notEqual(event, 'skill')
  })
  assert.ok(game.build(2,'archer'))
  assert.ok(game.build(1,'rifle'))
  for (const wave of [1,2,3,4,5]) {
    if (wave===2) assert.ok(game.upgrade(2))
    if (wave===3) assert.ok(game.upgrade(1))
    if (wave===4) assert.ok(game.build(5,'rifle'))
    if (wave===5) assert.ok(game.upgrade(5))
    assert.ok(game.start())
    while (game.state==='active' && game.time<600) game.tick()
    assert.equal(game.hp, game.map.hp)
    assert.equal(game.hero, null)
  }
  assert.equal(game.state, 'won')
  assert.equal(game.kills, 124)
  const replay = new Battle(0)
  assert.ok(replay.restore(game.opening))
  assert.ok(replay.start())
  assert.equal(replay.hero, null)
})
