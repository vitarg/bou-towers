import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createHero,createVillager} from '../src/units/people.js'

const position = part => part.getWorldPosition(new Vector3())

test('Идрис отталкивается от земли, удерживает опорную стопу и плавно останавливается',()=>{
  const hero = createHero('idris')
  hero.root.scale.setScalar(1.34)
  const boot = hero.root.getObjectByName('hero-foot')
  let planted, contacts=0, highest=0
  for (let frame=24; frame<=120; frame++) {
    const time = frame/120
    hero.root.position.z = 5.2*time
    hero.animate(time,5.2)
    const p = position(boot)
    const height = p.y-.035*1.22*1.34
    assert.ok(height>-.001)
    highest = Math.max(height,highest)
    if (height>.001) planted = undefined
    else {
      if (planted) assert.ok(p.distanceTo(planted)<.001)
      else contacts++
      planted = p
    }
  }
  assert.ok(contacts>=2 && highest>.2)
  const last = position(boot)
  hero.animate(1.01,0)
  assert.ok(last.distanceTo(position(boot))<.015)
  hero.animate(1.2,0)
  assert.ok(Math.abs(position(boot).z-hero.root.position.z)<1e-6)
})

test('Выстрел вбок на разгоне и в середине шага сохраняет обе ноги на траектории бега',async()=>{
  const file = await readFile(new URL('../art/zelimkhan/animated.glb',import.meta.url))
  const asset = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
  for (const kind of ['idris','zelimkhan']) {
    const hero = createHero(kind,asset)
    const pistol = hero.root.getObjectByName('weapon_pistol')
    const feet = []
    hero.root.traverse(node=>{
      if (['hero-foot','footL','footR'].includes(node.name)) feet.push(node)
    })
    assert.equal(feet.length,2)
    for (const time of [.04,.81]) {
      hero.animate(time,5.2)
      const before = feet.map(position)
      const target = new Vector3(3,.8,0)
      if (hero.fire) hero.fire(time,target,5.2)
      else hero.attack(time,3,false,target)
      const direction = pistol
        ? pistol.localToWorld(new Vector3(0,1,0)).sub(position(pistol)).normalize()
        : hero.muzzle.getWorldDirection(new Vector3())
      assert.ok(direction.x>.98)
      hero.animate(time,5.2,1)
      feet.forEach((foot,i)=>assert.ok(before[i].distanceTo(position(foot))<1e-6))
    }
  }
})

test('Оба жителя переносят ногу над ступенями и держат кувшин горлышком вверх',()=>{
  for (const potter of [true,false]) {
    const {root,animate} = createVillager(potter)
    const calf = root.getObjectByName('villager-calf')
    const jug = root.getObjectByName('water-jug')
    const points = calf.geometry.attributes.position
    const v = new Vector3()
    for (const slope of [0,.477,-.477]) {
      let highest = 0
      for (let i=0; i<60; i++) {
        animate(i*Math.PI/30,1,slope,.3,0,true)
        root.updateMatrixWorld(true)
        let low = Infinity
        for (let j=0; j<points.count; j++) {
          v.fromBufferAttribute(points,j).applyMatrix4(calf.matrixWorld)
          low = Math.min(low,v.y-v.z*slope)
        }
        assert.ok(low>-.02)
        highest = Math.max(highest,low)
        assert.ok(v.setFromMatrixColumn(jug.matrixWorld,1).y>.999)
      }
      assert.ok(highest>.05)
    }
  }
})
