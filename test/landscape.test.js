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
    const {scene, stream} = landscape(new Battle(index))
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
