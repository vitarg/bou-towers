import * as THREE from 'three'
import { craft,finish } from './argun/craft.js'
import { towers } from './campaign.js'
import { createDefender } from './units.js'
import { towerModel } from './tower-models.js'

const cloth = 0x086061
const stone = [0xb19d80, 0xc3ae8a, 0xcfbc9b, 0xdac9a9, 0xc7b494, 0xa99984]
const slate = [0x536062, 0x606b6a, 0x687676, 0x495455]
const timber = 0x583623, cedar = 0x955f38, brass = 0xd69940, ivory = 0xffe6ae
const iron = 0x282e33, shade = 0x28211d, mortar = 0x75664f
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
const paintedStone = craft(material.clone())
const paintedCloth = craft(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading:true }), 'flag')
const patina=new Map([
  ...[...stone,mortar].map(color=>[color,finish.stone]),
  ...slate.map(color=>[color,finish.slate]),
  ...[cloth,ivory].map(color=>[color,finish.cloth]),
  ...[timber,cedar].map(color=>[color,finish.wood]),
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

function masonry({ turn, box, quad }, width, neck, h) {
  let state = Math.round(width * 852 + h * 731)
  const rand = () => (state = state * 16807 % 2147483647) / 2147483647
  const radius = y => (width + (neck - width) * y / h) / 2
  const top = 2 * radius(h) - 0.03
  box(mortar, 0, h / 2, 0, width - 0.03, h, width - 0.03, top, top)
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
        const tint = stone[Math.floor(rand() * stone.length)]
        const point = (u, y, z = r) => [u * radius(y), y, radius(y) + z]
        const left = point(a, hi - 0.017), right = point(b - 0.012, hi - 0.017)
        quad(tint, point(a, lo), point(b - 0.012, lo), right, left)
        quad(stone[3], left, right, point(b - 0.012, hi, -0.01), point(a, hi, -0.01))
        quad(stone[0], right, point(b - 0.012, lo), point(b - 0.012, lo, -0.02), point(b - 0.012, hi, -0.02))
        a = b
      }
      // Stagger the longer return from one wall to the next. Only the
      // exposed bevels and two outer faces of each corner stone are needed.
      const wide = .158 + (i % 2) * .048, deep = .206 - (i % 2) * .048
      const corner = (dx, dz, y) => [radius(y)+dx, y, radius(y)+dz]
      const tint = stone[[2,1,3,4][(i+side)%4]]
      const edge = (a,b) => {
        const p = (point,y,inset=0) => corner(point[0]-inset,point[1]-inset,y)
        quad(tint,p(a,lo),p(b,lo),p(b,hi-.025),p(a,hi-.025))
        quad(stone[3],p(a,hi-.025),p(b,hi-.025),p(b,hi,.022),p(a,hi,.022))
      }
      edge([-wide,.055],[.026,.055])
      edge([.026,.055],[.055,.026])
      edge([.055,.026],[.055,-deep])
    }
  }
  turn(0)
  return radius
}

function hanging({ tri, box, rod, quad }, cloth, x, y, z, width, length) {
  for (const sign of [-1, 1]) box(timber, x + width * 0.56 * sign, y, z - 0.14, 0.055, 0.06, 0.28)
  rod(timber, [x - width * 0.65, y, z], [x + width * 0.65, y, z], 0.04)
  for (const sign of [-1,1]) {
    const end = x + sign * width * .65
    rod(brass, [end - .023,y,z], [end + .023,y,z], .05)
    box(cedar, x+sign*width*.36,y-.012,z,.053,.119,.095)
  }
  box(cloth, x, y - length / 2, z, width, length, 0.038)
  const at = (u, v, d = 0.021) => [x + u * width, y - v * length, z + d]
  tri(cloth, at(-0.5, 1), at(0, 1.16), at(0.5, 1))
  for (const edge of [-0.44, 0.41])
    quad(ivory, at(edge, 1), at(edge + 0.03, 1), at(edge + 0.03, 0), at(edge, 0))
  for (const [size, tint, d] of [[0.32, ivory, 0.024], [0.19, cloth, 0.026], [0.08, ivory, 0.028]]) {
    quad(tint, at(0, 0.48 + size, d), at(size, 0.48, d), at(0, 0.48 - size, d), at(-size, 0.48, d))
  }
}

