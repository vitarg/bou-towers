import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from '../models.js'
import { craft, finish } from '../argun/craft.js'
import { createTower, createWatchtower } from '../towers.js'
import { paint } from '../argun/surfaces.js'
import { roofSmoke } from '../argun/air.js'
import { height } from './map.js'

export const roof={gate:1.8,house:1.83,mill:1.83,tower:3.14,home:4.65}
const {stone,wood,cloth,plain}=finish

// Batch the painted village pieces by what moves together. Never transform
// the catalogue itself, since the campaign can be paused in the background.
function piece(name, surface, x, y, z, w=1, h=1, d=1, yaw=0) {
  const shape=model('aul-'+name).clone().scale(w,h,d).rotateY(yaw).translate(x,y,z)
  const types=new Uint8Array(shape.attributes.position.count).fill(surface)
  return shape.setAttribute('finishType',new T.BufferAttribute(types,1))
}

function beam(color,x,y,z,w,h,d,angle=0) {
  const part=piece('block',finish.wood,0,0,0,w,h,d).rotateZ(angle).translate(x,y,z)
  const shade=new T.Color(color)
  const rgb=part.attributes.color
  for(let i=0;i<rgb.count;i++) shade.toArray(rgb.array,3*i)
  return part
}

function batch(parent,material,parts) {
  const mesh=new T.Mesh(mergeGeometries(parts),material)
  mesh.castShadow=mesh.receiveShadow=!material.isMeshBasicMaterial
  parent.add(mesh)
  return mesh
}

// A pair of polygonal rims, ten paddles, an iron hub and a wooden axle.
function waterwheel(parent,material) {
  const parts=[]
  for(let i=0;i<10;i++) {
    const angle=i*Math.PI/5
    const plank=(color,r,z,w,h,d)=>parts.push(beam(color,0,r,z,w,h,d).rotateZ(angle))
    for(const z of [-.16,.16]) {
      plank(0x653421,.54,z,.38,.095,.07)
      plank(0xd38c48,.56,z,.36,.032,.082)
      plank(0xab6434,.28,z,.056,.55,.052)
      plank(0x484145,.54,z,.055,.055,.099)
    }
    plank(i%2 ? 0x96512a : 0xb5703f,.578,0,.058,.235,.43)
  }
  parts.push(beam(0x69351d,0,0,-.17,.18,.18,.91),beam(0x38414b,0,0,.22,.24,.24,.09,Math.PI/4),
    beam(0xe4b55f,0,0,.295,.13,.13,.05))
  const wheel=batch(parent,material,parts)
  wheel.name='waterwheel'
  return wheel
}

// Bake the lantern's warm falloff into the same additive pass as the glass.
function lantern(parts,lights,x,y,z) {
  parts.push(piece('lantern',plain,x,y,z))
  lights.push(piece('glass',plain,x,y,z))
  const glow=new T.RingGeometry(0,.62,12,6).toNonIndexed().deleteAttribute('uv')
  const p=glow.attributes.position
  const colors=new T.Float32BufferAttribute(p.count*3,3)
  for(let i=0;i<p.count;i++) {
    const f=(1-Math.hypot(p.getX(i),p.getY(i))/.62)**3
    colors.setXYZ(i,f,.45*f,.09*f)
  }
  glow.setAttribute('color',colors)
  glow.setAttribute('finishType',new T.Uint8BufferAttribute(p.count,1))
  lights.push(glow.rotateX(-.72).translate(x,y+.1,z+.12))
}

function pane(x,y,z,w,h,yaw=0) {
  const glass=piece('pane',plain,x,y,z,w,h,1,yaw)
  const rgb=glass.attributes.color
  for(let i=0;i<rgb.count;i++) rgb.setXYZ(i,1,.46,.085)
  return glass
}

function house(parent,material,lights,site) {
  const mill=site.kind==='mill',side=site.lane==='pass' ? -1 : 1
  const doorX=side*.37
  const parts=[
    piece('masonry',stone,0,0,0,1,1.1/1.872,.84),
    piece('portal',wood,doorX,0,.672),
    piece('door',wood,doorX-.164,0,.719),
    piece('window',wood,-doorX,.55,.672),
    piece('flue',stone,-doorX,1.1,-.28),
  ]
  lights.push(pane(-doorX,.55,.704,.27,.273))
  for(const s of [-1,1]) {
    parts.push(piece('deck',stone,0,1.1,0,.8,1,.84,s===1 ? 0 : Math.PI),
      piece('window',wood,s*.8,.52,-.1,.81,1,1,s*Math.PI/2))
    lights.push(pane(s*.832,.52,-.1,.207,.275,s*Math.PI/2))
  }
  if(mill) {
    parts.push(piece('basket',plain,.3,1.24,.15),piece('basket',plain,.38,1.24,-.29,.87,1,.87),
      beam(0x754424,-.16,.33,.79,.25,.68,.22))
    lantern(parts,lights,.68,.8,.785)
  } else {
    // Keep the porch on its own foundation, clear of the rider's lane.
    parent.scale.z=.78
    parent.position.z=-.16
    parts.push(piece('block',stone,0,-.214,.939,1.61,.426,.545),
      piece('porch',wood,doorX,0,.672),piece('eaves',wood,doorX,.85,.9,.46,1,1),
      piece(side===1 ? 'madder' : 'indigo',cloth,0,0,0,1.64,1.34,1).rotateX(-Math.PI/2).translate(.18*side,1.26,.08),
      piece('ewer',finish.clay,-.63*side,0,.85))
    lantern(parts,lights,doorX-.236*side,.65,.967)
  }
  batch(parent,material,parts)
  const shutters=[-1,1].map(s=>{
    const leaf=batch(parent,material,[piece('shutter',wood,0,0,0,.13,.31,1)])
    leaf.position.set(-doorX+s*.15,.55,.76)
    return leaf
  })
  return (_,battle,light)=>{
    const turn=.16+2.98*T.MathUtils.smoothstep(1-light,.16,.85)
    shutters[0].rotation.y=turn-Math.PI
    shutters[1].rotation.y=-turn
  }
}

