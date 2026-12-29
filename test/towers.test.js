import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import { Box3, Raycaster, Vector3 } from 'three'
import { towers } from '../src/campaign.js'
import { createTower } from '../src/towers.js'
import { arrowLength } from '../src/arrow.js'

test('Оба высоких орудия поворачиваются вокруг оси, выстрел начинается на срезе ствола', () => {
  for (const upgraded of [false, true]) {
    const tower = createTower('cannon', upgraded)
    const tube = tower.root.getObjectByName('barrel')
    assert.ok(tower.platform.position.y > (upgraded ? 3.8 : 3.1))
    for (const yaw of [-2, 0, 1.3]) {
      tower.animate(1, yaw, 1, 1, null, .35)
      const points = tube.geometry.attributes.position
      const rim = new Box3()
      tube.geometry.computeBoundingBox()
      for (let i = 0; i < points.count; i++) {
        if (points.getZ(i) < tube.geometry.boundingBox.max.z - .001) continue
        rim.expandByPoint(new Vector3().fromBufferAttribute(points, i))
      }
      const tip = tube.localToWorld(rim.getCenter(new Vector3()))
      assert.ok(tip.distanceTo(tower.muzzle.getWorldPosition(new Vector3())) < .001)
      const axis = tower.muzzle.getWorldDirection(new Vector3())
      assert.ok(Math.abs(Math.asin(axis.y) - .35) < 1e-6)
      assert.ok(Math.abs(Math.atan2(axis.x, axis.z) - yaw) < 1e-6)
    }
  }
})

test('Колёса прокатываются вместе с лафетом при подъёме, отдаче и возврате', () => {
  for (const upgraded of [false, true]) {
    const tower = createTower('cannon', upgraded)
    const wheels = tower.root.getObjectByName('wheels')
    tower.startConstruction(0)
    for (const [time, kick] of [[.5, 0], [1, 1], [1.12, .74], [1.3, .33], [1.45, 0]]) {
      tower.animate(time, .9, kick, time >= 1 ? 1 : 0)
      const shift = wheels.parent.position.z
      assert.ok(Math.abs(wheels.rotation.x * wheels.position.y - shift) < 1e-8)
      if (time === 1.12 || time === .5 && !upgraded) assert.ok(shift < -.15)
      if (time === 1 || time === 1.45) assert.equal(Math.abs(shift), 0)
    }
  }
})

test('Лучник достаёт следующую стрелу за хвостовик и кладёт его на тетиву', () => {
  const tower = createTower('archer')
  const shaft = tower.root.getObjectByName('arrow')
  const hand = tower.root.getObjectByName('archer-draw')
  for (const age of [0, .1, .12, .15, .19, .23, .315, .45]) {
    tower.animate(1 + age, .7, 1 - age / .45, 1, null, .35)
    assert.equal(shaft.visible, age >= .12)
    if (!shaft.visible) continue
    const nock = shaft.localToWorld(new Vector3(0, 0, -arrowLength))
    const grip = hand.localToWorld(new Vector3(0, .224, 0))
    assert.ok(nock.distanceTo(grip) < .022)
  }
})

