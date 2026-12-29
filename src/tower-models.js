import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { craft } from './argun/craft.js'

const designs = new Map()

// Each moving part has one mesh, with separate groups for the atlas, metal
// and plain colours. Share the geometry and both palettes across all sites.
export function prepareTowers(scene, atlas) {
  atlas.flipY = false
  atlas.colorSpace = T.SRGBColorSpace
  const painted = new Map(), flags = new Map()
  for (const variant of scene.children) {
    const design = { ...variant.userData, stages: new Map() }
    for (const group of variant.children) {
      const part = group.name.slice(variant.name.length + 1)
      const geometry = mergeGeometries(group.children.map(m => m.geometry), true)
      // The atlas already contains painted grain. Keep weather and wind only.
      geometry.setAttribute('finishType', new T.Uint8BufferAttribute(new Uint8Array(geometry.attributes.position.count), 1))
      const classic = group.children.map(m => m.material)
      const palette = part === 'banner' ? flags : painted
      const cinema = classic.map(m => {
        if (m.name === 'Atlas') m.map = atlas
        if (!palette.has(m)) palette.set(m, craft(m.clone(), part === 'banner' ? 'flag' : 'building'))
        return palette.get(m)
      })
      design[part] = { geometry, classic, cinema }
    }
    designs.set(variant.name, design)
  }
}

export function designFor(kind, level = 0) {
  return designs.get(kind + Number(level))
}

// Highest solid part above the site, including the crew but excluding the flag.
export function towerTop({kind, level}) {
  const design = designFor(kind, level)
  return .259 + design.deck + (kind === 'rifle' ? (level ? 1.88 : 1.57) : 1.09)
}

export function towerModel(kind, upgraded, preview) {
  const design = designFor(kind, upgraded)
  const root = new T.Group()
  const parts = []
  function mesh(name) {
    const part = design[name]
    const obj = new T.Mesh(part.geometry, part.classic)
    obj.name = name
    obj.castShadow = obj.receiveShadow = true
    parts.push([obj, part])
    return obj
  }
  const body = mesh('body'), banner = mesh('banner')
  banner.position.fromArray(design.flag)
  const platform = new T.Group()
  platform.position.y = design.deck
  root.add(body, banner, platform)
  if (preview && design.prop) root.add(mesh('prop'))

  let cannon
  if (kind === 'cannon') {
    const gun = mesh('carriage'), tube = mesh('barrel'), wheels = mesh('wheels')
    const muzzle = new T.Object3D()
    muzzle.position.z = design.length
    tube.position.y = design.axle
    tube.add(muzzle)
    // The pair of wheels shares an axle slightly ahead of the trunnions.
    wheels.position.set(0, design.wheelRadius, .043)
    gun.add(tube, wheels)
    const shot = mesh('shot')
    platform.add(gun, shot)
    cannon = { gun, tube, wheels, muzzle, shot }
  }

  function setPainted(enabled) {
    for (const [obj, part] of parts) obj.material = enabled ? part.cinema : part.classic
  }

  // Raise the actual textured walls in courses, sharing normals, colour and UVs.
  // Never mutate the shared finished mesh or another tower's build stage.
  function constructionStage(deckTime) {
    if (upgraded || deckTime >= (kind === 'rifle' ? .18 : 0)) return design.body.geometry
    const height = deckTime < 0
      ? design.deck * (1 + Math.floor((deckTime + .45) / .03)) / 16
      : design.deck + .78 + .16 * Math.floor(deckTime / .045)
    if (!design.stages.has(height)) {
      const source = design.body.geometry
      const stage = new T.BufferGeometry()
      stage.attributes = { ...source.attributes, position: source.attributes.position.clone() }
      const p = stage.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, Math.min(height, p.getY(i)))
      // Discard the unbuilt upper floors instead of flattening them on top
      // of one another, where their textures would flicker.
      const indices = [], vertices = source.index.array
      for (const { start, count, materialIndex } of source.groups) {
        const offset = indices.length
        for (let i = start; i < start + count; i += 3) {
          const a = vertices[i], b = vertices[i+1], c = vertices[i+2]
          if (Math.min(p.getY(a), p.getY(b), p.getY(c)) < height - 1e-5) indices.push(a,b,c)
        }
        stage.addGroup(offset, indices.length - offset, materialIndex)
      }
      stage.setIndex(indices)
      design.stages.set(height, stage)
    }
    return design.stages.get(height)
  }
  return { root, body, banner, platform, cannon, setPainted, constructionStage }
}
