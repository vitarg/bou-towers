import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { craft,finish } from './argun/craft.js'
import { gust } from './argun/wind.js'
import { createWatchtower } from './towers.js'
import { residents } from './residents.js'
import { villageDamage } from './village-damage.js'
import { villagePlan } from './village-plan.js'

const cube = new THREE.BoxGeometry().toNonIndexed()
const linen = new THREE.BoxGeometry(1,1,1,1,5,1).toNonIndexed()
const lineZ=.388, lineY=1.07, sheetLength=.398
const dressed = new RoundedBoxGeometry(1,1,1,1,.078)
export const orchard = [
  {x:-2.61,y:.02,z:1.55,h:1.65,dye:0xf9bd29},
  {x:2.601,y:.073,z:1.563,h:1.61,dye:0xc2b637},
]
const round = new THREE.CylinderGeometry(.5, .5, 1, 8).toNonIndexed()
const facet = new THREE.DodecahedronGeometry(.5)
const stone = [0xac9677, 0xc3ac88, 0xd7bf99, 0xbca789, 0xd8c6a9]
const oak = 0x78492b, beam = 0x523321, teal = 0x23726a

// Keep the washing in the village draw. Only its strip of vertices moves.
// The carrier walks behind the line, so the loose hems lift into the yard.
function washing(root,position,start,sheets) {
  const rows=new Map(),vertices=linen.attributes.position
  for(let i=0;i<vertices.count;i++){
    const drop=.5-vertices.getY(i)
    if(!drop)continue
    if(!rows.has(drop))rows.set(drop,[])
    rows.get(drop).push(i*3)
  }
  const stride=vertices.array.length
  const p=position.setUsage(THREE.DynamicDrawUsage).array
  const rest=p.slice(start,start+sheets.length*stride)
  let last
  return time=>{
    if(last===time)return
    last=time
    const side=root.scale.x
    for(let j=0;j<sheets.length;j++){
      const {x,phase}=sheets[j]
      const wind=gust(time-.62,root.position.x+side*x,root.position.z+lineZ)
      for(const [drop,indices] of rows){
        const ripple=Math.sin(time*4.8+phase-drop*2.7)
        const angle=.065*ripple+wind*(.36+.24*drop+.1*ripple)
        const length=sheetLength*drop
        const dx=side*.095*length*wind,dy=length*(1-Math.cos(angle)),dz=length*Math.sin(angle)
        for(const offset of indices){
          const i=j*stride+offset
          p[start+i]=rest[i]+dx
          p[start+i+1]=rest[i+1]+dy
          p[start+i+2]=rest[i+2]+dz
        }
      }
    }
    position.clearUpdateRanges()
    position.addUpdateRange(start,rest.length)
    position.needsUpdate=true
  }
}

// Each pair opens away from the centre of its window. Use one draw for
// all the leaves, including their battens on the inside and outside.
function shutters(root, material, geometry, windows) {
  const mesh = new THREE.InstancedMesh(geometry,material,windows.length)
  mesh.name = 'shutters'
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  const leaf = new THREE.Object3D()
  let last
  return (time, alarm, sound) => {
    const shut = alarm ? Math.min(time-alarm.start, Math.max(alarm.start+2.6,alarm.end)-time+.94) : 0
    const t = THREE.MathUtils.clamp(shut,0,.94)
    if (t===last) return false
    let i=0
    for (const {hinge,angle,side,w,h,delay} of windows) {
      // One contact for the pair, as the last leaf reaches the sill.
      if (side===1 && last<delay+.48 && t>=delay+.48) sound?.('shutter',hinge)
      const progress=THREE.MathUtils.smoothstep(t,delay,delay+.48)
      const turn=.16+(Math.PI-.16)*progress
      leaf.position.copy(hinge)
      leaf.rotation.y=angle+(side===1 ? -turn : turn-Math.PI)
      leaf.scale.set(w,h,1)
      leaf.updateMatrix()
      mesh.setMatrixAt(i++,leaf.matrix)
    }
    last=t
    mesh.instanceMatrix.needsUpdate=true
    return true
  }
}