function facade(p, radius) {
  const { turn, box, rod } = p
  for (let side = 0; side < 4; side++) {
    turn(side)
    // Recessed windows with broad flat lintels and a raised stone sill.
    for (const y of [0.69, 1.7, 2.82]) {
      for (const x of [-0.414, 0.414]) {
        const z = radius(y)
        box(shade, x, y, z + 0.025, 0.102, 0.32, 0.062)
        box(stone[3], x, y + 0.18, z + 0.029, 0.27, 0.075, 0.13)
        box(stone[0], x, y - 0.17, z + 0.06, 0.22, 0.06, 0.1)
      }
    }
    if (side % 2 === 0) {
      const z = radius(0.26) + 0.065
      box(shade, 0, 0.46, z - 0.04, 0.51, 0.76, 0.09)
      for (let i = -2; i <= 2; i++) box(i % 2 ? cedar : timber, i * 0.089, 0.46, z + 0.012, 0.084, 0.72, 0.04)
      for (const y of [0.28, 0.65]) {
        box(iron, 0, y, z + 0.047, 0.46, 0.056, 0.04)
        for(const x of [-.176,.176]) rod(brass,[x,y,z+.065],[x,y,z+.078],.014,6)
      }
      for (const x of [-0.28, 0.28]) box(stone[2], x, 0.45, z, 0.1, 0.71, 0.14)
      for(let j=0;j<7;j++){
        const corner=(u,r,d)=>[Math.sin(u)*r,.802+Math.cos(u)*r*.69,z+d]
        const a=(j-3.5)*Math.PI/7,b=(j-2.5)*Math.PI/7-.014
        p.quad(stone[2+j%2],corner(a,.22,.093),corner(b,.22,.093),corner(b,.342,.093),corner(a,.342,.093))
        p.quad(stone[1],corner(a,.342,.093),corner(b,.342,.093),corner(b,.342,-.16),corner(a,.342,-.16))
        p.tri(j%2?timber:cedar,[0,.793,z+.023],corner(b,.224,.023),corner(a,.224,.023))
      }
      rod(brass, [0.13, 0.46, z + 0.04], [0.13, 0.46, z + 0.08], 0.035)
    }
    hanging(p, cloth, 0, 3.27, radius(3.27 - 1.54 * 1.16) + 0.067, 0.6, 1.54)
  }
  turn(0)
}

function summit({ box, turn }, painted) {
  const y = 4.15
  for (let side = 0; side < 4; side++) {
    turn(side)
    const z = 1.02 * 0.5 + 0.066
    for (const x of [-0.22, 0.22]) {
      box(stone[0], x, y - 0.51, z + 0.06, 0.13, 0.24, 0.17, 0.16, 0.32)
      box(stone[3], x, y - 0.33, z + 0.12, 0.15, 0.21, 0.31)
    }
    box(shade, 0, y - 0.31, z + 0.135, 0.32, 0.23, 0.069)
    box(stone[2], 0, y - 0.45, z + 0.132, 0.63, 0.088, 0.28)
    box(stone[3], 0, y - 0.16, z + 0.132, 0.68, 0.11, 0.31)
  }
  turn(0)
  const edge = painted ? 1.63 : 1.66
  box(cloth, 0, y - 0.064, 0, edge - 0.045, 0.105, edge - 0.045)
  for (let i = 0; i < 11; i++) {
    const width = edge - i * (edge - 0.29) / 10
    const tint = slate[i % 4]
    box(tint, 0, y + 0.044 + 0.088 * i, 0, width, 0.091, width, width - 0.045, width - 0.045)
  }
  box(stone[3], 0, y + 1.058, 0, 0.2, 0.184, 0.2, 0.095, 0.095)
}

function watchFlag(painted) {
  return geometry('watch-flag-' + painted, ({ quad }) => {
    const at = (u, v) => [
      -(u - (v === 0.45 ? Math.max(0, u - 0.75) : 0)) * 1.04,
      (v - 1) * 0.56 * (1 - 0.22 * u) - 0.11 * Math.sin(3 * u),
      0.095 * Math.sin(u * 7) + 0.21 * u * (1 - v),
    ]
    const steps = painted ? 20 : 10
    for (let i = 0; i < steps; i++) {
      const a = i / steps, b = a + 1 / steps
      for (const [lo, hi] of [[0, 0.08], [0.08, 0.45], [0.45, 0.92], [0.92, 1]]) {
        const edge = lo === 0 || hi === 1 || (painted && i===1)
        quad(edge ? ivory : cloth, at(a, lo), at(b, lo), at(b, hi), at(a, hi))
      }
    }
  })
}

