import * as THREE from 'three'
import { craft,finish } from './argun/craft.js'
import { towers } from './campaign.js'
import { createDefender } from './units.js'

const profiles = {
  // Width at the foundation, width at the gallery, gallery elevation, cloth.
  rifle: [towers.rifle.width, 1.1, 3.17, 0xbc2a2a],
  archer: [towers.archer.width, 1.18, 2.98, 0x008f88],
  cannon: [towers.cannon.width, 1.62, 1.98, 0xe59a16],
  watch: [1.8, 1.02, 4.15, 0x086061],
}
const stone = [0xb19d80, 0xc3ae8a, 0xcfbc9b, 0xdac9a9, 0xc7b494, 0xa99984]
const slate = [0x536062, 0x606b6a, 0x687676, 0x495455]
const redSlate = [0x8e3931, 0x954239, 0xa44232, 0x81312a]
const timber = 0x583623, cedar = 0x955f38, brass = 0xd69940, ivory = 0xffe6ae
const iron = 0x282e33, shade = 0x28211d, mortar = 0x75664f
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
const paintedStone = craft(material.clone())
const paintedCloth = craft(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading:true }), 'flag')
const patina=new Map([
  ...[...stone,mortar].map(color=>[color,finish.stone]),
  ...[...slate,...redSlate].map(color=>[color,finish.slate]),
  ...[...Object.values(profiles).map(p=>p[3]),ivory].map(color=>[color,finish.cloth]),
  ...[timber,cedar,0xb47c48].map(color=>[color,finish.wood]),
])
const cache = new Map()
const hatchMaterials = new Map()

// Each rigid part is a single mesh. Work in a facade's local coordinates,
// turning the frame by a quarter turn to lay out the next wall.
function geometry(key, draw) {
  if (!cache.has(key)) {
    const positions = [], colors = [], finishes=[], color = new THREE.Color()
    let c = 1, s = 0
    function turn(side) {
      c = Math.cos(side * Math.PI / 2)
      s = Math.sin(side * Math.PI / 2)
    }
    function tri(tint, ...points) {
      color.setHex(tint)
      const dye=patina.get(tint)??finish.plain
      for (const [x, y, z] of points) {
        positions.push(x * c + z * s, y, z * c - x * s)
        colors.push(color.r, color.g, color.b)
        finishes.push(dye)
      }
    }
    function quad(tint, a, b, d, e) {
      tri(tint, a, b, d)
      tri(tint, a, d, e)
    }
    function solid(tint, bottom, top) {
      for (let i = 0; i < top.length; i++) {
        const j = (i + 1) % top.length
        quad(tint, bottom[i], bottom[j], top[j], top[i])
        if (i > 0 && j > 0) {
          tri(tint, top[0], top[i], top[j])
          tri(tint, bottom[0], bottom[j], bottom[i])
        }
      }
    }
    function box(tint, x, y, z, width, height, depth, topWidth = width, topDepth = depth) {
      const rect = (w, h, d) => [
        [x - w / 2, h, z + d / 2], [x + w / 2, h, z + d / 2],
        [x + w / 2, h, z - d / 2], [x - w / 2, h, z - d / 2],
      ]
      solid(tint, rect(width, y - height / 2, depth), rect(topWidth, y + height / 2, topDepth))
    }
    function rod(tint, a, b, radius, sides = 8, endRadius = radius) {
      const axis = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).normalize()
      const u = new THREE.Vector3(...(Math.abs(axis.y) > 0.95 ? [1, 0, 0] : [0, 1, 0])).cross(axis).normalize()
      const v = new THREE.Vector3().crossVectors(axis, u)
      const ring = (origin, r) => Array.from({ length: sides }, (_, i) => {
        const angle = (2 * i + 1) * Math.PI / sides
        return new THREE.Vector3(...origin).addScaledVector(u, r * Math.cos(angle)).addScaledVector(v, r * Math.sin(angle)).toArray()
      })
      solid(tint, ring(a, radius), ring(b, endRadius))
    }
    draw({ tri, quad, solid, box, rod, turn })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('finishType',new THREE.Float32BufferAttribute(finishes,1))
    geo.computeVertexNormals()
    cache.set(key, geo)
  }
  return cache.get(key)
}

