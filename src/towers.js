import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { craft,finish } from './argun/craft.js'
import { towers } from './campaign.js'
import { createDefender } from './units.js'
import { towerModel } from './tower-models.js'
import { model } from './models.js'

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
const paintedStone = craft(material.clone())
const paintedCloth = craft(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading:true }), 'flag')
const hatchMaterials = new Map()

// Keep one draw for the masonry, slate, timber and tapestries. The valley
// shader needs the surface on each face, even when their colours coincide.
function watchPart(name, treatment) {
  const part = new THREE.BufferGeometry()
  part.attributes = { ...model(name).attributes }
  const surfaces = new Uint8Array(part.attributes.position.count).fill(treatment)
  part.setAttribute('finishType', new THREE.BufferAttribute(surfaces, 1))
  return part
}

const keep = mergeGeometries([
  watchPart('watch-keep', finish.stone),
  watchPart('watch-roof', finish.slate),
  watchPart('watch-joinery', finish.wood),
  watchPart('watch-hangings', finish.cloth),
])
const watchFlag = watchPart('watch-flag', finish.cloth)

function mesh(geometry, mat = material) {
  const obj = new THREE.Mesh(geometry, mat)
  obj.castShadow = obj.receiveShadow = true
  return obj
}

export function createWatchtower(seed = 0, painted = false) {
  const root = new THREE.Group()
  const body = mesh(keep, painted ? paintedStone : material)
  const banner = mesh(watchFlag, painted ? paintedCloth : fabric)
  banner.position.set(-.752, 5.059, -.416)
  banner.rotation.y = Math.sin(seed) * .21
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
  const spacing = kind === 'archer' ? .42 : .34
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
      person.root.position.set(sign * spacing, 0, kind === 'rifle' ? 0.84 : 0.14)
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
    const {root: arriving, arms, soldier} = crew.at(-1)
    const uncover = clipAtHatch(arriving, root.position.y + platform.position.y)
    const hatch = mesh(model('watch-hatch'))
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
        left.x = -spacing * THREE.MathUtils.smoothstep(age, 0, 0.2)
      }
      hatch.position.x = arriving.position.x
      hatch.position.z = arriving.position.z
      const open = THREE.MathUtils.smoothstep(deck, 0, 0.08) - THREE.MathUtils.smoothstep(deck, 0.28, close)
      hatch.scale.z = open * (kind === 'rifle' ? 0.6 : 1)
      hatch.visible = hatch.scale.z > 0
      arriving.visible = deck >= 0.08
      arriving.position.y = THREE.MathUtils.smoothstep(deck, 0.08, 0.28) - 1
      // Lean through the opening, shift the weight onto the deck and stand up.
      const climb = THREE.MathUtils.smoothstep(deck, .08, .2) - THREE.MathUtils.smoothstep(deck, .22, close)
      soldier.rotation.x += .33 * climb
      soldier.rotation.z += .14 * climb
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
    // Keep the pennant visible from both the front and the portrait side view.
    banner.rotation.y = -.46 + .12 * Math.sin(time * 2.6 + seed) + .06 * Math.sin(time * 4.1 + seed)
    if (kind !== 'rifle' && !socket && !preview) {
      const setback = cannon ? .86 : upgraded ? .99 : .74
      const rear = yaw + (cannon ? .51 : 1.06)
      banner.position.x = -setback * Math.sin(rear)
      banner.position.z = -setback * Math.cos(rear)
    }
    if (cannon) {
      // A sharp kick, a brief stop against the chocks and a slower return.
      const age = 1 - recoil
      const kick = 1 - Math.max(0, 1 - age / .21) ** 2 - THREE.MathUtils.smoothstep(age, .29, 1)
      cannon.tube.rotation.x = -pitch - .058 * kick + .084 * age * recoil
      cannon.gun.position.z = -.205 * kick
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
        defender.root.position.x = upgraded ? (i * 2 - 1) * spacing : 0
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
    const building = !!construction
    construction?.(time, shots)
    if (cannon) cannon.wheels.rotation.x = cannon.gun.position.z / cannon.wheels.position.y
    return building
  }
  return { root, animate, muzzle, banner, platform, crew, startConstruction, setPainted }
}
