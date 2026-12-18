import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createWatchtower } from './towers.js'
import { createVillager } from './units.js'

const cube = new THREE.BoxGeometry().toNonIndexed()
const round = new THREE.CylinderGeometry(.5, .5, 1, 8).toNonIndexed()
const facet = new THREE.DodecahedronGeometry(.5)
const stone = [0xac9677, 0xc3ac88, 0xd7bf99, 0xbca789, 0xd8c6a9]
const oak = 0x78492b, beam = 0x523321, teal = 0x23726a

function waterTrip(root, door) {
  const person = createVillager()
  // The scenery is disposed on map changes. Keep the fighters' material separate.
  person.root.traverse(node => { if (node.isMesh) node.material = door.material })
  root.add(person.root)
  // Follow the landing behind the washing, then the centres of the six treads.
  const path = new THREE.CatmullRomCurve3([
    [-1.66, -1.16], [-1.62, -.4], [-1.49, -.126], [-1.18, -.085],
    [-.64, -.085], [-.412, -.041], [-.368, .217], [-.44, .96], [-.44, 1.174],
  ].map(([x,z]) => new THREE.Vector3(x,0,z)))
  const { clamp, smoothstep } = THREE.MathUtils
  const tangent = new THREE.Vector3()
  return time => {
    const t = time % 26
    const leg = Math.min(t, 16 - t)
    if (leg <= .25 && !person.root.visible && !door.rotation.y) return false
    door.rotation.y = -1.45 * smoothstep(leg,.25,.95) * (1-smoothstep(leg,2.1,2.8))
    person.root.visible = leg >= 1
    if (!person.root.visible) return true
    const progress = clamp((leg-1)/5.5,0,1)
    const pos = path.getPointAt(progress,person.root.position)
    path.getTangentAt(progress,tangent)
    const slope = .093/.195
    pos.y = clamp(.592 - (pos.z+.085)*slope, .037,.595)
    const turn = smoothstep(t,8.35,9.42)
    person.root.rotation.y = Math.atan2(tangent.x,tangent.z) + turn*Math.PI
    const walking = 1-smoothstep(leg,6.2,6.5)
    const lift = smoothstep(leg,5.45,6.18)
    const dip = smoothstep(t,6.6,7.25)*(1-smoothstep(t,7.5,8.15))
    const incline = pos.z > -.085 && pos.z < 1.085 ? (turn ? slope : -slope) : 0
    person.animate((t-1)*Math.PI*18/5.5,walking,incline,lift,dip,t>=7.35)
    return true
  }
}