function mesh(key, draw, mat = material) {
  const obj = new THREE.Mesh(geometry(key, draw), mat)
  obj.castShadow = obj.receiveShadow = true
  return obj
}

function masonry({ turn, box, quad }, width, neck, h, height = h) {
  let state = Math.round(width * 852 + h * 731)
  const rand = () => (state = state * 16807 % 2147483647) / 2147483647
  const radius = y => (width + (neck - width) * y / h) / 2
  const top = 2 * radius(height) - 0.03
  box(mortar, 0, height / 2, 0, width - 0.03, height, width - 0.03, top, top)
  box(stone[0], 0, 0, 0, width + 0.16, 0.24, width + 0.16, width + 0.06, width + 0.06)
  // Irregular limestone courses. A tiny bevel catches the sun on each edge.
  for (let side = 0; side < 4; side++) {
    turn(side)
    const courses = Math.round(h / 0.19)
    for (let i = 0; i < courses; i++) {
      const lo = h * i / courses, hi = h * (i + 1) / courses - 0.009
      let a = -1
      while (a < 1) {
        let b = a + (0.25 + 0.29 * rand()) / radius(lo)
        if (b > 1 - 0.21 / radius(lo)) b = 1
        const r = 0.006 + 0.019 * rand()
        // Consume the same random values on every side, even for unlaid stones.
        const tint = stone[Math.floor(rand() * stone.length)]
        if (hi > height) {
          a = b
          continue
        }
        const point = (u, y, z = r) => [u * radius(y), y, radius(y) + z]
        const left = point(a, hi - 0.017), right = point(b - 0.012, hi - 0.017)
        quad(tint, point(a, lo), point(b - 0.012, lo), right, left)
        quad(stone[3], left, right, point(b - 0.012, hi, -0.01), point(a, hi, -0.01))
        quad(stone[0], right, point(b - 0.012, lo), point(b - 0.012, lo, -0.02), point(b - 0.012, hi, -0.02))
        a = b
      }
    }
  }
  turn(0)
  return radius
}

function hanging({ tri, box, rod, quad }, cloth, x, y, z, width, length) {
  for (const sign of [-1, 1]) box(timber, x + width * 0.56 * sign, y, z - 0.14, 0.055, 0.06, 0.28)
  rod(timber, [x - width * 0.65, y, z], [x + width * 0.65, y, z], 0.04)
  box(cloth, x, y - length / 2, z, width, length, 0.038)
  const at = (u, v, d = 0.021) => [x + u * width, y - v * length, z + d]
  tri(cloth, at(-0.5, 1), at(0, 1.16), at(0.5, 1))
  for (const edge of [-0.44, 0.41])
    quad(ivory, at(edge, 1), at(edge + 0.03, 1), at(edge + 0.03, 0), at(edge, 0))
  for (const [size, tint, d] of [[0.32, ivory, 0.024], [0.19, cloth, 0.026], [0.08, ivory, 0.028]]) {
    quad(tint, at(0, 0.48 + size, d), at(size, 0.48, d), at(0, 0.48 - size, d), at(-size, 0.48, d))
  }
}