for (const kind of ['archer','rifle','cannon']) {
  test(`${kind} · Наклон защитника над люком не зависит от числа кадров`, () => {
    const tower = createTower(kind)
    const { soldier } = tower.crew[0]
    tower.startConstruction(0)
    for (let frame = 0; frame < 5; frame++) {
      tower.animate(.66, 0, 0)
      assert.equal(soldier.rotation.z, .14)
    }
    tower.animate(.9, 0, 0)
    assert.equal(soldier.rotation.z, 0)
  })

  test(`${kind} · Кладка растёт по времени боя, затем открывается знамя. Соседняя башня не меняется`, () => {
    const tower = createTower(kind)
    const [body, flag] = tower.root.children
    const ready = createTower(kind)
    const finished = body.geometry
    const legs = tower.crew[0].root.children[0]
    const uniform = legs.material
    tower.root.position.y = .259
    tower.startConstruction(10)
    const foundation = body.geometry
    assert.equal(flag.visible, false)
    assert.equal(tower.crew[0].root.visible, false)
    assert.equal(legs.material.clippingPlanes[0].constant, -(.259 + tower.platform.position.y))
    if (kind === 'cannon') assert.equal(tower.platform.children[0].visible, false)
    tower.animate(10.2, 0, 0)
    const halfway = body.geometry
    foundation.computeBoundingBox()
    halfway.computeBoundingBox()
    assert.ok(halfway.boundingBox.max.y > foundation.boundingBox.max.y)
    assert.equal(ready.root.children[0].geometry, finished)
    tower.animate(10.2, 0, 0)
    assert.equal(body.geometry, halfway)
    tower.animate(10.55, 0, 0)
    if (kind === 'rifle') assert.notEqual(body.geometry, finished)
    if (kind === 'cannon') assert.ok(tower.platform.children[0].position.z < 0)
    assert.equal(tower.animate(10.65, 0, 0), true)
    assert.equal(body.geometry, finished)
    assert.ok(flag.visible && flag.scale.x > 0 && flag.scale.x < 1)
    assert.equal(tower.animate(11, 0, 0), true)
    assert.equal(flag.scale.x, 1)
    assert.equal(legs.material, uniform)
    assert.equal(tower.animate(12, 0, 0), false)
  })

  test(`${kind} · При улучшении кладка остаётся на месте, поднимается второй защитник`, () => {
    const tower = createTower(kind, true)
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

  test(`${kind} · Во время стройки и улучшения выстрел сразу идёт с полной высоты`, () => {
    for (const upgraded of [false, true]) {
      const tower = createTower(kind, upgraded)
      const ready = createTower(kind, upgraded)
      const shots = upgraded ? 3 : 0
      tower.startConstruction(2, shots)
      for (const model of [tower, ready]) model.animate(2, 1.2, 1, shots + 1)
      assert.deepEqual(tower.muzzle.getWorldPosition(new Vector3()), ready.muzzle.getWorldPosition(new Vector3()))
      assert.ok(tower.crew.every(person => person.root.visible))
      assert.equal(tower.platform.children.length, ready.platform.children.length)
      assert.equal(tower.animate(2.1, 1.2, 0.8, shots + 1), false)
    }
  })
}

test('Идрис ускоряет перезарядку, а перерыв между волнами позволяет спокойно её закончить', () => {
  const tower = createTower('rifle', true)
  const { delay } = towers.rifle.levels[1]
  const charge = tower.crew[0].arms.getObjectByName('rifle-charge')
  const pose = (time, cooldown) => tower.animate(time, 0, Math.max(0, 1 - time / .45), 1, null, 0, 5, cooldown)
  pose(0, delay)
  pose(.36, delay - .36 * 1.5)
  assert.equal(charge.scale.x, 1)
  const pause = charge.getWorldPosition(new Vector3())
  pose(.36, delay - .36 * 1.5)
  assert.deepEqual(charge.getWorldPosition(new Vector3()), pause)
  pose(1.2, delay - .36 * 1.5)
  assert.equal(charge.scale.x, 0)
  pose(3, delay - .37 * 1.5)
  assert.equal(charge.scale.x, 0)
  assert.ok(Math.abs(tower.muzzle.getWorldDirection(new Vector3()).y) < .02)
})

test('При стрельбе и перезарядке с угла и за башню ружья проходят над перилами', () => {
  const shot = new Raycaster()
  shot.near = 0.02
  shot.far = 0.74
  for (const upgraded of [false, true]) {
    const tower = createTower('rifle', upgraded)
    const [walls, flag] = tower.root.children
    for (const distance of [1.53, 3.8, 6.45]) {
      // The rifle can graze a corner between two of the eight main bearings.
      for (let i = -40; i < 40; i++) {
        const yaw = i * Math.PI / 40
        const target = new Vector3(Math.sin(yaw) * distance, 0.63, Math.cos(yaw) * distance)
        for (const age of [0, .5]) {
          tower.animate(1 + age, yaw, age ? 0 : 1, 1, age ? null : target)
          tower.root.updateMatrixWorld()
          for (const { muzzle } of tower.crew) {
            const axis = muzzle.getWorldDirection(new Vector3())
            const stock = muzzle.getWorldPosition(new Vector3()).addScaledVector(axis, -0.72)
            shot.set(stock, axis)
            assert.equal(shot.intersectObjects([walls, flag]).length, 0)
            assert.ok(axis.y < 0)
          }
        }
      }
    }
  }
})
