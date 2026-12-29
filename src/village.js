import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from './models.js'
import { buildingFinish,craft,finish } from './argun/craft.js'
import { gust } from './argun/wind.js'
import { createWatchtower } from './towers.js'
import { household, residents } from './residents.js'
import { rainPreparation } from './rain-prep.js'
import { villageDamage } from './village-damage.js'
import { villagePlan } from './village-plan.js'

const lineZ=.388, lineY=1.07, sheetLength=.398
const courtyardTrees = [
  {x:-2.61,y:.02,z:1.55,h:1.65,dye:0xf9bd29},
  {x:2.749,y:.034,z:1.684,h:1.61,dye:0xc2b637},
]
// Stand outside the wall to leave the drying yard clear in the close camera.
export const orchard = [{...courtyardTrees[0],x:-3.43,z:1.415,h:2.31},courtyardTrees[1]]

// Keep the washing in the village draw. Only its strip of vertices moves.
// The carrier walks behind the line, so the loose hems lift into the yard.
function washing(root,position,start,sheets,collect) {
  const rows=new Map(),vertices=model('aul-linen').attributes.position
  for(let i=0;i<vertices.count;i++){
    const drop=-vertices.getY(i)/sheetLength
    if(!rows.has(drop))rows.set(drop,[])
    rows.get(drop).push(i*3)
  }
  const stride=vertices.array.length
  const p=position.setUsage(THREE.DynamicDrawUsage).array
  const rest=p.slice(start,start+sheets.length*stride)
  let last,progress=0,retreat=0,stack=collect(0,0)
  return (time,prep,alarm)=>{
    if(progress!==prep || retreat!==alarm){
      stack=collect(prep,alarm)
      progress=prep
      retreat=alarm
    }else if(last===time || prep===1)return
    last=time
    const side=root.scale.x
    for(let j=0;j<sheets.length;j++){
      const {x,phase,fold}=sheets[j]
      const wind=gust(time-.62,root.position.x+side*x,root.position.z+lineZ)
      const layer=stack.y+.021*(sheets.length-1-j)
      for(const [drop,indices] of rows){
        const ripple=Math.sin(time*4.8+phase-drop*2.7)
        const angle=.065*ripple+wind*(.36+.24*drop+.1*ripple)
        const length=sheetLength*drop
        const dx=side*.095*length*wind,dy=length*(1-Math.cos(angle)),dz=length*Math.sin(angle)
        const lift=.054*Math.sin(Math.PI*fold)*(1-drop)
        for(const offset of indices){
          const i=j*stride+offset
          p[start+i]=THREE.MathUtils.lerp(rest[i]+dx,stack.x+.68*(rest[i]-x),fold)
          p[start+i+1]=THREE.MathUtils.lerp(rest[i+1]+dy,layer-.49*(rest[i+2]-lineZ),fold)+lift
          p[start+i+2]=THREE.MathUtils.lerp(rest[i+2]+dz,stack.z+.091*(.5-drop),fold)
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
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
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

  let door,lowerDoor
  const frame = new THREE.Matrix4()
  const item = new THREE.Object3D()
  const shade = new THREE.Color()

  // Place Blender modules in house-local space, then batch the courtyard
  // once. The shared catalogue stays in bind space for other maps.
  function part(key, treatment, at=[0,0,0], size=[1,1,1], yaw=0, tilt=0, dye) {
    item.position.fromArray(at)
    item.scale.fromArray(size)
    item.rotation.set(tilt,yaw,0,'YXZ')
    item.updateMatrix()
    const source=typeof key==='string' ? model('aul-'+key) : key
    const piece=source.clone().applyMatrix4(item.matrix.premultiply(frame))
    const {color}=piece.attributes
    if (dye!==undefined) {
      shade.set(dye)
      for (let i=0;i<color.count;i++)
        color.setXYZ(i,color.getX(i)*shade.r,color.getY(i)*shade.g,color.getZ(i)*shade.b)
    }
    if (painted) piece.setAttribute('finishType',buildingFinish(source,treatment))
    parts.push(piece)
  }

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
  function pane(x,y,z,w,h,color=0xffc460,yaw=0) {
    part('pane',finish.plain,[x,y,z],[w,h,1],yaw,0,color)
    lights.push(parts.pop().deleteAttribute('finishType'))
  }
  function glow(x, y, z, w, h, horizontal = false, strength = 1) {
    const disc = new THREE.RingGeometry(0, 1, 10, 5).toNonIndexed().deleteAttribute('uv')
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
  function lantern(x,y,z) {
    part('lantern',finish.plain,[x,y,z])
    if (painted) {
      lights.push(model('aul-glass').clone().translate(x,y,z).applyMatrix4(frame))
      glow(x,y,z+.092,.57,.56,false,.6)
    }
  }

  function wall(x1,z1,x2,z2,base,height) {
    const length=Math.hypot(x2-x1,z2-z1)
    const count=Math.ceil(length/1.26), yaw=Math.atan2(z1-z2,x2-x1)
    for (let i=0;i<count;i++) {
      const t=(i+.5)/count
      part('wall',finish.stone,[x1+t*(x2-x1),base,z1+t*(z2-z1)],
        [length/count,height/.6,1],yaw+(i%2)*Math.PI)
    }
  }

  function dryingYard() {
    // The upper porch faces the other way so its posts stand behind the washer.
    part('porch',finish.wood,[-2.615,.595,.31],[.61,1,1],Math.PI)
    part('eaves',finish.wood,[-2.615,1.451,.116],[.316,.8,.93])
    part('porch',finish.wood,[-2.49,.037,.77],[.93,1,1])
    part('eaves',finish.wood,[-2.49,.896,.965],[.446,.8,.93])
    part(model('bridge-board-0'),finish.wood,[-2.083,.595,.149],[.69,.067,.9])
    for (const x of [-2.505,-1.665]) for (const j of [-1,1])
      part(model('bridge-board-1'),finish.wood,[x,.037,1+j*.046],[.284,.222,.33])

    return ['sack-teal','sack-red'].map(key=>{
      const start=parts.length
      part(key,finish.cloth)
      return movable(start,'grain-sack',new THREE.Vector3())
    })
  }

  function house([x,y,z,angle,width,depth],height,doorSide,dye) {
    frame.makeRotationY(angle).setPosition(x,y,z)
    const half=width/2, front=depth/2
    const low=height<1.65, doorX=doorSide*width*.21
    function window(cx,cy,w,h,delay) {
      part('window',finish.wood,[cx,cy,front],[w/.15,h/.32,1])
      if (painted) {
        pane(cx,cy,front+.031,w*1.72,h*.86,cx===0?0xff9637:0xffc460)
        glow(cx,cy,front+.082,.61,.66,false,.45)
      }
      if (delay===undefined) return
      for (const side of [-1,1]) {
        const hinge = new THREE.Vector3(cx+side*w,cy,front+.088).applyMatrix4(frame)
        windows.push({hinge,angle,side,w,h,delay:delay+(side===1?.07:0)})
      }
    }

    part('masonry',finish.stone,[0,0,0],[width/1.6,height/1.872,depth/1.6],0,0,dye)
    part('portal',finish.wood,[doorX,0,front])
    const pivot=new THREE.Vector3(doorX-.164,0,front+.047)
    const start=parts.length
    part('door',finish.wood+.2,pivot.toArray())
    if (low) lowerDoor=movable(start,'lower-door',pivot)
    else if (inhabited && x<0) door=movable(start,'upper-door',pivot)
    window(-doorX,.53,.15,.32,low?0:x<0?.14:.26)
    for (const s of [-1,1]) {
      part('window',finish.wood,[s*half,.57,-.17],[.62,1,1],s*Math.PI/2)
      if (painted) pane(s*(half+.033),.57,-.17,.14,.264,0xff882f,s*Math.PI/2)
      part('window',finish.wood,[s*width*.24,low?.69:1.31,-front],[.55,.93,1],Math.PI)
    }

    if (low) {
      part('porch',finish.wood,[doorX,0,front])
      part('eaves',finish.wood,[doorX,.85,front+.229],[.463,1,1])
      lantern(doorX+.224,.653,front+.295)
      if (painted) glow(doorX,.01,front+.287,.54,.43,true,.55)
    } else {
      const rise=(height-.153)/1.677
      for (const i of [-1,0,1]) window(i*width*.28,1.38*rise,.121,.46,i===0?undefined:x<0?.28:.38)
      part('gallery',finish.wood,[0,0,front],[width/1.55,rise,1])
      part('eaves',finish.wood,[0,height-.153,front+.243],[width/1.55,1,1])
      part(doorSide===1?'indigo':'madder',finish.cloth,[0,1.342*rise-.28,front+.426])
    }

    // Only the sound half carries the chimney. Everything on the other
    // side is merged around the outer bearing so the cargo tips with it.
    const cut=doorSide===1?-.15:.36
    function deck(side) {
      part('deck',finish.stone,[cut,height,0],[half-side*cut,1,depth/1.6],side===1?0:Math.PI)
    }
    deck(-doorSide)
    const cx=-doorSide*(half-.28),cz=-front+.27
    part('flue',finish.stone,[cx,height,cz])
    chimneys.push(new THREE.Vector3(cx,height+.66,cz).applyMatrix4(frame))
    if (low) {
      part('madder',finish.cloth,[.8,height-.124,front+.171],[.84,1.24,1])
      part('rug-rail',finish.cloth,[.8,height+.221,front+.171])
    }

    const panel=parts.length,top=height+.14
    deck(doorSide)
    if (low) {
      part('madder',finish.cloth,[-.27,top+.011,.05],[2.12,1.34,1],0,-Math.PI/2)
    } else if (doorSide===1) {
      part('woodpile',finish.wood,[.27,top,.129])
    } else {
      part('basket',finish.plain,[-.41,top,.084])
      part('basket',finish.plain,[.069,top,.32],undefined,.57)
    }
    const leaf=movable(panel,'roof',new THREE.Vector3(doorSide*half,height,0))
    leaf.geometry.rotateY(-angle)
    leaf.rotation.set(0,angle,0,'YXZ')
    const debris=parts.length
    part('break',finish.wood,[cut,height,0],[1,1,depth/1.6],doorSide===1?0:Math.PI)
    const splinters=movable(debris,'broken-joists',new THREE.Vector3(cut,height,0))
    const vent=new THREE.Vector3(cut+doorSide*.1,height+.06,0).applyMatrix4(frame)
    roofs.push({leaf,splinters,vent,side:doorSide,threshold:low?.25:x<0?.55:.8})
    frame.identity()
  }

  const plan=villagePlan(inhabited)
  part('court',finish.stone)
  if (inhabited) part('landing',finish.stone)
  for (const ends of plan.parapets) wall(...ends,0,.6)
  const [tx,tz]=plan.tower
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
      pane(0,3.84,.754,.291,.187)
      glow(0,3.84,.793,.57,.42,false,.62)
      for (const y of [.69,1.7,2.82]) {
        const z=.9-.39*y/4.06
        for (const s of [-1,1]) {
          if ((y===1.7 && s===1) || (y===2.82 && s===-1)) continue
          pane(.43*s,y,z+.063,.085,.261,0xff9637)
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
  house(plan.houses[0],1.83,1,0xffefda)
  house(plan.houses[1],2.09,-1,0xf6f2ee)
  house(plan.houses[2],1.285,-1,0xfff9eb)

  // The upper two courses by the gate are individual breakable blocks.
  const [frontWall,...fixedWalls]=plan.walls
  const [x1,z1,x2,z2,base,height]=frontWall
  wall(x1,z1,x2,z2,base,height/2)
  for (const segment of fixedWalls) wall(...segment)
  for (const x of plan.posts) {
    part('pillar',finish.stone,[x,0,2.337])
    lantern(x,1.284,2.337)
    if (painted) {
      glow(x,1.139,2.337,.29,.29,true,.78)
      glow(x,.975,2.53,.39,.61,false,.26)
      glow(x,.058,2.245,1.46,1.22,true,.48)
    }
  }

  part('ladder',finish.wood,[painted?1.962:2.088,0,1.78])
  const well=[plan.well.x,0,plan.well.z]
  part('well',finish.stone,well)
  part('windlass',finish.wood,well)
  for (const [x,z,yaw,w,h] of [[.078,1.8,-1.25,1,1],[-.925,1.665,2.77,.86,1.14],
    [2.529,2.011,.62,1.08,.81],[.328,.549,2.39,.94,.95]])
    part('ewer',finish.clay,[x,.037,z],[w,h,w],yaw)
  part('woodpile',finish.wood,[-2.402,.037,1.951],undefined,Math.PI/2)
  if (!painted) {
    // In the painted valley grove() plants these with the wind-bent trees.
    for (const {x,y,z,h} of courtyardTrees)
      part(model('woods-orchard'),finish.plain,[x,y,z],[h,h,h],x+seed)
  }
  const sacks=painted && dryingYard()
  part('clothesline',finish.wood,[-2,.003,lineZ])
  const sheets=[],start=parts.reduce((sum,p)=>sum+p.attributes.position.array.length,0)
  for (const [i,dye] of [0x23726a,0xfff3d9,0xc45c35,0xf2cc81].entries()) {
    const x=-2.545+i*.36
    sheets.push({x,phase:x*5+.42*Math.sin(seed+i)})
    part('linen',finish.cloth,[x,lineY,lineZ],undefined,0,0,dye)
  }
  const village = new THREE.Mesh(mergeGeometries(parts), material)
  village.name='aul'
  village.castShadow = village.receiveShadow = true
  root.add(village)
  parts.length=0
  part('shutter',finish.wood)
  const swing=shutters(root,material,parts.pop(),windows)
  part('block',finish.stone)
  const damage=villageDamage(root,material,parts.pop(),plan,roofs)
  const resident=household(root)
  const people=residents(root,door,lowerDoor,resident)
  let previous,retreat
  function yard(time,battle,listen) {
    const alarm=battle?.alerts.findLast(a=>a.start<=time)
    retreat=alarm ? THREE.MathUtils.clamp(Math.min(time-alarm.start,alarm.end+1.8-time),0,1.72) : 0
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
  const collect=rainPreparation(resident,sheets,sacks)
  const flutter=washing(root,village.geometry.attributes.position,start,sheets,collect)
  const night = new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    toneMapped:false,fog:false,
  }))
  night.visible=false
  root.add(night)
  function setDusk(amount,time=0,rainPrep=0) {
    night.visible = amount>.001
    night.material.opacity = amount
    flag.rotation.y = .26*Math.sin(time*2.7+seed)+.1*Math.sin(time*4.25+seed)
    flutter(time,rainPrep,retreat)
  }
  return { root, chimneys, yard, setDusk }
}
