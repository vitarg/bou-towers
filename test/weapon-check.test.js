import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import { Box3, Matrix4, Raycaster, Triangle, Vector3 } from 'three'
import { arrowLength } from '../src/arrow.js'
import { Instances } from '../src/instances.js'
import { createTower } from '../src/towers.js'

function rest(tower, time, since = 0) {
  tower.animate(time, 0, 0, 0, null, 0, Infinity, 0, time - since)
}

function pose(tower) {
  const parts = []
  tower.root.updateMatrixWorld()
  tower.root.traverse(node => parts.push([node.visible, ...node.matrixWorld.elements]))
  return parts
}

test('Лучник дважды пробует тетиву, стрела остаётся на ней и в руке', () => {
  const tower = createTower('archer', true)
  const [first, second] = tower.crew
  const string = first.arms.getObjectByName('bowstring')
  const shaft = first.arms.getObjectByName('arrow')
  const hand = first.arms.getObjectByName('archer-draw')
  const tension = []
  for (const t of [1.9, 2.25, 2.58, 2.85, 3.18]) {
    rest(tower, t)
    if (t === 1.9) assert.ok(second.arms.getObjectByName('bowstring').scale.z > .99)
    assert.ok(shaft.visible)
    const nock = shaft.localToWorld(new Vector3(0, 0, -arrowLength))
    assert.ok(nock.distanceTo(string.localToWorld(new Vector3(0, 0, -.239))) < 1e-6)
    assert.ok(nock.distanceTo(hand.localToWorld(new Vector3(0, .224, 0))) < .03)
    tension.push(string.scale.z)
  }
  assert.ok(tension[1] > tension[0] + .4 && tension[1] > tension[2] + .4)
  assert.ok(tension[3] > tension[2] + .3 && tension[3] > tension[4] + .3)
})

test('Стрелки опускают ружья в разные стороны и проверяют замок без перезарядки', () => {
  for (const upgraded of [false, true]) {
    const tower = createTower('rifle', upgraded)
    for (const [i, { root, arms, muzzle }] of tower.crew.entries()) {
      const charge = arms.getObjectByName('rifle-charge')
      const hand = arms.getObjectByName('rifle-draw')
      const neck = root.getObjectByName('rifle-head')
      const grip = () => hand.localToWorld(new Vector3(0, .224, 0))
      rest(tower, 1)
      const start = arms.worldToLocal(grip())
      rest(tower, (upgraded ? 2.62 : 2.87) + 1.1 * i)
      assert.equal(charge.scale.x, 0)
      assert.ok(grip().y < neck.getWorldPosition(new Vector3()).y - .05)
      assert.ok(arms.worldToLocal(grip()).z > start.z + .12)
      const axis = muzzle.getWorldDirection(new Vector3())
      assert.ok(axis.y < -.35 && (i ? axis.x : -axis.x) > .6)
      rest(tower, 5.2)
      assert.ok(arms.worldToLocal(grip()).distanceTo(start) < 1e-6)
    }
  }
})

test('Сапоги стрелков остаются за ограждением при проверке оружия даже на углах балкона', () => {
  const box = new Box3()
  for (const upgraded of [false, true]) {
    const tower = createTower('rifle', upgraded)
    const edge = upgraded ? 1.171 : .97
    for (let i = 0; i < 32; i++) {
      tower.animate(2.6, i * Math.PI / 16, 0, 0, null, 0, Infinity, 0, 2.6)
      tower.root.updateMatrixWorld()
      for (const {root} of tower.crew) {
        const {min, max} = box.setFromObject(root.getObjectByName('rifle-legs'), true)
        assert.ok(Math.max(-min.x, -min.z, max.x, max.z) < edge)
      }
    }
  }
})

test('Оба пушкаря катят ядро ладонью по настилу, положение совпадает в общей отрисовке', () => {
  const tower = createTower('cannon', true)
  const instances = new Instances()
  tower.meshes = []
  tower.root.traverse(node => { if (node.isMesh) tower.meshes.push(node) })
  const start = tower.root.getObjectByName('cannonball').position.z
  for (const [i, { root }] of tower.crew.entries()) {
    const ball = root.getObjectByName('cannonball')
    const arm = root.getObjectByName(i ? 'cannon-right-arm' : 'cannon-left-arm')
    let distance = 0
    for (let step = 0; step <= 24; step++) {
      rest(tower, 2.08 + i * 1.1 + step * .05)
      instances.collect(tower)
      instances.flush()
      const batch = instances.children.find(mesh => mesh.geometry === ball.geometry)
      assert.equal(batch.count, 2)
      const matrix = new Matrix4()
      batch.getMatrixAt(i, matrix)
      const center = new Vector3().setFromMatrixPosition(matrix)
      assert.ok(center.distanceTo(ball.getWorldPosition(new Vector3())) < 1e-6)
      const hand = arm.localToWorld(new Vector3(i ? .01 : -.01, -.135, .254))
      assert.ok(Math.abs(center.distanceTo(hand) - .165) < .01)
      assert.ok(Math.abs(center.y - tower.platform.position.y - .131) < 1e-6)
      assert.ok(Math.abs(ball.position.z - start - ball.rotation.x * .131) < 1e-6)
      distance = Math.max(distance, start - ball.position.z)
    }
    assert.ok(distance > .19 && ball.position.z === start)
  }
})

