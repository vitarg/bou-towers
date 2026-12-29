import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { residents } from '../src/residents.js'

function court(upper = true) {
  const root = new Group(), door = new Group(), lowerDoor = new Group()
  root.add(door,lowerDoor)
  const yard = residents(root,upper && door,lowerDoor)
  const carrier = root.getObjectByName('water-carrier')
  const potter = root.getObjectByName('potter')
  function pose() {
    root.updateMatrixWorld(true)
    const nodes = []
    root.traverseVisible(node => nodes.push([node.name, ...node.matrixWorld.elements]))
    return nodes
  }
  return { yard, pose, door, lowerDoor, carrier, potter }
}

test('Тревога застает жителя на месте, он возвращается по тем же ступеням и сохраняет кувшин', () => {
  const {yard,pose,carrier,door} = court()
  const water = carrier.getObjectByName('jug-water')
  for (const start of [.6,1.3,3,5.6,6.6,7.4,8.8,10.4,13.5,15.4,18]) {
    yard(start)
    const before = pose()
    const alarm = {start,end:Infinity}
    yard(start,alarm)
    assert.deepEqual(pose(),before)
    const full = water.visible
    for (let frame=1; frame<=210; frame++) {
      const previous = carrier.position.clone(), visible = carrier.visible
      const facing = carrier.quaternion.clone()
      yard(start+frame/60,alarm)
      if (!carrier.visible) {
        if (visible) assert.ok(previous.x < -1.5 && previous.z < -.9)
        continue
      }
      assert.ok(visible)
      assert.ok(carrier.position.distanceTo(previous) < .04)
      assert.ok(carrier.quaternion.angleTo(facing) < .4)
      assert.equal(water.visible,full)
      const {y,z} = carrier.position
      if (z > 0 && z < .99) assert.ok(Math.abs(y-(.127+.093*Math.round((.89-z)/.195))) < .05)
    }
    assert.ok(!carrier.visible && !door.rotation.y)
    assert.equal(yard(start+8,alarm),false)
  }
})

test('У нижнего дома житель прячется и выходит обратно даже без верхней лестницы', () => {
  const {yard,pose,potter,lowerDoor} = court(false)
  const alarm = {start:4.2,end:4.21}
  yard(4.2)
  const jug = potter.getObjectByName('jug-water').getWorldPosition(new Vector3())
  assert.ok(Math.hypot(jug.x-.078,jug.z-1.8) < .05 && jug.y > .36)
  const home = potter.position.clone()
  yard(5.3,alarm)
  assert.ok(potter.visible && potter.position.x > 1 && lowerDoor.rotation.y < -1)
  const onPorch = pose()
  assert.equal(yard(5.3,alarm),false)
  yard(6,alarm)
  assert.ok(!potter.visible && !lowerDoor.rotation.y)
  yard(7,alarm)
  assert.ok(potter.visible && potter.position.x > 1 && lowerDoor.rotation.y < -1)
  yard(10,alarm)
  assert.deepEqual(potter.position,home)
  yard(5.3,alarm)
  assert.deepEqual(pose(),onPorch)
})

test('Короткая тревога не обрывает бег, а перемотка и повторная тревога сохраняют позу', () => {
  const {yard,pose,carrier} = court()
  const first = {start:7.4,end:7.41}
  yard(8.7,first)
  assert.ok(carrier.visible && carrier.position.z < 1)
  const running = pose()
  yard(10.8,first)
  assert.equal(carrier.visible,false)
  yard(12.5,first)
  assert.ok(carrier.visible && carrier.position.z < -.5)
  const second = {start:18,end:Infinity,previousEnd:first.end}
  yard(second.start,first)
  assert.ok(carrier.visible && carrier.position.z > 1.1)
  const atWell = pose()
  yard(second.start,second)
  assert.deepEqual(pose(),atWell)
  yard(26,second)
  assert.equal(carrier.visible,false)
  yard(8.7,first)
  assert.deepEqual(pose(),running)
  yard(17)
  assert.equal(yard(18),false)
})