function keep(parent,lights,painted) {
  const tower=createWatchtower(0,painted)
  parent.add(tower)
  parent.scale.set(.98,.85,.98)
  parent.rotation.y=.23
  for(let i=0;i<4;i++) {
    const yaw=i*Math.PI/2
    lights.push(pane(0,3.84,.754,.291,.187).rotateY(yaw))
    for(const [x,y] of [[-.43,.69],[.43,.69],[-.43,1.7],[.43,2.82]])
      lights.push(pane(x,y,.963-.39*y/4.06,.085,.261).rotateY(yaw))
  }
  const banner=tower.children[1]
  banner.scale.set(1.47,1.16,1.25)
  return (_,{time})=>{ banner.rotation.y=.24*Math.sin(time*2.7) }
}

function watch(parent,material,lights,site,painted) {
  const tower=createTower('rifle',false,Math.abs(site.z))
  tower.setPainted(painted)
  parent.add(tower.root)
  parent.scale.setScalar(.63)
  const parts=[]
  lantern(parts,lights,.9,3.68,.9)
  batch(parent,material,parts)
  return (site,{time})=>{
    const age=time-(site.lastAttack ?? -Infinity)
    tower.animate(time,site.yaw ?? -Math.PI/2,Math.max(0,1-age/.45),0,null,-.34,Infinity,Math.max(0,1.4-age))
  }
}

function gate(parent,lot,material,lights) {
  const posts=[],leaves=[],frame=[]
  for(const s of [-1,1]) {
    const center=-s*.4
    const leaf=batch(parent,material,[
      piece('door',wood,0,-.16,0,2.46,1.94,2.45,s===1 ? Math.PI : 0),
      beam(0x995329,center,.56,.14,.95,.1,.085,-s*.82),
      beam(0x61311f,center,1.17,0,.81,.2,.26),
      beam(0xd79c56,center,1.27,0,.81,.062,.28),
      beam(0x126164,center,1.19,0,.31,.31,.32,Math.PI/4),
      beam(0xe4c082,center,1.19,0,.16,.16,.34,Math.PI/4),
    ])
    leaf.position.set(s*.81,.05,0)
    leaves.push(leaf)
    const y=-s*.12
    // Short, unfinished posts and timber beside the road leave a clear
    // gap where the doors will go.
    frame.push(piece('block',stone,s*.94,y+.06,0,.53,.42,.6),
      beam(0x71442b,s*.94,.48+y,0,.22,.85,.23),
      beam(0xd39560,s*.94,.92+y,0,.23,.05,.24))
    for(let i=0;i<3;i++)frame.push(beam(i===1?0x774627:0xa3673b,s*1.08,y+.085+i*.12,.91,.26,.12,1.05))
    posts.push(piece('pillar',stone,s*.93,y-.08,0,1.18,(1.5-y)/1.13,1.18))
    lantern(posts,lights,s*.93,1.57,0)
  }
  batch(lot,material,frame)
  batch(parent,material,posts)
  return ({x,z},{hero,guards})=>{
    const distance=p=>p.hp ? Math.hypot(p.x-x,p.z-z)+(p.speed?0:.48) : Infinity
    let nearest=distance(hero)
    for(const guard of guards) nearest=Math.min(nearest,distance(guard))
    const turn=(1-T.MathUtils.smoothstep(nearest,.48,1.26))*Math.PI/2
    leaves[0].rotation.y=turn
    leaves[1].rotation.y=-turn
  }
}

// The campaign shares its materials between towers. Give each building an
// independent opacity without losing the paint shaders when cloning them.
function privateMaterials(parent,material) {
  const copies=new Map([[material,material]])
  function local(source) {
    if(!copies.has(source)) {
      const copy=source.clone()
      copy.onBeforeCompile=source.onBeforeCompile
      copy.customProgramCacheKey=source.customProgramCacheKey
      copies.set(source,copy)
    }
    return copies.get(source)
  }
  parent.traverse(node=>{
    if(node.isMesh) node.material=Array.isArray(node.material) ? node.material.map(local) : local(node.material)
  })
  return [...copies.values()]
}