export function createVillage(seed = 0, inhabited = false, painted = false) {
  const root = new THREE.Group()
  const parts = [], chimneys = [], windows = [], roofs = []
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  if(painted) craft(material)
  const stonework=new Set([...stone,0x908067,0x75634e,0x8e7c63,0x96826b,0xc5ac88,0xbca27d,0x665d4f,0xddcfab,0xc3ac89,0x9f886b,0x987357,0xd9bc95,0xd0b48d,0xcaa776,0xa58967,0xbb9664,0xc29d69])
  const plaster=new Set([0xc4a67f,0xd4b997,0xe0c29a])
  const wool=new Set([0x134751,0x912e1b,0x963c28,0xd78136,0xf2c67b,0xecce8e,0xe4b86e,teal,0xf3e7cb,0xb86537,0xe5cc8d])
  let door, lowerDoor
  let state = 7427 + seed
  const random = () => (state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296
  const pick = colors => colors[Math.floor(random() * colors.length)]
  const frame = new THREE.Matrix4()
  const item = new THREE.Object3D()
  const shade = new THREE.Color()

  function part(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    if(painted && shape===cube && stonework.has(color) && Math.min(w,h,d)>.101 && Math.max(w,h,d)<.791)shape=dressed
    item.position.set(x, y, z)
    item.scale.set(w, h, d)
    item.rotation.set(rx, ry, rz)
    item.updateMatrix()
    const piece = shape.clone().applyMatrix4(item.matrix.premultiply(frame))
    shade.set(color).multiplyScalar(.92 + random() * .14)
    const colors = new THREE.BufferAttribute(new Float32Array(piece.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, shade.r, shade.g, shade.b)
    piece.setAttribute('color', colors)
    if(painted) {
      let treatment=finish.plain
      if(stonework.has(color)) treatment=finish.stone
      if(plaster.has(color)) treatment=finish.wall
      if(wool.has(color)) treatment=finish.cloth
      if(color===oak||color===beam||color===0xb07c4a)treatment=finish.wood+(h>w&&h>d?.2:0)
      if(color===0xb56137||color===0xca754a)treatment=finish.clay
      piece.setAttribute('finishType',new THREE.BufferAttribute(new Float32Array(colors.count).fill(treatment),1))
    }
    parts.push(piece)
  }
  const box = (...args) => part(cube, ...args)

  function movable(start,name,pivot) {
    const mesh = new THREE.Mesh(mergeGeometries(parts.splice(start)),material)
    mesh.name=name
    mesh.position.copy(pivot).applyMatrix4(frame)
    mesh.geometry.translate(-mesh.position.x,-mesh.position.y,-mesh.position.z)
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
    return mesh
  }

  // Window panes, lamp glass and their reflected pools share one additive pass.
  // Bake the falloff into small rings so lighting costs no extra shadow maps.
  const lights = []
  function pane(x, y, z, w, h, d, color = 0xffc460) {
    box(color, x, y, z, w, h, d)
    lights.push(parts.pop().deleteAttribute('finishType'))
  }
  function glow(x, y, z, w, h, horizontal = false, strength = 1) {
    const disc = new THREE.RingGeometry(0, 1, 10, 5).toNonIndexed()
    const pos = disc.attributes.position
    const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      const r2 = pos.getX(i)**2 + pos.getY(i)**2
      const gain = strength * (1-r2)**3 / (1 + r2*6)
      colors.setXYZ(i, gain, .36*gain, .065*gain)
    }
    disc.setAttribute('color', colors)
    disc.scale(w, h, 1)
    if (horizontal) disc.rotateX(-Math.PI/2)
    lights.push(disc.translate(x, y, z).applyMatrix4(frame))
  }
  function lantern(x, y, z) {
    for (const sign of [-1, 1]) box(beam, x, y+sign*.116, z, .191, .042, .191)
    box(0xc39656, x, y, z, .137, .2, .137)
    pane(x, y, z, .142, .197, .142, 0xffdc89)
    for (const s of [-1, 1]) for (const t of [-1, 1])
      box(beam, x+s*.073, y, z+t*.073, .016, .21, .016)
    glow(x, y, z+.092, .57, .56, false, .6)
  }

  // A knotted wool runner draped over the rail, with a centre medallion
  // and a different border on each terrace.
  function runner(x, top, z, width, length, indigo) {
    const base = indigo ? 0x134751 : 0x912e1b
    const accent = indigo ? 0xd78136 : 0x243b3d
    const flax = 0xf2c67b
    const mid = top-length/2
    box(base,x,mid,z,width,length,.023)
    for (const s of [-1,1]) {
      box(flax,x+s*(width/2-.039),mid,z+.014,.021,length,.009)
      for (let i=0;i<2;i++)
        box(i ? accent : flax,x,mid+s*(length/2-.044-i*.034),z+.015,width,.023,.009)
      box(flax,x+s*width*.313,mid,z+.014,.065,.065,.009,0,0,.785)
    }
    for (const [i,c] of [flax,accent,flax,base].entries()) {
      const a = width*(.36-.086*i)
      box(c,x,mid,z+.017+.006*i,a,a,.008,0,0,.785)
    }
    for (let i=0;i<=12;i++)
      box(flax,x+width*(i-6)/13,top-length-.018,z,.017,.05+random()*.018,.016)
  }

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
    const low=height<1.65
    function windowLeaves(cx,cy,w,h,delay) {
      for (const side of [-1,1]) {
        const hinge = new THREE.Vector3(cx+side*w,cy,front+.088).applyMatrix4(frame)
        windows.push({hinge,angle,side,w,h,delay:delay+(side===1?.07:0)})
      }
    }
    // Leave room inside the parapet for the broken end of the roof.
    box(0x39271f, 0, (height-.52)/2, 0, width-.15, height-.52, depth-.15)
    for (const side of [-1,1]) {
      box(color, 0, height/2, side*(front-.05), width, height, .1)
      box(color, side*(half-.05), height/2, 0, .1, height, depth-.2)
    }
    box(0x908067, 0, .09, 0, width + .05, .18, depth + .05)
    if(painted) {
      // Let the raking sun pick out a few raised stones along the flat walls.
      for (const side of [-1, 1]) {
        for (let row = 1; row < height/.19-1; row++) {
          const y = .19*(row+.5)
          const z = (random()-.5)*(depth-.58)
          if (Math.abs(z+.17)>.32 || y>.87)
            box(pick(stone),side*half,y,z,.022+random()*.017,.17,.23+random()*.27)
        }
      }
    }
    for (let i = 0; i < height - .1; i += .18) {
      for (const side of [-1, 1]) {
        const size = .15 + random() * .16
        box(pick(stone), side * (half - size / 2 + .01), i + .09, front - .09,
          size, .17, .208)
      }
    }
    // The chimney stands on the sound half. Split the joists and packed
    // earth at the same seam so the carpet and firewood fall with the roof.
    const cut = doorSide===1 ? -.15 : .36
    function slab(side) {
      for (let i = -half + .09; i < half; i += .24) {
        if ((i-cut)*side>0) box(oak, i, height - .055, .025, .078, .085, depth + .29)
      }
      const span = half-side*cut
      const center = cut+side*span/2
      box(beam,center+side*.0525,height,0,span+.105,.075,depth+.22)
      box(0xa98251,center+side*.0475,height+.07,0,span+.095,.092,depth+.2)
      box(0xc29d69,center+side*.009,height+.12,0,span+.018,.028,depth+.04)
      for (const sign of [-1,1])
        box(pick(stone),center+side*.05,height+.16,sign*(front+.06),span+.1,.108,.085)
      box(pick(stone),side*(half+.06),height+.16,0,.085,.108,depth+.04)
    }
    slab(-doorSide)
    const cx = -doorSide * (half - .28), cz = -front + .27
    box(0x987357, cx, height + .36, cz, .21, .48, .22)
    box(0xd9bc95, cx, height + .6, cz, .26, .07, .27)
    box(0x3e322b, cx, height + .64, cz, .142, .023, .15)
    if(painted) {
      for (let k=0;k<4;k++) {
        const px=cx+(k%2?-.032:.042)
        box(stone[k],px,height+.195+.103*k,cz+.109,.131,.079,.023)
      }
      for (const sign of [-1,1]) {
        box(beam,sign*(half-.04),height-.168,front+.18,.09,.171,.133)
        box(oak,sign*(half-.04),height-.215,front+.26,.068,.239,.064,-.72)
      }
    }
    chimneys.push(new THREE.Vector3(cx, height + .66, cz).applyMatrix4(frame))

    if (low && painted) {
      const edge=front+.135
      box(0x912e1b, .8, height+.23, front, .477, .034, .28)
      runner(.8,height+.245,edge,.477,.77,false)
    }
    const panel = parts.length
    slab(doorSide)
    const roof = height + .136
    if (low) {
      // A woven rug laid out to dry beside the ladder.
      box(0x963c28, -.27, roof + .01, .05, 1.164, .02, .759)
      for (const side of [-1, 1]) {
        box(0xe4b86e, -.27 + side * .487, roof + .023, .05, .037, .008, .669)
        box(0xe4b86e, -.27, roof + .023, .05 + side * .31, .931, .008, .04)
      }
      for (let i = -1; i < 2; i++) {
        box(0xecce8e, -.27 + i * .296, roof + .023, .05, .173, .01, .173, 0, .785)
        box(0x632d21, -.27 + i * .296, roof + .031, .05, .103, .01, .103, 0, .785)
        if(painted) box(0xffbf60, -.27 + i * .296, roof + .039, .05, .051, .009, .051, 0, .785)
      }
      if(painted) {
        for (const side of [-1,1]) {
          box(0x432d24,-.27,roof+.023,.05+side*.26,.91,.008,.031)
          for(let i=0;i<16;i++)
            box(0xd8b06a,-.27+side*.598,roof+.009,-.296+i*.046,.054,.009,.019)
        }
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

    const leaf = movable(panel,'roof',new THREE.Vector3(doorSide*half,height,0))
    leaf.geometry.rotateY(-angle)
    leaf.rotation.set(0,angle,0,'YXZ')
    // Expose the broken joist ends only as the gap opens.
    const debris = parts.length
    for (let i=0;i<8;i++) {
      const dz=(i-3.5)*depth/8
      const dx=doorSide*(.04+random()*.095)
      box(i%2?0x362319:0x5b412f,cut+dx,height+.035,dz,.24+random()*.19,.093,.092,
        random()*.37,random()*.57-.28,-doorSide*(.36+random()*.57))
      part(facet,i%3?0x635043:0x957151,cut-dx*.29,roof,dz,.16+random()*.13,
        .07+random()*.11,.18+random()*.13,random(),random())
    }
    box(0x473225,cut+doorSide*.04,roof+.017,front+.059,.5,.096,.12,.17,.08,-doorSide*.59)
    const splinters=movable(debris,'broken-joists',new THREE.Vector3(cut,height,0))
    const vent = new THREE.Vector3(cut+doorSide*.1,height+.06,0).applyMatrix4(frame)
    roofs.push({leaf,splinters,vent,side:doorSide,threshold:low?.25:x<0?.55:.8})

    const doorX = doorSide * width * .21
    const opens = low || (inhabited && x < 0)
    box(opens ? 0x251d19 : beam, doorX, .37, front + .015, .42, .75, .052)
    const start = parts.length
    for (let i = -2; i <= 2; i++) box(oak, doorX + i * .067, .34, front + .047, .062, .68, .035)
    for (const h of [.11, .59]) box(beam, doorX, h, front + .069, .33, .044, .017)
    if (opens) {
      const mesh=movable(start,low?'lower-door':'upper-door',new THREE.Vector3(doorX-.164,0,front+.047))
      if (low) lowerDoor=mesh
      else door=mesh
    }
    box(oak, doorX, .767, front + .04, .52, .083, .109)
    if(painted) {
      for(const sign of [-1,1]){
        box(beam,doorX+sign*.22,.363,front+.062,.058,.736,.094)
        box(oak,doorX+sign*.22,.375,front+.113,.023,.725,.018)
        box(0x96826b,doorX+sign*.246,.085,front+.072,.103,.171,.141)
      }
    }
    box(0x302721, -doorX, .53, front + .008, .29, .306, .048)
    if(painted) {
      pane(-doorX,.53,front+.035,.253,.265,.005)
      glow(-doorX,.53,front+.08,.73,.68,false,.47)
    }
    box(oak, -doorX, .53, front + .04, .033, .3, .046)
    if(painted) box(oak, -doorX, .603, front+.045,.279,.023,.037)
    windowLeaves(-doorX,.53,.15,.32,low?0:x<0?.14:.26)
    for (const side of [-1, 1]) {
      box(beam, side * half, .57, -.17, .038, .3, .185)
      box(oak, side * half, .737, -.17, .081, .045, .251)
      if(painted) pane(side*(half+.021),.57,-.17,.007,.264,.14,0xff882f)
    }
    if (height > 1.65) {
      // The upper gallery opens onto the roofs of the next terrace.
      box(beam, 0, .981, front + .17, width + .09, .09, .42)
      for (let i = -1; i <= 1; i++) {
        box(0x312922, i * width * .28, 1.38, front + .016, .238, .48, .036)
        if (i) windowLeaves(i*width*.28,1.38,.121,.484,x<0?.28:.38)
        if(painted) {
          pane(i*width*.28,1.38,front+.038,.205,.44,.006,i===0 ? 0xffb343 : 0xff8725)
          box(beam,i*width*.28,1.46,front+.049,.228,.029,.029)
          glow(i*width*.28,1.39,front+.074,.51,.61,false,.41)
        }
        box(oak, i * (half - .055), height / 2, front + .33, .064, height, .067)
        if(painted) {
          box(beam, i * (half - .055), .866, front + .223, .058, .295, .061, .7)
          box(beam, i * (half - .055), height-.189, front + .337, .144, .065, .089)
        }
      }
      for (let i = -half + .13; i < half; i += .133) {
        box(oak, i, 1.15, front + .344, .037, .28, .04)
      }
      box(beam, 0, 1.31, front + .34, width + .018, .06, .077)
      if(painted) {
        runner(0,1.345,front+.399,.51,.52,doorSide===1)
        box(doorSide===1 ? 0x134751 : 0x912e1b,0,1.345,front+.347,.51,.016,.121)
      } else {
        box(0x9f4f33, 0, 1.085, front + .399, .42, .46, .017)
        for (const h of [.91, 1.26]) box(0xd3b076, 0, h, front + .41, .42, .04, .014)
      }
      box(oak, 0, height - .14, front + .22, width + .18, .067, .49, .15)
    } else {
      box(oak, doorX, .89, front + .22, .77, .063, .51, .18)
      for (const s of [-1, 1]) box(beam, doorX + s * .32, .4, front + .42, .051, .84, .051)
      if(painted) {
        lantern(doorX+.224,.69,front+.295)
        glow(doorX,.01,front+.287,.54,.43,true,.55)
      }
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
  const plan = villagePlan(inhabited)
  for (const ends of plan.parapets) wall(...ends, 0, .6, 4)
  for (let i = 0; i < 6; i++) {
    const height = .127 + .093 * i
    box(pick(stone), -.275, height / 2, .89 - i * .195, .888, height, .2)
  }
  const [tx,tz,tw,td] = plan.tower
  box(0x8e7c63, tx, .68, tz, tw, .19, td)
  const tower = createWatchtower(seed,painted)
  tower.position.set(tx, .775, tz)
  tower.rotation.y = .076
  root.add(tower)
  // The tower uses narrow openings on four sides. Keep some upper rooms dark.
  const flag = tower.children[1]
  if(painted) {
    flag.scale.set(1.47, 1.16, 1.25)
    for (let side=0;side<4;side++) {
      frame.makeRotationY(tower.rotation.y + side*Math.PI/2).setPosition(tower.position)
      pane(0,3.84,.75,.291,.187,.007)
      glow(0,3.84,.793,.57,.42,false,.62)
      for (const y of [.69,1.7,2.82]) {
        const z=.9-.39*y/4.06
        for (const s of [-1,1]) {
          if ((y===1.7 && s===1) || (y===2.82 && s===-1)) continue
          pane(.43*s,y,z+.059,.085,.261,.008,0xff9637)
          glow(.43*s,y,z+.078,.32,.42,false,.32)
        }
      }
    }
    frame.identity()
    lantern(.345,.746,-.162)
    glow(.328,.608,-.162,.55,.42,true,.6)
    for (let i=0;i<6;i++) {
      const height=.127+.093*i
      glow(.238,height+.006,.89-i*.195,1,.135,true,.24*(i+1)/6)
    }
  }
  house(...plan.houses[0], 1.83, 0xc4a67f, 1)
  house(...plan.houses[1], 2.09, 0xd4b997, -1)
  box(0x96826b, 1.66, .109, .753, 2.32, .208, 1.784)
  house(...plan.houses[2], 1.285, 0xe0c29a, -1)
  box(0xc5ac88, 1.16, .121, 1.722, .61, .184, .486)

  // The top two courses by the gate can break loose independently.
  const [frontWall,...fixedWalls]=plan.walls
  const [x1,z1,x2,z2,base,height,rows]=frontWall
  wall(x1,z1,x2,z2,base,height/2,rows/2)
  for (const segment of fixedWalls) wall(...segment)
  if(painted) {
    // Basal course and stone threshold joining the entrance to the dusty track.
    wall(-.969,2.369,2.286,2.369,-.166,.218,1,.232)
    for(let i=0;i<5;i++){
      box(stone[i],-2.758+i*.373,.022,2.359,.368,.087,.215,.104)
    }
  }
  for (const x of plan.posts) {
    box(0xbca27d, x, .506, 2.337, .278, 1.098, .302)
    box(0x665d4f, x, 1.067, 2.337, .354, .102, .368)
    box(0xddcfab, x, 1.146, 2.337, .281, .071, .292)
    box(teal, x, .785, 2.501, .211, .47, .017)
    box(0xe4c688, x, .733, 2.514, .091, .091, .017, 0, 0, .785)
    if(painted) {
      lantern(x,1.317,2.337)
      glow(x,1.185,2.337,.29,.29,true,.78)
      glow(x,.975,2.53,.39,.61,false,.26)
      glow(x,.058,2.245,1.46,1.22,true,.48)
    }
  }

  // Ladder against the lower house, laundry over the court, and pots by the well.
  const ladder = painted ? 1.962 : 2.088
  for (const x of [ladder-.117, ladder+.117]) box(oak, x, 1, 1.78, .042, 2.011, .048, -.291)
  for (let i = 0; i < 10; i++) box(beam, ladder, .212 + .181 * i, 2.015 - .054 * i, .292, .041, .041)
  for (const x of [-2.77, -1.215]) box(beam, x, .58, lineZ, .044, 1.12, .044)
  box(beam, -1.996, lineY, lineZ, 1.566, .021, .023)
  const sheets=[],start=painted?parts.reduce((sum,p)=>sum+p.attributes.position.array.length,0):0
  for (let i = 0; i < 4; i++) {
    const color=[teal, 0xf3e7cb, 0xb86537, 0xe5cc8d][i],x=-2.545+i*.36
    const tilt=-.1+random()*.3
    if(painted){
      sheets.push({x,phase:x*5+tilt*4})
      part(linen,color,x,lineY-sheetLength/2,lineZ,.286,sheetLength,.019)
    }else box(color,x,.885,.39,.286,sheetLength,.019,tilt)
  }
  part(round, 0x9f886b, -.44, .208, 1.698, .731, .349, .731)
  const {well} = plan
  part(round, 0xc3ac89, well.x, .389, well.z, well.diameter, .108, well.diameter)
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
  if(painted) {
    // The orchard shares the grove's leaf texture, geometry and wind field.
    // Split firewood stacked behind the front wall.
    for (let row=0;row<3;row++) {
      for(let i=0;i<5-row;i++) {
        const x=-2.68+(i+row*.5)*.136
        const y=.114+row*.125
        part(round,beam,x,y,1.983,.139,.422,.138,Math.PI/2)
        part(round,0xb07c4a,x,y,2.2,.119,.018,.119,Math.PI/2)
      }
    }
  } else {
    for (const [x, y, z] of [[-2.618, .043, 1.528], [2.612, .027, 1.573]]) {
      part(round, beam, x, y + .476, z, .123, 1.003, .13)
      for (let i = 0; i < 8; i++) {
        part(facet, pick([0x708639, 0x647b3e, 0x809747, 0x536d35]),
          x + random() * .514 - .257, y + .907 + random() * .636, z + random() * .625 - .312,
          .594, .579, .623, random(), random())
      }
    }
  }
  if (inhabited) box(0xa58967, -1.79, .277, -.06, 2.14, .635, .28)
  const village = new THREE.Mesh(mergeGeometries(parts), material)
  village.name='aul'
  village.castShadow = village.receiveShadow = true
  root.add(village)
  parts.length=0
  for (let i=0;i<3;i++) box(teal,(i+.5)/3,0,0,.316,1,.028)
  for (const sign of [-1,1]) for (const y of [-.32,.32])
    box(beam,.5,y,.017*sign,.95,.08,.008)
  const swing=shutters(root,material,mergeGeometries(parts),windows)
  part(painted?dressed:cube,stone[1],0,0,0,1,1,1)
  const damage=villageDamage(root,material,parts.pop(),plan,roofs)
  const people=residents(root,door,lowerDoor)
  let previous
  function yard(time,battle,listen) {
    const alarm=battle?.alerts.findLast(a=>a.start<=time)
    // Posing the scene at a replay time must not retrigger a door or pitcher.
    const sound=listen && time>previous && time-previous<.5 ? (name,local,stop=false)=>{
      const {x,y,z}=root.localToWorld(local.clone())
      listen({type:'yard',name,x,y,z,t:time,stop})
    } : undefined
    previous=time
    const moved=people(time,alarm,sound)
    const changed=swing(time,alarm,sound)
    return damage(time,battle) || moved || changed
  }
  yard(0)
  if(!painted) return { root, chimneys, yard }
  const flutter=washing(root,village.geometry.attributes.position,start,sheets)
  const night = new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    toneMapped:false,fog:false,
  }))
  night.visible=false
  root.add(night)
  function setDusk(amount,time=0) {
    night.visible = amount>.001
    night.material.opacity = amount
    flag.rotation.y = .26*Math.sin(time*2.7+seed)+.1*Math.sin(time*4.25+seed)
    flutter(time)
  }
  return { root, chimneys, yard, setDusk }
}
