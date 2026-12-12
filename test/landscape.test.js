import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/battle.js'
import { maps } from '../src/campaign.js'
import { landscape } from '../src/landscape.js'

test('На всех картах нормали совпадают с Three.js, а на паузе пена не обновляется', t => {
  const ctx = {
    createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient: () => ({addColorStop(){}}),
    putImageData(){}, scale(){}, translate(){}, fillRect(){},
  }
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  t.after(() => { delete globalThis.document })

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
