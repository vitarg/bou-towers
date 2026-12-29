import {Float32BufferAttribute} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// One copy of each pivot-local mesh, shared by the field, replay and portraits.
// Inline in Vite so the same catalogue also works in play.html without a server.
const meshes = new Map()
const loader = new GLTFLoader()
async function readModels() {
  if (import.meta.env) {
    const assets = import.meta.glob('../art/models/*.glb', {eager:true, query:'?url&inline', import:'default'})
    return Promise.all(Object.values(assets).map(src => loader.loadAsync(src)))
  }
  // The headless simulation tests use Node directly, without a Vite transform.
  const fs = process.getBuiltinModule('fs/promises')
  const dir = import.meta.dirname + '/../art/models/'
  const files = (await fs.readdir(dir)).filter(name => name.endsWith('.glb'))
  return Promise.all(files.map(async name => {
    const data = await fs.readFile(dir+name)
    return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  }))
}

for (const {scene} of await readModels()) {
  for (const {name,geometry} of scene.children) {
    if (meshes.has(name)) throw new Error('Duplicate Blender mesh: '+name)
    const shape = geometry.index ? geometry.toNonIndexed() : geometry
    // glTF may encode paint as normalized RGBA. The layer and skin buffers
    // share one RGB float layout with Three's other geometry.
    const color = shape.getAttribute('color')
    if (color.itemSize !== 3 || !(color.array instanceof Float32Array)) {
      const rgb = new Float32BufferAttribute(color.count*3,3)
      for(let i=0;i<color.count;i++) rgb.setXYZ(i,color.getX(i),color.getY(i),color.getZ(i))
      shape.setAttribute('color', rgb)
    }
    shape.name = name
    meshes.set(name,shape)
  }
}

export function model(name) {
  const shape = meshes.get(name)
  if (!shape) throw new Error('Unknown Blender mesh: '+name)
  return shape
}