function facade(p, kind, upgraded, radius, height = Infinity) {
  const { turn, box, rod } = p
  const [, , h, cloth] = profiles[kind]
  const watch = kind === 'watch'
  for (let side = 0; side < 4; side++) {
    turn(side)
    // Recessed windows with broad flat lintels and a raised stone sill.
    for (const y of watch ? [0.69, 1.7, 2.82] : [0.63, 1.55]) {
      if (y > h - 0.75 || y + 0.22 > height) continue
      for (const x of [-0.43, 0.43]) {
        const z = radius(y)
        box(shade, x, y, z + 0.025, 0.102, 0.32, 0.062)
        box(stone[3], x, y + 0.18, z + 0.029, 0.27, 0.075, 0.13)
        box(stone[0], x, y - 0.17, z + 0.06, 0.22, 0.06, 0.1)
      }
    }
    if (side % 2 === 0 && height >= 0.95) {
      const z = radius(0.26) + 0.065
      box(shade, 0, 0.46, z - 0.04, 0.51, 0.76, 0.09)
      for (let i = -2; i <= 2; i++) box(i % 2 ? cedar : timber, i * 0.089, 0.46, z + 0.012, 0.084, 0.72, 0.04)
      for (const y of [0.28, 0.65]) box(iron, 0, y, z + 0.047, 0.46, 0.056, 0.04)
      for (const x of [-0.28, 0.28]) box(stone[2], x, 0.45, z, 0.1, 0.71, 0.14)
      box(stone[3], 0, 0.88, z, 0.78, 0.14, 0.22)
      rod(brass, [0.13, 0.46, z + 0.04], [0.13, 0.46, z + 0.08], 0.035)
    }
    const y = h - (watch ? 0.88 : 0.33)
    if (y > height) continue
    const length = watch ? 1.54 : kind === 'cannon' ? 0.48 : 0.93
    if (!upgraded || kind === 'rifle') {
      hanging(p, cloth, 0, y, radius(y - length * 1.16) + 0.067, watch ? 0.6 : 0.5, length)
    }
    if (upgraded) {
      for (const x of [-0.51, 0.51]) box(brass, x, y - 0.14, radius(y) + 0.08, 0.16, 0.16, 0.09)
    }
  }
  turn(0)
}

function gallery(p, kind, upgraded, radius) {
  const { turn, box, rod } = p
  const [, , h, cloth] = profiles[kind]
  const cannon = kind === 'cannon', rifle = kind === 'rifle'
  const half = cannon ? 1.15 : rifle ? 1.12 : 0.9
  const trim = upgraded ? brass : cedar
  box(timber, 0, h - 0.18, 0, half * 2 - 0.1, 0.21, half * 2 - 0.1)
  for (let i = 0; i < 13; i++) {
    const span = half * 2 / 13
    box(i % 3 ? cedar : 0xb47c48, (i - 6) * span, h - 0.04, 0, span - 0.009, 0.08, half * 2)
  }
  for (let side = 0; side < 4; side++) {
    turn(side)
    for (const x of [-half * 0.65, half * 0.65]) {
      rod(timber, [x * 0.78, h - 0.91, radius(h - 0.91) - 0.04], [x, h - 0.19, half], 0.086, 4)
      box(cedar, x, h - 0.25, half - 0.16, 0.17, 0.17, 0.53)
      box(trim, x, h - 0.25, half + 0.11, 0.115, 0.115, 0.022)
    }
    box(cloth, 0, h - 0.123, half, half * 2, 0.16, 0.076)
    box(trim, 0, h - 0.036, half, half * 2 + 0.08, 0.065, 0.099)
    if (rifle) {
      for (const x of [-half + 0.05, 0]) box(timber, x, h + 0.12, half - 0.05, 0.095, 0.31, 0.095)
      box(trim, 0, h + 0.24, half - 0.05, half * 2, 0.075, 0.086)
    } else {
      // Corner merlons frame the defenders while keeping the platform open.
      const corner = half - 0.145, height = cannon ? 0.31 : 0.46
      box(stone[0], 0, h + 0.076, half - 0.098, half * 2, 0.16, 0.19)
      box(stone[2], corner, h + height / 2, corner, 0.32, height, 0.32, 0.28, 0.28)
      box(upgraded ? brass : stone[3], corner, h + height, corner, 0.37, 0.08, 0.37)
      box(cloth, 0, h + 0.12, half - 0.1, half * 2 - 0.56, 0.14, 0.223)
      box(trim, 0, h + 0.21, half - 0.1, half * 2 - 0.58, 0.066, 0.24)
      if (upgraded) hanging(p, cloth, 0, h + 0.17, half + 0.16, 0.62, cannon ? 0.76 : 1.02)
    }
  }
  turn(0)
}

