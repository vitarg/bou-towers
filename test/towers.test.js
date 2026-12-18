import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { createTower } from '../src/towers.js'

test('Кладка растёт по времени боя, затем открывается знамя. Соседняя башня не меняется', () => {
  const tower = createTower('archer')
  const [body, flag] = tower.root.children
  const ready = createTower('archer')
  const finished = body.geometry
  tower.startConstruction(10)
  const foundation = body.geometry
  assert.equal(flag.visible, false)
  assert.equal(tower.crew[0].root.visible, false)
  tower.animate(10.2, 0, 0)
  const halfway = body.geometry
  foundation.computeBoundingBox()
  halfway.computeBoundingBox()
  assert.ok(halfway.boundingBox.max.y > foundation.boundingBox.max.y)
  assert.equal(ready.root.children[0].geometry, finished)
  tower.animate(10.2, 0, 0)
  assert.equal(body.geometry, halfway)
  assert.equal(tower.animate(10.65, 0, 0), true)
  assert.equal(body.geometry, finished)
  assert.ok(flag.visible && flag.scale.x > 0 && flag.scale.x < 1)
  assert.equal(tower.animate(11, 0, 0), true)
  assert.equal(flag.scale.x, 1)
  assert.equal(tower.animate(12, 0, 0), false)
})

test('При улучшении кладка остаётся на месте, первый лучник уступает место второму', () => {
  const tower = createTower('archer', true)
  const [first, second] = tower.crew.map(person => person.root)
  const body = tower.root.children[0]
  const finished = body.geometry
  tower.startConstruction(4, 3)
  assert.ok(first.visible && !second.visible)
  tower.animate(4.15, 0, 0, 3)
  assert.equal(body.geometry, finished)
  assert.ok(first.position.x < 0 && second.visible && second.position.y < 0)
  tower.animate(5, 0, 0, 3)
  assert.equal(first.position.x, -second.position.x)
  assert.equal(first.position.y, second.position.y)
})

test('Выстрел при строительстве и улучшении сразу идёт из лука на полной высоте', () => {
  for (const upgraded of [false, true]) {
    const tower = createTower('archer', upgraded)
    const ready = createTower('archer', upgraded)
    const shots = upgraded ? 3 : 0
    tower.startConstruction(2, shots)
    for (const model of [tower, ready]) model.animate(2, 1.2, 1, shots + 1)
    assert.deepEqual(tower.muzzle.getWorldPosition(new Vector3()), ready.muzzle.getWorldPosition(new Vector3()))
    assert.ok(tower.crew.every(person => person.root.visible))
    assert.equal(tower.platform.children.length, ready.platform.children.length)
    assert.equal(tower.animate(2.1, 1.2, 0.8, shots + 1), false)
  }
})
