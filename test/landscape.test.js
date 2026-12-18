import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { Battle } from '../src/battle.js'
import { maps } from '../src/campaign.js'
import { landscape } from '../src/landscape.js'

function mockCanvas(t) {
  const ctx = {
    createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient: () => ({addColorStop(){}}),
    putImageData(){}, scale(){}, translate(){}, fillRect(){},
  }
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  t.after(() => { delete globalThis.document })
}

test('На всех картах нормали совпадают с Three.js, а на паузе пена не обновляется', t => {
  mockCanvas(t)
  for (const index of maps.keys()) {
    const {scene, stream, yard} = landscape(new Battle(index))
    assert.equal(!!yard,index===0)
    assert.equal(!!scene.getObjectByName('villager'),index===0)
    const layers = scene.children.filter(o => o.isMesh && !o.isInstancedMesh)
    assert.ok(layers.length)
    for (const {geometry, material} of layers) {
      const {normal, position, color, uv} = geometry.attributes
      assert.equal(position.count % 3, 0)
      assert.equal(color.count, position.count)
      if (material.map) assert.equal(uv.count, position.count)
      geometry.deleteAttribute('normal')
      geometry.computeVertexNormals()
      assert.deepEqual(normal.array, geometry.attributes.normal.array)
    }

    const foam = scene.children.find(o => o.isInstancedMesh)
    stream(0)
    const version = foam.instanceMatrix.version
    stream(0)
    assert.equal(foam.instanceMatrix.version, version)
    stream(1/60)
    assert.equal(foam.instanceMatrix.version, version + 1)
  }
})

test('Житель спускается по ступеням, набирает воду и возвращается, не задевая кувшины', t => {
  mockCanvas(t)
  const {scene,yard} = landscape(new Battle(0))
  const person = scene.getObjectByName('villager').parent
  const jug = person.getObjectByName('water-jug')
  const water = jug.getObjectByName('jug-water')
  const held = new Vector3()
  yard(0)
  assert.equal(person.visible,false)
  for (let frame=60; frame<=900; frame++) {
    yard(frame/60)
    const {x,y,z} = person.position
    assert.ok(x > -1.9 && x < 0 && z < 1.25)
    assert.ok(Math.hypot(x+.44,z-1.698) > .51)
    for (const [px,pz] of [[.078,1.8],[-.925,1.665],[.328,.549]]) {
      assert.ok(Math.hypot(x-px,z-pz) > .3)
    }
    if (z > 0 && z < .99) {
      const step = Math.round((.89-z)/.195)
      assert.ok(Math.abs(y-(.127+.093*step)) < .05)
    }
  }
  yard(6.5)
  const stop = person.position.clone()
  assert.ok(person.visible && !water.visible)
  assert.ok(Math.hypot(stop.x+.44,stop.z-1.698) < .55)
  yard(7.4)
  jug.getWorldPosition(held)
  assert.ok(held.y < .54 && jug.rotation.x > 1)
  yard(8.3)
  assert.deepEqual(person.position,stop)
  assert.ok(water.visible && jug.getWorldPosition(held).y > .55)
  yard(14.5)
  assert.ok(person.position.x < -1.5 && person.position.z < -.8)
  yard(17)
  assert.equal(person.visible,false)
  assert.equal(yard(18),false)
  yard(26+6.5)
  assert.deepEqual(person.position,stop)
  assert.equal(water.visible,false)
  yard(0)
  assert.equal(person.visible,false)
})