function building(root,site) {
  const {kind,x,z,r}=site
  const parent=new T.Group(),solid=new T.Group(),lot=new T.Group(),ruin=new T.Group()
  parent.name=site.id
  parent.position.set(x,height(x,z),z)
  parent.add(solid,lot,ruin)
  root.add(parent)

  const painted=!!paint.surfaceAtlas.value
  const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95})
  if(painted) craft(material)
  const lights=[]
  let update,wheel
  if(kind==='gate') {
    parent.rotation.y=-1.24
    update=gate(solid,lot,material,lights)
  } else {
    foundation(parent,lot,material,site)
    solid.position.y=.11
    if(kind==='home') update=keep(solid,lights,painted)
    else if(kind==='tower') update=watch(solid,material,lights,site,painted)
    else update=house(solid,material,lights,site)
    if(kind==='mill') {
      wheel=waterwheel(parent,material)
      wheel.position.set(-.16,.44,1.13)
    }
  }
  debris(ruin,material,kind==='gate')
  const materials=privateMaterials(parent,material)
  const glow=batch(solid,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
  }),lights)
  const smoke=roofSmoke(parent,[new T.Vector3(0,0,0)])
  const {seconds,ages}=smoke.material.uniforms
  let lastTime=0,damagedAt,obscured=false
  return (site,battle,light,selected)=>{
    const {hero,time}=battle
    lot.visible=!site.built
    solid.visible=site.hp>0
    ruin.visible=site.built && !solid.visible
    material.emissive.setHex(site===selected && lot.visible ? 0x865322 : 0)
    if(solid.visible) update(site,battle,light)
    if(wheel) {
      if(solid.visible) wheel.rotation.z+=.98*Math.max(0,time-lastTime)
      if(!site.built) wheel.rotation.z=0
      wheel.rotation.x=ruin.visible ? -.55 : 0
      wheel.position.y=ruin.visible ? .24 : .44
      lastTime=time
    }
    smoke.visible=site.built && site.hp<site.maxHp
    if(smoke.visible) {
      damagedAt ??= time
      smoke.position.y=ruin.visible ? .23 : roof[kind]*.72
      seconds.value=time
      ages.value.x=time-damagedAt
    } else damagedAt=undefined

    // At 42° a unit behind the wall projects about a unit above its foot,
    // including the rise of the ground. Only fade the obstructing building.
    const dz=z-hero.z
    const hidden=solid.visible && Math.abs(x-hero.x)<r+.22 && dz>0 && dz<roof[kind]+r-.52
    if(hidden!==obscured) {
      obscured=hidden
      for(const m of materials) {
        m.transparent=hidden
        m.opacity=hidden ? .19 : 1
        m.needsUpdate=true
      }
    }
    glow.visible=!hidden && light<1
    glow.material.opacity=1-light
  }
}

export function createBuildings(root,sites) {
  const models=sites.map(site=>building(root,site))
  return (battle,light,selected)=>{
    for(let i=0;i<models.length;i++) models[i](battle.sites[i],battle,light,selected)
  }
}

function foundation(parent,lot,material,site) {
  const width=site.r*1.94
  const blocks=[piece('block',stone,0,-.12,0,width,.46,width)]
  if(site.kind==='mill' || site.kind==='tower') {
    const parts=[piece('woodpile',wood,.37,.11,-.18),piece('wall',stone,-.6,.11,-.08,1.06,.69,1,Math.PI/2)]
    if(site.kind==='tower') {
      parts.push(piece('ladder',wood,-.3,.11,.08,.94,.76,1,Math.PI/2),
        beam(0x754424,-.62,.94,.08,.084,1.65,.084),
        beam(0x925432,-.34,1.67,.08,.73,.079,.077),
        piece('indigo',cloth,-.28,1.39,.135,.96,.96,1))
    } else {
      parts.push(beam(0x734227,-.16,.33,.68,.24,.68,.24))
    }
    batch(lot,material,parts)
  }
  batch(parent,material,blocks)
}

function debris(parent,material,gate) {
  const parts=[]
  for(const s of [-1,1]) {
    const y=gate ? -.115*s : .115
    parts.push(piece('wall',stone,s*.67,y,0,gate ? .48 : 1.24,.69,1,Math.PI/2),
      beam(0x603620,s*.46,y+.21,s*.17,.98,.14,.13,s*.38))
    if(!gate) parts.push(piece('wall',stone,0,y,s*.64,1.22,s===1 ? .35 : 1.09,1))
    for(let i=0;i<7;i++) {
      const z=Math.cos(i*3.6+s)
      parts.push(piece('block',stone,s*(.42+.32*Math.sin(i*2)),y+.084,z*.48,.28,.19,.24,i)
        .rotateZ(s*.21))
    }
  }
  batch(parent,material,parts)
}