function summit({ box, turn }, kind, upgraded, rows = 11, painted = false) {
  const [, neck, h, cloth] = profiles[kind]
  const watch = kind === 'watch'
  const y = watch ? h : h + 1.04
  if (!watch) {
    box(stone[2], 0, h + 0.51, 0, 0.84, 1.02, 0.84, 0.76, 0.76)
    box(cloth, 0, y - 0.17, 0, 0.84, 0.24, 0.84)
  }
  for (let side = 0; side < 4; side++) {
    turn(side)
    const z = watch ? neck * 0.5 + 0.066 : 0.37
    for (const x of [-0.22, 0.22]) {
      box(stone[0], x, y - 0.51, z + 0.06, 0.13, 0.24, 0.17, 0.16, 0.32)
      box(stone[3], x, y - 0.33, z + 0.12, 0.15, 0.21, 0.31)
    }
    box(shade, 0, y - 0.31, z + 0.135, 0.32, 0.23, 0.069)
    box(stone[2], 0, y - 0.45, z + 0.132, 0.63, 0.088, 0.28)
    box(stone[3], 0, y - 0.16, z + 0.132, 0.68, 0.11, 0.31)
  }
  turn(0)
  const edge = watch ? (painted ? 1.63 : 1.66) : 1.36
  box(cloth, 0, y - 0.064, 0, edge - 0.045, 0.105, edge - 0.045)
  for (let i = 0; i < rows; i++) {
    const width = edge - i * (edge - 0.29) / 10
    const tint = upgraded && i % 4 === 0 ? brass : (watch ? slate : redSlate)[i % 4]
    box(tint, 0, y + 0.044 + 0.088 * i, 0, width, 0.091, width, width - 0.045, width - 0.045)
  }
  if (rows === 11) box(upgraded ? brass : stone[3], 0, y + 1.058, 0, 0.2, 0.184, 0.2, 0.095, 0.095)
}

// The artillery and bow crews turn on an open platform. Carry the standard
// behind them so the line of fire is clear in every direction.
const rotating = kind => kind === 'archer' || kind === 'cannon'
const staff = 1.81

function flag(kind, upgraded, painted) {
  const tint = profiles[kind][3]
  return geometry('flag-' + kind + upgraded + painted, ({ quad, rod }) => {
    if (rotating(kind)) {
      rod(timber, [0, -staff - .04, 0], [0, .08, 0], .034)
      rod(brass, [0, .05, 0], [0, .19, 0], .062, 6, .007)
    }
    const at = (u, v) => [
      -(u - (v === 0.45 ? Math.max(0, u - 0.75) : 0)) * (upgraded ? 1.24 : 1.04),
      (v - 1) * (upgraded ? 0.67 : 0.56) * (1 - 0.22 * u) - 0.11 * Math.sin(3 * u),
      0.095 * Math.sin(u * 7) + 0.21 * u * (1 - v),
    ]
    const steps = painted ? 20 : 10
    for (let i = 0; i < steps; i++) {
      const a = i / steps, b = a + 1 / steps
      for (const [lo, hi] of [[0, 0.08], [0.08, 0.45], [0.45, 0.92], [0.92, 1]]) {
        const edge = lo === 0 || hi === 1 || (painted && i===1)
        quad(edge ? (upgraded ? brass : ivory) : tint, at(a, lo), at(b, lo), at(b, hi), at(a, hi))
      }
    }
  })
}

