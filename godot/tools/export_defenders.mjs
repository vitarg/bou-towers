// Run with Node from the repository. Bake the original Three.js performances
// into the game assets so neither Three.js nor Node is needed at runtime.
import { mkdir, writeFile } from 'node:fs/promises'
import { AnimationClip, Color, QuaternionKeyframeTrack, Uint8BufferAttribute, VectorKeyframeTrack } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { createTower } from '../../src/towers.js'

// GLTFExporter reads its binary buffers through the browser FileReader API.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}

const output = new URL('../defenders/', import.meta.url)
await mkdir(output, { recursive: true })

function galleryMesh(source) {
  const mesh = mergeVertices(source)
  // Match the sRGB vertex palette used by the rest of the Compatibility project.
  const colors = mesh.getAttribute('color')
  const rgb = new Color()
  const packed = new Uint8BufferAttribute(colors.count * 3, 3, true)
  for (let i = 0; i < colors.count; i++) {
    rgb.fromBufferAttribute(colors, i).convertLinearToSRGB()
    packed.setXYZ(i, rgb.r, rgb.g, rgb.b)
  }
  mesh.setAttribute('color', packed)
  return mesh
}

function clip(tower, name, duration, turn = 0) {
  const tracks = []
  const frames = Math.ceil(duration * 30)
  const times = Array.from({ length: frames + 1 }, (_, i) => duration * i / frames)
  const samples = new Map()
  tower.platform.traverse(node => {
    if (node.isMesh) samples.set(node, { position: [], quaternion: [], scale: [] })
  })
  for (const t of times) {
    tower.animate(t, 0, name === 'Idle' ? 0 : 1 - t / duration, turn)
    for (const [node, pose] of samples) {
      pose.position.push(...node.position)
      pose.quaternion.push(...node.quaternion)
      // glTF does not animate visibility.
      pose.scale.push(...(node.visible ? node.scale : [0.001, 0.001, 0.001]))
    }
  }
  for (const [node, pose] of samples) {
    for (const [key, values] of Object.entries(pose)) {
      const size = values.length / times.length
      if (values.every((v, i) => v === values[i % size])) continue
      const Track = key === 'quaternion' ? QuaternionKeyframeTrack : VectorKeyframeTrack
      tracks.push(new Track(node.uuid + '.' + key, times, values))
    }
  }
  return new AnimationClip(name, duration, tracks)
}

for (const [kind, name] of [['archer', 'outpost'], ['rifle', 'falcon'], ['cannon', 'rockfall']]) {
  for (const pair of [false, true]) {
    const tower = createTower(kind, pair)
    const group = tower.platform.removeFromParent()
    group.name = 'Gallery'
    group.position.set(0, 0, 0)
    tower.crew.forEach(({ root }, i) => { root.name = 'Guard' + (i + 1) })
    // The Three.js marker changes parents at runtime. Export both fixed attachment points.
    tower.muzzle.parent.name = 'Release'
    if (kind === 'archer' && pair) tower.crew[1].muzzle.name = 'AlternateRelease'
    const meshes = new Map()
    group.traverse(node => {
      if (!node.isMesh) return
      if (!meshes.has(node.geometry)) meshes.set(node.geometry, galleryMesh(node.geometry))
      node.geometry = meshes.get(node.geometry)
    })
    const animations = [clip(tower, 'Idle', 2 * Math.PI / 2.7), clip(tower, 'Action', 0.45)]
    if (kind === 'archer' && pair) animations.push(clip(tower, 'Alternate', 0.45, 1))
    tower.animate(0, 0, 0)
    const data = await new GLTFExporter().parseAsync(group, { binary: true, animations })
    await writeFile(new URL(name + (pair ? '-pair' : '') + '.glb', output), new Uint8Array(data))
  }
}