export function createWatchtower(seed = 0, painted = false) {
  const root = new THREE.Group()
  const x = -0.61, y = 4.78, z = -0.39
  const body = mesh('watch-' + painted, p => {
    const radius = masonry(p, 1.8, 1.02, 4.15 - 0.09)
    facade(p, radius)
    summit(p, painted)
    p.rod(timber, [x, 4.15 - 0.28, z], [x, y + 0.08, z], 0.036)
    p.rod(brass, [x, y + 0.05, z], [x, y + 0.19, z], 0.067, 6, 0.007)
  }, painted ? paintedStone : material)
  const banner = new THREE.Mesh(watchFlag(painted), painted ? paintedCloth : fabric)
  banner.castShadow = banner.receiveShadow = true
  banner.position.set(x, y, z)
  banner.rotation.y = Math.sin(seed) * 0.21
  root.add(body, banner)
  return root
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

// Walk around the square balcony, staying one step inside the rail.
// Use the platform's rotation directly, including halfway through a
// replay turn. Interpolating two distances would cut through a corner.
export function atRail(marksman) {
  const { y, w } = marksman.parent.quaternion
  const s = 2 * y * w, c = 1 - 2 * y * y
  const { x } = marksman.position
  const rail = marksman.userData.rail
  const reachX = s ? (rail - x * c * Math.sign(s)) / Math.abs(s) : Infinity
  const reachZ = c ? (rail + x * s * Math.sign(c)) / Math.abs(c) : Infinity
  marksman.position.z = Math.min(reachX, reachZ)
}

export function createTower(kind, upgraded = false, seed = 0, socket, preview = false) {
  const { root, body, banner, platform, cannon, setPainted, constructionStage } = towerModel(kind, upgraded, preview)
  if (socket) banner.position.set(socket.x, banner.position.y, socket.z)
  if (kind === 'rifle' && !preview) {
    // Anchor the pole on the shelter, clear of the riflemen's path.
    banner.position.x = -.35
    banner.position.z = -.43
  }
  if (cannon && upgraded) {
    // Let the second gunner roll a ball beside the wheel. The spare rack
    // fits diagonally behind his boots through a full turn of the gun.
    cannon.shot.rotation.y = -Math.PI / 4
    cannon.shot.position.set(.283, 0, -1.25)
  }
  const crew = []
  for (const sign of upgraded ? [-1, 1] : [0]) {
    const side = sign || -1
    const person = createDefender(kind, seed + sign, side)
    if (kind === 'rifle') {
      person.root.name = 'rifleman'
      person.root.userData.rail = upgraded ? .995 : .79
    }
    if (cannon) {
      person.root.position.set(side * 0.64, 0, -0.17)
      person.root.rotation.y = -side * 0.47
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
  let construction, deckReady = -Infinity
  function startConstruction(start, initialShots = 0) {
    const rise = upgraded ? 0 : 0.45, close = 0.39
    deckReady = start + rise + close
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
      const deck = age - rise
      body.geometry = constructionStage(deck)
      if (cannon) {
        cannon.gun.visible = cannon.shot.visible = deck >= 0
        if (!upgraded) cannon.gun.position.z -= 0.38 * (1 - THREE.MathUtils.smoothstep(deck, 0, 0.26))
      } else if (upgraded) {
        const left = crew[0].root.position
        left.x = (kind === 'rifle' ? left.x : -0.28) * THREE.MathUtils.smoothstep(age, 0, 0.2)
      }
      hatch.position.x = arriving.position.x
      hatch.position.z = arriving.position.z
      const open = THREE.MathUtils.smoothstep(deck, 0, 0.08) - THREE.MathUtils.smoothstep(deck, 0.28, close)
      hatch.scale.z = open * (kind === 'rifle' ? 0.6 : 1)
      hatch.visible = hatch.scale.z > 0
      arriving.visible = deck >= 0.08
      arriving.position.y = THREE.MathUtils.smoothstep(deck, 0.08, 0.28) - 1
      // Bring the long barrel up through the hatch before lowering it over the rail.
      if (kind === 'rifle') arms.rotation.x -= 1.18 * (1 - THREE.MathUtils.smoothstep(deck, 0.19, 0.34))
      const spread = THREE.MathUtils.smoothstep(deck, 0.05, close)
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
  function animate(time, yaw, recoil, shots = 0, target, pitch = 0, range = Infinity, cooldown = Infinity, readyTime = -1) {
    platform.rotation.y = yaw
    if (target) platform.worldToLocal(target)
    banner.rotation.y = 0.2 * Math.sin(time * 2.6 + seed) + 0.06 * Math.sin(time * 4.1 + seed)
    if (kind !== 'rifle' && !socket && !preview) {
      const setback = cannon ? .86 : upgraded ? .99 : .74
      const rear = yaw + (cannon ? .51 : 1.06)
      banner.position.x = -setback * Math.sin(rear)
      banner.position.z = -setback * Math.cos(rear)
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
    // Let the last impact finish recording (1.24 s) and the rifle settle.
    // A tower built later starts its own clock as the hatch shuts.
    const rest = Math.min(time - deckReady, readyTime - (kind === 'rifle' ? delay : 1.3))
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
      const kick = active ? recoil : Math.max(0, 1 - (time - previous) / .45)
      const age = rest - .1 - (seed * .37) % .65 - i * 1.1
      const check = age > 0 && !target && !kick && reload === 1 ? age % (6.35 + ((seed + i) * .79) % 1.65) : -1
      defender.animate(time, kick, target, pitch, reload, check)
    }
    if (!construction) return false
    construction(time, shots)
    return true
  }
  return { root, animate, muzzle, banner, platform, crew, startConstruction, setPainted }
}
