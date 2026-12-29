import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, dist } from '../src/battle.js'
import { heroes } from '../src/campaign.js'
import { trackHeroAction, tutorialStep } from '../src/tutorial.js'

const hint = (battle, selected) => tutorialStep(battle, { tutorial: true, selected })

function playWave(battle) {
  assert.ok(battle.start())
  assert.equal(hint(battle), null)
  finishWave(battle)
}

function finishWave(battle) {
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

test('После раннего старта можно научиться строить прямо в бою и заметить скорость после выстрела', () => {
  const game = new Battle(0)
  game.start()
  const pad = hint(game).pad
  assert.equal(pad.id, 2)
  assert.equal(hint(game, pad).button, 'archer')
  assert.ok(game.build(pad.id, 'archer'))
  assert.equal(hint(game), null)
  while (!pad.tower.shots && game.time < 30) game.tick()
  assert.ok(pad.tower.shots)
  const ui = { tutorial: true, speedUntil: game.time + 6 }
  assert.equal(tutorialStep(game, ui).button, 'speed')
  assert.equal(tutorialStep(game, { ...ui, selected: pad }).button, 'speed')
  for (const hide of [{ modal: 'help' }, { tutorial: false }, { speedUntil: 0 }, { kind: 'rifle' }]) {
    assert.equal(tutorialStep(game, { ...ui, ...hide }), null)
  }
  game.paused = true
  assert.equal(tutorialStep(game, ui), null)
  game.paused = false
  for (let i = 0; i < 361; i++) game.tick()
  assert.equal(tutorialStep(game, ui), null)
  assert.ok(game.sell(pad.id))
  assert.equal(hint(game).pad, pad)
  finishWave(game)
  assert.equal(hint(game).pad.id, 5)
  game.start()
  assert.equal(hint(game), null)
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

function heroGame(index = 1) {
  const practice = {}
  const game = new Battle(index, (event, data) => trackHeroAction(game, practice, event, data))
  const lesson = options => tutorialStep(game, { heroTutorial: true, idrisTutorial: true, practice, ...options })
  return { game, practice, lesson }
}

test('На «Двух перевалах» Зелимхан идёт к метке, применяет «Ускорение» в бою и бежит к Броду во второй волне', () => {
  const { game, practice, lesson } = heroGame()
  const [x, z] = lesson().point
  assert.ok(game.moveHero({ x, z }))
  practice.moved = true
  assert.match(lesson().text, /башни/)
  assert.equal(lesson({ heroOutside: true }).button, 'findHero')
  assert.match(lesson({ heroOutside: true }).title, /· G$/)
  assert.doesNotMatch(lesson({ heroOutside: true, compact: true }).title, /· G/)
  practice.found = true
  assert.match(lesson({ heroOutside: true }).text, /башни/)
  assert.ok(game.build(7, 'cannon'))
  assert.equal(lesson(), null)
  assert.ok(game.build(5, 'rifle'))
  assert.ok(game.build(3, 'archer'))
  assert.ok(game.start())
  assert.equal(lesson(), null)
  while (game.hero.lastAction < 0 && game.time < 21) game.tick()
  assert.ok(game.hero.lastAction > 0)
  assert.deepEqual([game.hero.x, game.hero.z], [x, z])
  assert.equal(lesson().button, 'skill')
  assert.match(lesson().title, /Ускорение/)
  game.paused = true
  assert.equal(lesson(), null)
  game.paused = false
  assert.ok(game.useSkill(0))
  assert.equal(lesson(), null)
  finishWave(game)
  assert.equal(game.wave, 1)
  assert.equal(lesson(), null)
  assert.ok(game.start())
  assert.equal(lesson().button, 'aim')
  const aim = lesson({ aiming: true })
  assert.deepEqual(aim.point, game.map.paths[1][2])
  assert.ok(aim.guide)
  assert.equal(game.useSkill(1, { x: 30, z: 0 }), false)
  assert.equal(lesson().button, 'aim')
  assert.ok(game.useSkill(1, { x: aim.point[0], z: aim.point[1] }))
  assert.ok(game.hero.trail)
  assert.equal(lesson(), null)
  while (game.state === 'active' && game.time - game.started < 17) game.tick()
  assert.equal(game.state, 'active')
  assert.equal(game.hero.cooldowns[1], 0)
  assert.deepEqual([game.hero.x, game.hero.z], aim.point)
  assert.equal(lesson(), null)
})

test('Если Зелимхан далеко от обеих дорог, выход конницы напоминает про «Ускорение»', () => {
  const { game, lesson } = heroGame()
  assert.ok(game.moveHero({ x: 15, z: 7.6 }))
  assert.ok(game.start())
  while (game.time < 20) game.tick()
  assert.equal(lesson(), null)
  while (game.time < 22) game.tick()
  assert.equal(game.hero.lastAction, -1)
  assert.equal(lesson().button, 'skill')
})

test('Ранее применённые умения не предлагают повторно, даже после перезарядки', () => {
  const { game, lesson } = heroGame()
  assert.ok(game.build(5, 'rifle'))
  assert.ok(game.start())
  assert.ok(game.useSkill(0))
  assert.ok(game.useSkill(1, { x: 1, z: 0 }))
  while (game.time < 25) game.tick()
  assert.deepEqual(game.hero.cooldowns, [0, 0])
  assert.equal(lesson(), null)
  finishWave(game)
  assert.ok(game.start())
  assert.equal(lesson(), null)
  assert.equal(lesson({ aiming: true }), null)
})

test('Обучение героя независимо от башен, не мешает управлению и заканчивается после второй волны', () => {
  const { game, practice, lesson } = heroGame()
  assert.ok(lesson({ tutorial: false }).point)
  for (const options of [{ heroTutorial: false, tutorial: true }, { modal: 'heroes' }, { home: 'resume' },
    { selected: game.pads[0] }, { kind: 'rifle' }]) assert.equal(lesson(options), null)
  assert.ok(game.moveHero({ x: -7.65, z: 4.7 }))
  assert.ok(game.start())
  assert.equal(lesson({ heroOutside: true }).button, 'findHero')
  assert.ok(lesson({ heroOutside: true, aiming: true }).guide)
  assert.deepEqual(lesson({ aiming: true }).point, game.map.paths[0][5])
  game.wave = 2
  assert.equal(lesson(), null)
  assert.equal(lesson({ aiming: true }), null)
  assert.equal(tutorialStep(new Battle(2), { practice, heroTutorial: true }), null)
})

test('На «Последнем рубеже» выбор героя добровольный, подсказки Идриса не переходят к Зелимхану', () => {
  const { game, practice, lesson } = heroGame(2)
  assert.equal(lesson({ heroTutorial: false }).button, 'heroes')
  assert.equal(lesson({ idrisTutorial: false }), null)
  assert.equal(lesson({ modal: 'heroes' }), null)
  assert.ok(game.selectHero('idris'))
  assert.equal(lesson().pad.id, 1)
  assert.equal(lesson({ selected: game.pads[1] }), null)
  assert.equal(lesson({ kind: 'cannon' }), null)
  assert.ok(game.selectHero('zelimkhan'))
  practice.chosen = true
  assert.equal(lesson(), null)
  assert.ok(game.start())
  assert.equal(lesson(), null)
  assert.equal(lesson({ aiming: true }), null)
})

test('Для любой первой башни метка ведёт Идриса на дорогу в пределах «Перезвона»', () => {
  const { game, practice, lesson } = heroGame(2)
  assert.ok(game.selectHero('idris'))
  for (const pad of game.pads) {
    practice.moved = false
    assert.ok(game.build(pad.id, 'rifle'))
    const [x, z] = lesson().point
    assert.ok(game.moveHero({ x, z }))
    practice.moved = true
    for (let i = 0; i < 300; i++) game.tick()
    assert.deepEqual([game.hero.x, game.hero.z], [x, z])
    assert.ok(dist(game.hero, pad) <= heroes.idris.skills[0].range)
    assert.equal(lesson({ heroOutside: true }).button, 'findHero')
    assert.equal(lesson()?.pad, pad.id === 2 ? undefined : game.pads[2])
    assert.ok(game.sell(pad.id))
  }
})

test('Идрис поддерживает две башни в первой волне и ставит флажок на пути отряда во второй', () => {
  const { game, practice, lesson } = heroGame(2)
  assert.ok(game.selectHero('idris'))
  assert.ok(game.build(lesson().pad.id, 'cannon'))
  const [x, z] = lesson().point
  assert.ok(game.moveHero({ x, z }))
  practice.moved = true
  assert.equal(lesson({ heroOutside: true }).button, 'findHero')
  practice.found = true
  assert.match(lesson().title, /Обход/)
  assert.ok(game.build(7, 'archer'))
  assert.ok(game.build(5, 'rifle'))
  assert.equal(lesson(), null)
  assert.ok(game.start())
  assert.equal(lesson(), null)
  while (!game.pads[1].tower.shots && game.time < 20) game.tick()
  assert.equal(lesson().button, 'skill')
  assert.ok(lesson().support)
  assert.doesNotMatch(lesson({ compact: true }).title, /· Q/)
  assert.ok(game.useSkill(0))
  assert.ok(game.hero.chime)
  assert.equal(game.pads.filter(p => p.tower && dist(game.hero, p) <= heroes.idris.skills[0].range).length, 2)
  assert.equal(lesson(), null)
  finishWave(game)
  assert.equal(lesson(), null)
  assert.ok(game.start())
  assert.equal(lesson(), null)
  while (!practice.engaged && game.time - game.started < 30) game.tick()
  assert.equal(lesson().button, 'aim')
  const { enemy, guide } = lesson({ aiming: true })
  assert.ok(game.enemies.includes(enemy))
  assert.ok(guide)
  assert.equal(game.useSkill(1, { x: 30, z: 0 }), false)
  assert.equal(lesson().button, 'aim')
  assert.ok(game.useSkill(1, enemy))
  assert.equal(dist(game.hero.area, enemy), 0)
  assert.equal(lesson(), null)
  finishWave(game)
  assert.equal(game.wave, 2)
  assert.ok(game.start())
  assert.equal(lesson({ aiming: true }), null)
})

test('Подсказка на Обходе ведёт к лучникам, которые замедляют первого всадника после моста', () => {
  const { game, practice, lesson } = heroGame(2)
  game.selectHero('idris')
  game.build(lesson().pad.id, 'cannon')
  const [x, z] = lesson().point
  game.moveHero({ x, z })
  practice.moved = true
  const { pad } = lesson()
  assert.equal(pad, game.pads[2])
  assert.equal(lesson({ selected: game.pads[3] }), null)
  assert.equal(lesson({ selected: pad }).button, 'archer')
  game.build(pad.id, 'archer')
  assert.equal(lesson(), null)
  game.start()
  while (game.time < 7) game.tick()
  const rider = game.enemies.find(e => e.path === 1)
  assert.equal(rider.kind, 'cavalry')
  assert.ok(rider.pace < 1)
  assert.ok(rider.x > pad.x)
})

test('Вдали от башни Идрису предлагают подойти, а заранее применённую «Метку» не повторяют', () => {
  const { game, lesson } = heroGame(2)
  assert.ok(game.selectHero('idris'))
  assert.ok(game.build(1, 'cannon'))
  assert.ok(game.build(2, 'rifle'))
  assert.ok(game.build(3, 'archer'))
  assert.ok(game.start())
  while (game.time < 12) game.tick()
  assert.ok(game.pads[1].tower.shots)
  const [x, z] = lesson().point
  assert.ok(game.moveHero({ x, z }))
  while (game.time < 15) game.tick()
  assert.equal(lesson().button, 'skill')
  assert.ok(game.useSkill(0))
  assert.ok(game.useSkill(1, game.enemies[0]))
  finishWave(game)
  assert.ok(game.start())
  while (game.state === 'active' && game.time - game.started < 20) game.tick()
  assert.equal(game.hero.cooldowns[1], 0)
  assert.equal(lesson(), null)
  assert.equal(lesson({ aiming: true }), null)
})