test('На слиянии дорог обочина не перекрывает середину ни одного маршрута', t => {
  mockCanvas(t)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for (const index of [1,2]) {
    const battle = new Battle(index)
    const {scene} = landscape(battle)
    const surfaces = scene.children.filter(o => o.material?.map)
    const [main,branch] = battle.map.paths
    const [x,z] = main.find(([a,b]) => branch.some(([u,v]) => u===a && v===b))
    for (const path of battle.roads) {
      let centre
      for (const p of path.samples) {
        const distance = Math.hypot(p.x-x,p.z-z)
        if (distance>2.4) continue
        ray.ray.origin.set(p.x,1,p.z)
        const [hit] = ray.intersectObjects(surfaces,false)
        // The procedural tint varies in brightness, but each strip keeps its hue.
        const hue = new Vector3().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a).normalize()
        centre ??= hue
        assert.ok(centre.distanceTo(hue)<.001, `${battle.map.name} (${p.x}, ${p.z})`)
        if (distance<.1) break
      }
      assert.ok(centre)
    }
  }
})

test('На обоих мостах «Двух перевалов» настил и въезды совпадают с высотой шага', t => {
  mockCanvas(t)
  const battle = new Battle(1)
  const {scene, groundY, heroY} = landscape(battle)
  const surfaces = scene.children.filter(o => o.isMesh && !o.isInstancedMesh)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for (const [k,start,end] of [[0,4.81,8.63],[1,2.22,6.29]]) {
    const path = battle.roads[k]
    // Both lanes at the joints and on the span, including the curved exits.
    for (const side of [-.31,.31]) {
      for (const s of [start-.2,start-.08,start+.01,(start+end)/2,end-.01,end+.07,end+.18]) {
        const {x,z} = path.at(s,side)
        const y = groundY(x,z)
        assert.equal(heroY(x,z),y)
        if (s>start && s<end) assert.ok(Math.abs(y-.15)<.01)
        ray.ray.origin.set(x,1,z)
        const [hit] = ray.intersectObjects(surfaces,false)
        assert.ok(Math.abs(hit.point.y-y)<.03, `route ${k}, s=${s}, side=${side}`)
      }
    }
  }
  // The vault clears the water in the middle and drops towards both banks.
  const underside = s => {
    const {x,z} = battle.roads[0].at(s)
    ray.ray.origin.set(x,-.62,z)
    ray.ray.direction.set(0,1,0)
    return ray.intersectObjects(surfaces,false)[0].point.y
  }
  const crown = underside(6.72)
  assert.ok(crown<0 && crown>-.25)
  for (const s of [5.92,7.52]) assert.ok(underside(s)<crown-.2)
})

test('В Долине Аргуна пена расходится по обе стороны опор и не задевает их', t => {
  mockCanvas(t)
  const {scene,stream} = landscape(new Battle(0))
  const foam = scene.children.find(o => o.isInstancedMesh)
  // The two posts facing the camera, just downstream of the deck.
  for (const [x,z] of [[-12.488,-4.972],[-11.381,-5.017]]) {
    const sides = new Set()
    for (let frame=0; frame<220; frame++) {
      stream(frame/10)
      const m = foam.instanceMatrix.array
      for (let i=0; i<m.length; i+=16) {
        const dx = m[i+12]-x, dz = m[i+14]-z
        if (Math.abs(dz)>.1 || Math.abs(dx)>.45) continue
        const halfWidth = (Math.abs(m[i])+Math.abs(m[i+8]))/2
        assert.ok(Math.abs(dx)-halfWidth>.08)
        sides.add(Math.sign(dx))
      }
    }
    assert.equal(sides.size,2)
  }
})

test('На изгибе реки пена плавно обходит камни без скачков в сторону', t => {
  mockCanvas(t)
  const {scene,stream} = landscape(new Battle(0))
  const foam = scene.children.find(o => o.isInstancedMesh)
  const m = foam.instanceMatrix.array
  stream(0)
  const previous = m.slice()
  for (let frame=1; frame<=1320; frame++) {
    stream(frame/60)
    for (let i=0; i<m.length; i+=16) {
      const z = m[i+14]
      if (z < -10.1 || z > -1.9) continue
      const sideways = Math.abs(m[i+12]-previous[i+12])
      assert.ok(sideways<.1, `jump of ${sideways} at z=${z}`)
    }
    previous.set(m)
  }
})