export function createVillage(seed = 0, inhabited = false) {
  const root = new THREE.Group()
  const parts = [], chimneys = []
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  let door
  let state = 7427 + seed
  const random = () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296
  const pick = colors => colors[Math.floor(random() * colors.length)]
  const frame = new THREE.Matrix4()
  const item = new THREE.Object3D()
  const shade = new THREE.Color()

  function part(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    item.position.set(x, y, z)
    item.scale.set(w, h, d)
    item.rotation.set(rx, ry, rz)
    item.updateMatrix()
    const piece = shape.clone().applyMatrix4(item.matrix.premultiply(frame))
    shade.set(color).multiplyScalar(.92 + random() * .14)
    const colors = new THREE.BufferAttribute(new Float32Array(piece.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, shade.r, shade.g, shade.b)
    piece.setAttribute('color', colors)
    parts.push(piece)
  }
  const box = (...args) => part(cube, ...args)

  function wall(x1, z1, x2, z2, base, height, rows, depth = .22) {
    const length = Math.hypot(x2 - x1, z2 - z1)
    const yaw = Math.atan2(z1 - z2, x2 - x1)
    const row = height / rows
    box(0x75634e, (x1 + x2) / 2, base + height / 2, (z1 + z2) / 2,
      length, height - .04, depth * .88, 0, yaw)
    for (let j = 0; j < rows; j++) {
      for (let x = 0; x < length - .01;) {
        const remaining = length - x
        const size = remaining < .65 ? remaining : .27 + random() * .22
        const t = (x + size / 2) / length
        const cap = j === rows - 1
        box(pick(stone), x1 + t * (x2 - x1), base + row * (j + .5), z1 + t * (z2 - z1),
          size - .009, row - .009, depth + random() * .025 + (cap ? .05 : 0), 0, yaw, (random() - .5) * .056)
        x += size
      }
    }
  }

  function house(x, y, z, angle, width, depth, height, color, doorSide) {
    frame.makeRotationY(angle).setPosition(x, y, z)
    const half = width / 2, front = depth / 2
    box(color, 0, height / 2, 0, width, height, depth)
    box(0x908067, 0, .09, 0, width + .05, .18, depth + .05)
    for (let i = 0; i < height - .1; i += .18) {
      for (const side of [-1, 1]) {
        const size = .15 + random() * .16
        box(pick(stone), side * (half - size / 2 + .01), i + .09, front - .09,
          size, .17, .208)
      }
    }
    // Exposed joists, a course of slate and packed earth under the roof parapet.
    for (let i = -half + .09; i < half; i += .24) {
      box(oak, i, height - .055, .025, .078, .085, depth + .29)
    }
    box(beam, 0, height, 0, width + .21, .075, depth + .22)
    box(0xa98251, 0, height + .07, 0, width + .19, .092, depth + .2)
    box(0xc29d69, 0, height + .12, 0, width + .035, .028, depth + .04)
    for (const side of [-1, 1]) {
      box(pick(stone), 0, height + .16, side * (front + .06), width + .2, .108, .085)
      box(pick(stone), side * (half + .06), height + .16, 0, .085, .108, depth + .04)
    }
    const cx = -doorSide * (half - .28), cz = -front + .27
    box(0x987357, cx, height + .36, cz, .21, .48, .22)
    box(0xd9bc95, cx, height + .6, cz, .26, .07, .27)
    box(0x3e322b, cx, height + .64, cz, .142, .023, .15)
    chimneys.push(new THREE.Vector3(cx, height + .66, cz).applyMatrix4(frame))

    const roof = height + .136
    if (height < 1.65) {
      // A woven rug laid out to dry beside the ladder.
      box(0x963c28, -.27, roof + .01, .05, 1.164, .02, .759)
      for (const side of [-1, 1]) {
        box(0xe4b86e, -.27 + side * .487, roof + .023, .05, .037, .008, .669)
        box(0xe4b86e, -.27, roof + .023, .05 + side * .31, .931, .008, .04)
      }
      for (let i = -1; i < 2; i++) {
        box(0xecce8e, -.27 + i * .296, roof + .023, .05, .173, .01, .173, 0, .785)
        box(0x632d21, -.27 + i * .296, roof + .031, .05, .103, .01, .103, 0, .785)
      }
    } else if (doorSide === 1) {
      for (let i = 0; i < 7; i++) {
        part(round, oak, .246, roof + .061 + (i > 3 ? .103 : 0), i * .117 - (i > 3 ? .43 : .02),
          .121, .644, .121, 0, 0, Math.PI / 2)
      }
    } else {
      for (let i = 0; i < 2; i++) {
        part(round, 0x97653b, -.39 + .49 * i, roof + .04, .16 + .14 * i, .451, .08, .451)
        for (let j = 0; j < 5; j++) {
          part(facet, 0xd8872b, -.39 + .49 * i + .116 * Math.cos(j * 1.257), roof + .09,
            .16 + .14 * i + .116 * Math.sin(j * 1.257), .131, .103, .127)
        }
      }
    }

    const doorX = doorSide * width * .21
    const opens = inhabited && x < 0
    box(opens ? 0x251d19 : beam, doorX, .37, front + .015, .42, .75, .052)
    const start = parts.length
    for (let i = -2; i <= 2; i++) box(oak, doorX + i * .067, .34, front + .047, .062, .68, .035)
    for (const h of [.11, .59]) box(beam, doorX, h, front + .069, .33, .044, .017)
    if (opens) {
      door = new THREE.Mesh(mergeGeometries(parts.splice(start)),material)
      door.position.set(doorX-.164,0,front+.047).applyMatrix4(frame)
      door.geometry.translate(-door.position.x,-door.position.y,-door.position.z)
      door.castShadow = door.receiveShadow = true
      root.add(door)
    }
    box(oak, doorX, .767, front + .04, .52, .083, .109)
    box(0x302721, -doorX, .53, front + .008, .29, .306, .048)
    box(oak, -doorX, .53, front + .04, .033, .3, .046)
    for (const side of [-1, 1]) {
      box(teal, -doorX + side * .215, .53, front + .032, .122, .31, .035, 0, side * -.18)
      box(beam, side * half, .57, -.17, .038, .3, .185)
      box(oak, side * half, .737, -.17, .081, .045, .251)
    }
    if (height > 1.65) {
      // The upper gallery opens onto the roofs of the next terrace.
      box(beam, 0, .981, front + .17, width + .09, .09, .42)
      for (let i = -1; i <= 1; i++) {
        box(0x312922, i * width * .28, 1.38, front + .016, .238, .48, .036)
        box(oak, i * (half - .055), height / 2, front + .33, .064, height, .067)
      }
      for (let i = -half + .13; i < half; i += .133) {
        box(oak, i, 1.15, front + .344, .037, .28, .04)
      }
      box(beam, 0, 1.31, front + .34, width + .018, .06, .077)
      box(0x9f4f33, 0, 1.085, front + .399, .42, .46, .017)
      for (const h of [.91, 1.26]) box(0xd3b076, 0, h, front + .41, .42, .04, .014)
      box(oak, 0, height - .14, front + .22, width + .18, .067, .49, .15)
    } else {
      box(oak, doorX, .89, front + .22, .77, .063, .51, .18)
      for (const s of [-1, 1]) box(beam, doorX + s * .32, .4, front + .42, .051, .84, .051)
    }
    frame.identity()
  }

  // The entrance ramp meets the road at y = 0. Openings between houses lead uphill.
  box(0xbb9664, 0, -.048, -.436, 5.84, .17, 4.418)
  box(0xbb9664, -.277, -.048, 2.029, 5.286, .17, .512)
  box(0xcaa776, -2, -.018, 2.345, 1.78, .071, .194, .335)
  for (const [x, z] of [[-2.12, 1.918], [-1.87, 1.564], [-1.65, 1.271], [-1.198, 1.093], [-.775, 1.042]]) {
    part(round, 0xd0b48d, x, .034, z, .496, .029, .289, 0, random(), 0)
  }
  box(0xa58967, 0, .277, -1.375, 5.85, .635, 2.42)
  // Leave room between the upper house and the parapet to reach the stairs.
  const parapet = inhabited ? .14 : -.2
  wall(-2.87, parapet, -.72, parapet, 0, .6, 4)
  wall(.17, -.2, 2.84, -.2, 0, .6, 4)
  for (let i = 0; i < 6; i++) {
    const height = .127 + .093 * i
    box(pick(stone), -.275, height / 2, .89 - i * .195, .888, height, .2)
  }
  box(0x8e7c63, -.108, .68, -1.377, 2.06, .19, 2.07)
  const tower = createWatchtower(seed)
  tower.position.set(-.108, .775, -1.377)
  tower.rotation.y = .076
  root.add(tower)
  house(-2.02, .597, inhabited ? -1.66 : -1.33, .072, 1.54, 1.61, 1.83, 0xc4a67f, 1)
  house(1.995, .597, -1.493, -.073, 1.57, 1.61, 2.09, 0xd4b997, -1)
  box(0x96826b, 1.66, .109, .753, 2.32, .208, 1.784)
  house(1.65, .21, .733, -.064, 2.042, 1.442, 1.285, 0xe0c29a, -1)
  box(0xc5ac88, 1.16, .121, 1.722, .61, .184, .486)

  wall(-1, 2.344, 2.33, 2.344, -.084, .589, 4)
  wall(2.33, 2.344, 2.99, 1.71, -.084, .589, 4)
  wall(2.99, 1.71, 2.99, -2.37, -.113, .892, 5)
  wall(-2.977, 2.333, -2.977, -2.34, -.111, .848, 5)
  for (const x of [-2.982, -1.02]) {
    box(0xbca27d, x, .506, 2.337, .278, 1.098, .302)
    box(0x665d4f, x, 1.067, 2.337, .354, .102, .368)
    box(0xddcfab, x, 1.146, 2.337, .281, .071, .292)
    box(teal, x, .785, 2.501, .211, .47, .017)
    box(0xe4c688, x, .733, 2.514, .091, .091, .017, 0, 0, .785)
  }

  // Ladder against the lower house, laundry over the court, and pots by the well.
  for (const x of [1.971, 2.205]) box(oak, x, 1, 1.78, .042, 2.011, .048, -.291)
  for (let i = 0; i < 10; i++) box(beam, 2.088, .212 + .181 * i, 2.015 - .054 * i, .292, .041, .041)
  for (const x of [-2.77, -1.215]) box(beam, x, .58, .388, .044, 1.12, .044)
  box(beam, -1.996, 1.07, .388, 1.566, .021, .023)
  for (let i = 0; i < 4; i++) {
    box([teal, 0xf3e7cb, 0xb86537, 0xe5cc8d][i], -2.545 + i * .36, .885, .39,
      .286, .398, .019, -.1 + random() * .3)
  }
  part(round, 0x9f886b, -.44, .208, 1.698, .731, .349, .731)
  part(round, 0xc3ac89, -.44, .389, 1.698, .823, .108, .823)
  part(round, 0x2d3e3a, -.44, .45, 1.698, .578, .017, .578)
  const rise = inhabited ? .14 : 0
  for (const x of [-.769, -.111]) box(beam, x, .779 + rise/2, 1.698, .065, .739 + rise, .062)
  box(oak, -.44, 1.116 + rise, 1.698, .922, .088, .091)
  box(beam, inhabited ? -.632 : -.44, .757 + rise/2, 1.698, .025, .686 + rise, .025)
  for (const [x, z] of [[.078, 1.8], [-.925, 1.665], [2.529, 2.011], [.328, .549]]) {
    part(facet, 0xb56137, x, .177, z, .242, .318, .24)
    part(round, 0xca754a, x, .314, z, .164, .071, .164)
    part(round, 0x572f22, x, .352, z, .116, .012, .116)
  }
  for (const [x, y, z] of [[-2.618, .043, 1.528], [2.612, .027, 1.573]]) {
    part(round, beam, x, y + .476, z, .123, 1.003, .13)
    for (let i = 0; i < 8; i++) {
      part(facet, pick([0x708639, 0x647b3e, 0x809747, 0x536d35]),
        x + random() * .514 - .257, y + .907 + random() * .636, z + random() * .625 - .312,
        .594, .579, .623, random(), random())
    }
  }
  if (inhabited) box(0xa58967, -1.79, .277, -.06, 2.14, .635, .28)
  const village = new THREE.Mesh(mergeGeometries(parts), material)
  village.castShadow = village.receiveShadow = true
  root.add(village)
  return { root, chimneys, yard: door && waterTrip(root, door) }
}