test('При наклоне пушкаря голова и папаха остаются с внешней стороны колеса', () => {
  const ray = new Raycaster(), vertex = new Vector3()
  for (const upgraded of [false, true]) {
    const tower = createTower('cannon', upgraded)
    const carriage = tower.root.getObjectByName('carriage')
    const wheels = tower.root.getObjectByName('wheels')
    wheels.geometry.computeBoundingBox()
    for (const [i, {root}] of tower.crew.entries()) {
      const head = root.getObjectByName('cannon-head')
      const points = head.geometry.attributes.position
      const side = i ? 1 : -1
      ray.ray.direction.set(-side, 0, 0)
      for (let frame = 0; frame <= 21; frame++) {
        rest(tower, 1.4 + i * 1.1 + frame * .12)
        tower.root.updateMatrixWorld()
        for (let j = 0; j < points.count; j++) {
          vertex.fromBufferAttribute(points, j).applyMatrix4(head.matrixWorld)
          if (side * vertex.x > wheels.geometry.boundingBox.max.x) continue
          ray.ray.origin.set(side, vertex.y, vertex.z)
          ray.far = 1 - side * vertex.x
          assert.equal(ray.intersectObjects([carriage, wheels], false).length, 0)
        }
      }
    }
  }
})

test('Ядра проходят между колёсами, ящиком и краем настила на обоих уровнях', () => {
  const face = new Triangle(), nearest = new Vector3(), rotated = new Vector3()
  const up = new Vector3(0, 1, 0)
  for (const upgraded of [false, true]) {
    const tower = createTower('cannon', upgraded)
    const rack = tower.root.getObjectByName('shot')
    const carriage = tower.root.getObjectByName('carriage')
    const rim = []
    const {attributes, index} = tower.root.getObjectByName('body').geometry
    for (let j = 0; j < index.count; j += 3) {
      face.setFromAttributeAndIndices(attributes.position, index.getX(j), index.getX(j+1), index.getX(j+2))
      if (Math.max(face.a.y, face.b.y, face.c.y) > tower.platform.position.y) rim.push(face.clone())
    }
    for (const [i, {root}] of tower.crew.entries()) {
      const ball = root.getObjectByName('cannonball')
      for (let frame = 0; frame <= 24; frame++) {
        rest(tower, 2.08 + i * 1.1 + frame * .05)
        const center = ball.getWorldPosition(new Vector3())
        // The low lip only reaches the bottom of the ball. Check its actual
        // shape while the crew and carriage turn relative to the deck.
        for (let angle = 0; angle < 360; angle += 5) {
          rotated.copy(center).applyAxisAngle(up, angle * Math.PI / 180)
          for (const surface of rim) {
            surface.closestPointToPoint(rotated, nearest)
            assert.ok(nearest.distanceTo(rotated) > .131, 'rim')
          }
        }
        for (const mesh of [rack, carriage, tower.root.getObjectByName('wheels')]) {
          const point = mesh.worldToLocal(center.clone())
          const {attributes, index} = mesh.geometry
          for (let j = 0; j < index.count; j += 3) {
            face.setFromAttributeAndIndices(attributes.position, index.getX(j), index.getX(j+1), index.getX(j+2))
            face.closestPointToPoint(point, nearest)
            assert.ok(nearest.distanceTo(point) > .131, mesh.name)
          }
        }
      }
    }
  }
})

for (const kind of ['archer', 'rifle', 'cannon']) {
  test(`${kind} · Проверка ждёт конца стройки, замирает на паузе и сразу уступает выстрелу`, () => {
    for (const upgraded of [false, true]) for (const painted of [false, true]) {
      const tower = createTower(kind, upgraded), control = createTower(kind, upgraded)
      for (const model of [tower, control]) {
        model.setPainted(painted)
        model.startConstruction(10)
      }
      rest(tower, 10.25)
      control.animate(10.25, 0, 0)
      assert.deepEqual(pose(tower), pose(control))
      const t = upgraded ? 11.6 : 12.05
      rest(tower, t)
      control.animate(t, 0, 0)
      const frozen = pose(tower)
      assert.notDeepEqual(frozen, pose(control))
      rest(tower, t)
      assert.deepEqual(pose(tower), frozen)
      for (const model of [tower, control]) {
        model.animate(t, .7, 1, 1, kind === 'rifle' ? new Vector3(2, .5, 3) : null, .17, 3.6)
      }
      assert.deepEqual(pose(tower), pose(control))
      // The replay keeps 1.24 seconds of settling motion after the wave.
      rest(tower, t + 1.27, t + .06)
      control.animate(t + 1.27, 0, 0, 0, null, 0, Infinity, 0)
      assert.deepEqual(pose(tower), pose(control))
    }
  })
}