function towerBody(kind, upgraded, painted = false) {
  const [width, neck, h] = profiles[kind]
  const root = new THREE.Group()
  // Keep the rifle standard on the eaves, above every firing position.
  const x = kind === 'watch' ? -0.61 : kind === 'rifle' ? -0.45 : -0.77
  const y = h + (kind === 'watch' ? 0.63 : kind === 'rifle' ? 2.32 : staff)
  const z = kind === 'watch' ? -0.39 : kind === 'rifle' ? -0.41 : -0.69
  function shell(p, rows) {
    const radius = masonry(p, width, neck, h - 0.09)
    facade(p, kind, upgraded, radius)
    if (kind !== 'watch') gallery(p, kind, upgraded, radius)
    if (kind === 'watch' || kind === 'rifle') summit(p, kind, upgraded, rows, painted)
    if (rotating(kind)) return
    p.rod(timber, [x, h + (kind === 'rifle' ? 0.96 : -0.28), z], [x, y + 0.08, z], 0.036)
    p.rod(brass, [x, y + 0.05, z], [x, y + 0.19, z], 0.067, 6, 0.007)
  }
  const key = kind + upgraded + (kind==='watch' && painted ? '-painted' : '')
  const body = mesh(key, shell, painted ? paintedStone : material)
  const banner = new THREE.Mesh(flag(kind, upgraded, painted), painted ? paintedCloth : fabric)
  banner.castShadow = banner.receiveShadow = true
  banner.position.set(x, y, z)
  root.add(body, banner)
  return { root, body, banner, shell }
}

function risingWall(kind, progress) {
  const [width, neck, h] = profiles[kind]
  const wall = h - 0.09
  const courses = Math.round(wall / 0.19)
  const laid = 1 + Math.floor(progress * courses)
  return geometry(kind + '-wall-' + laid, p => {
    const height = wall * laid / courses
    const radius = masonry(p, width, neck, wall, height)
    facade(p, kind, false, radius, height)
  })
}

// A gallery overhangs its stone walls. Hide the parts of the climbing defender
// below the floor, including the rifle barrel, until they clear the hatch.
function clipAtHatch(defender, height) {
  if (!hatchMaterials.has(height)) {
    const clipped = material.clone()
    clipped.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -height)]
    clipped.clipShadows = true
    hatchMaterials.set(height, clipped)
  }
  const parts = []
  defender.traverse(part => {
    if (!part.isMesh) return
    parts.push([part, part.material])
    part.material = hatchMaterials.get(height)
  })
  return () => {
    for (const [part, uniform] of parts) part.material = uniform
  }
}

function cannonModel(upgraded) {
  const gun = mesh('gun-' + upgraded, ({ box, rod }) => {
    for (const sign of [-1, 1]) {
      const x = 0.34 * sign
      box(cedar, x * 0.65, 0.29, -0.04, 0.114, 0.31, 1.04)
      for (let i = 0; i < 10; i++) {
        const pt = (n, r) => [x, 0.296 + r * Math.cos(n * Math.PI / 5), 0.16 + r * Math.sin(n * Math.PI / 5)]
        rod(timber, pt(i, 0.265), pt(i + 1, 0.265), 0.05, 4)
        rod(cedar, pt(i, 0.01), pt(i, 0.25), 0.029, 4)
      }
    }
    rod(timber, [-0.42, 0.296, 0.16], [0.42, 0.296, 0.16], 0.084)
    rod(iron, [-0.235, 0.55, 0], [0.235, 0.55, 0], 0.071)
  })
  // Elevate around the trunnions. Leave both wheels on the gallery.
  const tube = mesh('barrel-' + upgraded, ({ rod }) => {
    const trim = upgraded ? brass : 0x6a7473
    const body = upgraded ? 0x996028 : iron
    const radius = upgraded ? 0.205 : 0.164
    rod(body, [0, 0, -0.46], [0, 0, 1.17], radius + 0.067, 12, radius)
    for (const z of [-0.39, -0.14, 0.22, 1.12]) {
      const r = radius + 0.099 - 0.042 * (z + 0.4)
      rod(trim, [0, 0, z - 0.046], [0, 0, z + 0.056], r, 12)
    }
    rod(0x100e0e, [0, 0, 1.174], [0, 0, 1.18], radius * 0.76, 12)
  })
  const muzzle = new THREE.Object3D()
  muzzle.position.z = 1.18
  tube.position.y = 0.55
  tube.add(muzzle)
  gun.add(tube)
  return { gun, tube, muzzle }
}

