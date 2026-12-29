import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/battle.js'
import { tutorialStep } from '../src/tutorial.js'

const hint = (battle, selected) => tutorialStep(battle, { tutorial: true, selected })

function playWave(battle) {
  assert.ok(battle.start())
  assert.equal(hint(battle), null)
  const limit = battle.time + 120
  while (battle.state === 'active' && battle.time < limit) battle.tick()
  assert.notEqual(battle.state, 'active')
}

test('Подсказки учат строить три вида башен и улучшать. Пятую волну игрок готовит сам', () => {
  const game = new Battle(0)
  for (const [kind, site] of [['archer', 2], ['cannon', 5], ['rifle', 1]]) {
    const { pad } = hint(game)
    assert.equal(pad.id, site)
    assert.equal(hint(game, pad).button, kind)
    assert.ok(game.build(pad.id, kind))
    if (!game.wave) assert.equal(hint(game).button, 'start')
    else assert.equal(hint(game), null)
    playWave(game)
    assert.equal(game.hp, 20)
  }
  const { pad } = hint(game)
  assert.equal(pad.tower.kind, 'archer')
  assert.equal(hint(game, pad).button, 'upgrade')
  assert.ok(game.upgrade(pad.id))
  assert.equal(hint(game, pad), null)
  assert.equal(hint(game), null)
  playWave(game)
  assert.equal(game.wave, 4)
  assert.equal(hint(game), null)
  assert.equal(hint(game, game.pads[5]), null)
  assert.ok(game.upgrade(5))
  playWave(game)
  assert.equal(game.state, 'won')
  assert.equal(game.hp, 20)
  assert.equal(game.kills, 124)
})

test('Выбор другой площадки, продажа, готовые башни и повтор главы не сбивают подсказки', () => {
  const game = new Battle(0)
  assert.equal(hint(game, game.pads[0]).button, 'archer')
  assert.ok(game.build(0, 'cannon'))
  assert.equal(hint(game, game.pads[0]), null)
  assert.equal(hint(game).button, 'start')
  assert.ok(game.sell(0))
  assert.equal(hint(game).pad.id, 2)
  assert.ok(game.build(2, 'archer'))
  assert.ok(game.build(5, 'cannon'))
  playWave(game)
  assert.equal(hint(game), null)
  const replay = new Battle(0)
  assert.ok(replay.restore(game.opening))
  assert.equal(hint(replay).button, 'start')
})

test('Обучение не ведёт на занятую площадку и не предлагает недоступную покупку', () => {
  const game = new Battle(0)
  game.wave = 1
  assert.ok(game.build(5, 'archer'))
  assert.equal(hint(game).pad.tower, null)
  assert.equal(hint(game, game.pads[5]), null)
  assert.ok(game.build(2, 'archer'))
  assert.equal(hint(game), null)
  assert.equal(hint(game, game.pads[1]), null)
  game.wave = 3
  assert.ok(game.upgrade(2))
  assert.equal(hint(game), null)
  assert.equal(hint(game, game.pads[5]), null)
})

test('Пропуск, меню, пауза, другой выбор и последующие главы скрывают обучение', () => {
  const game = new Battle(0)
  for (const values of [{ tutorial: false }, { home: 'resume' }, { modal: 'intel' }, { kind: 'rifle' }]) {
    assert.equal(tutorialStep(game, { tutorial: true, ...values }), null)
  }
  game.paused = true
  assert.equal(hint(game), null)
  game.paused = false
  assert.equal(hint(game).pad.id, 2)
  for (const index of [1, 2]) assert.equal(hint(new Battle(index)), null)
})