export function createWatchtower(seed = 0, painted = false) {
  const { root, banner } = towerBody('watch', false, painted)
  banner.rotation.y = Math.sin(seed) * 0.21
  return root
}

// Walk around the square balcony, staying one step inside the rail.
// Use the platform's rotation directly, including halfway through a
// replay turn. Interpolating two distances would cut through a corner.
export function atRail(marksman) {
  const { y, w } = marksman.parent.quaternion
  const s = 2 * y * w, c = 1 - 2 * y * y
  const { x } = marksman.position
  const reachX = s ? (0.91 - x * c * Math.sign(s)) / Math.abs(s) : Infinity
  const reachZ = c ? (0.91 + x * s * Math.sign(c)) / Math.abs(c) : Infinity
  marksman.position.z = Math.min(reachX, reachZ)
}

export function createTower(kind, upgraded = false, seed = 0, socket) {
  const { root, body, banner, shell } = towerBody(kind, upgraded)
  if (socket) banner.position.set(socket.x, banner.position.y, socket.z)
  const platform = new THREE.Group()
  platform.position.y = profiles[kind][2]
  root.add(platform)
  const cannon = kind === 'cannon' ? cannonModel(upgraded) : null
  if (cannon) platform.add(cannon.gun)
  const crew = []
  for (const sign of upgraded ? [-1, 1] : [0]) {
    const person = createDefender(kind, seed + sign)
    if (kind === 'rifle') person.root.name = 'rifleman'
    if (cannon) {
      person.root.position.set((sign || -1) * 0.64, 0, -0.17)
      person.root.rotation.y = -(sign || -1) * 0.47
    } else {
      person.root.position.set(sign * 0.28, 0, kind === 'rifle' ? 0.84 : 0.14)
    }
    platform.add(person.root)
    crew.push(person)
  }
  const alternate = kind === 'archer' && upgraded
  const delay = towers[kind].levels[Number(upgraded)].delay
  let reloadEnd = -Infinity
  const muzzle = new THREE.Object3D()
  const source = cannon || crew[0]
  source.muzzle.add(muzzle)
  let construction
  function startConstruction(start, initialShots = 0) {
    const finished = body.geometry
    const {root: arriving, arms} = crew.at(-1)
    const uncover = clipAtHatch(arriving, root.position.y + platform.position.y)
    const hatch = mesh('hatch', ({ box }) => {
      box(timber, 0, 0, 0, 0.59, 0.018, 0.66)
      box(shade, 0, 0.01, 0, 0.53, 0.016, 0.6)
    })
    hatch.position.y = 0.005
    platform.add(hatch)
    construction = (time, shots) => {
      // Firing always takes priority over an unfinished animation.
      const age = shots > initialShots ? 1 : Math.max(0, time - start)
      const deck = age - (upgraded ? 0 : 0.45)
      if (deck < 0) body.geometry = risingWall(kind, age / 0.45)
      else if (kind === 'rifle' && !upgraded && deck < 0.18) {
        const rows = 3 * Math.floor(deck / 0.045)
        body.geometry = geometry('rifle-roof-' + rows, p => shell(p, rows))
      } else body.geometry = finished
      if (cannon) {
        cannon.gun.visible = deck >= 0
        if (!upgraded) cannon.gun.position.z -= 0.38 * (1 - THREE.MathUtils.smoothstep(deck, 0, 0.26))
      } else if (upgraded) {
        const left = crew[0].root.position
        left.x = (kind === 'rifle' ? left.x : -0.28) * THREE.MathUtils.smoothstep(age, 0, 0.2)
      }
      hatch.position.x = arriving.position.x
      hatch.position.z = arriving.position.z
      const open = THREE.MathUtils.smoothstep(deck, 0, 0.08) - THREE.MathUtils.smoothstep(deck, 0.28, 0.39)
      hatch.scale.z = open * (kind === 'rifle' ? 0.6 : 1)
      hatch.visible = hatch.scale.z > 0
      arriving.visible = deck >= 0.08
      arriving.position.y = THREE.MathUtils.smoothstep(deck, 0.08, 0.28) - 1
      // Bring the long barrel up through the hatch before lowering it over the rail.
      if (kind === 'rifle') arms.rotation.x -= 1.18 * (1 - THREE.MathUtils.smoothstep(deck, 0.19, 0.34))
      const spread = THREE.MathUtils.smoothstep(deck, 0.05, 0.39)
      banner.visible = spread > 0
      banner.scale.set(spread, 1, spread)
      if (spread === 1) {
        uncover()
        platform.remove(hatch)
        construction = null
      }
    }
    construction(start, initialShots)
  }
  function animate(time, yaw, recoil, shots = 0, target, pitch = 0, range = Infinity, cooldown = Infinity) {
    platform.rotation.y = yaw
    if (target) platform.worldToLocal(target)
    banner.rotation.y = 0.2 * Math.sin(time * 2.6 + seed) + 0.06 * Math.sin(time * 4.1 + seed)
    if (rotating(kind) && !socket) {
      const setback = cannon ? .953 : .835
      const rear = cannon ? yaw : yaw + 1.06
      banner.position.x = -setback * Math.sin(rear)
      banner.position.z = -setback * Math.cos(rear)
    } else if (!socket) {
      // In cinema only the free cloth bends. Tilting the whole flag would
      // pull the lower tie away from the pole fixed to the roof.
      banner.rotation.x = banner.material === paintedCloth ? 0 : 0.09 * Math.sin(time * 2.7 + seed)
    }
    if (cannon) {
      // The breech kicks back after the ball clears the mouth, then settles.
      const kick = Math.min(1, (1 - recoil) * 9) * recoil * recoil
      cannon.tube.rotation.x = -pitch - 0.052 * kick
      cannon.gun.position.z = -0.244 * kick
    }
    // Idris can shorten the reload. A frozen cooldown between waves must
    // neither stop the hands nor restart the gesture on the next wave.
    if (kind === 'rifle') {
      if (recoil === 1) reloadEnd = time + delay
      reloadEnd = Math.min(reloadEnd, time + cooldown)
    }
    const reload = Math.min(1, 1 - (reloadEnd - time) / delay)
    for (const [i, defender] of crew.entries()) {
      if (kind === 'rifle') {
        defender.root.position.x = upgraded ? (i * 2 - 1) * 0.28 : 0
        atRail(defender.root)
      }
      if (kind === 'archer') {
        // Both bows aim at the same mark from different spots on the deck.
        const {x,z} = defender.root.position
        const reach = Math.max(.5, range - z)
        defender.root.rotation.y = Math.atan2(-x, reach) - Math.asin(defender.muzzle.position.x / Math.hypot(x, reach))
      }
      const active = !alternate || i === shots % 2
      if (alternate && active && muzzle.parent !== defender.muzzle) defender.muzzle.add(muzzle)
      // Each archer finishes their own draw while the other one fires.
      if (alternate && active && recoil === 1) defender.fired = time
      const previous = defender.fired ?? -Infinity
      defender.animate(time, active ? recoil : Math.max(0, 1 - (time - previous) / .45), target, pitch, reload)
    }
    if (!construction) return false
    construction(time, shots)
    return true
  }
  // Swap finishes without replacing a crew, construction animation or live muzzle.
  function setPainted(enabled) {
    body.material = enabled ? paintedStone : material
    if(cannon) cannon.gun.material = cannon.tube.material = body.material
    banner.material = enabled ? paintedCloth : fabric
    banner.geometry = flag(kind, upgraded, enabled)
  }
  return { root, animate, muzzle, banner, platform, crew, startConstruction, setPainted }
}
