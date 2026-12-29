import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from '../models.js'
import { towers } from '../campaign.js'
import { buildingFinish, craft, finish } from '../argun/craft.js'
import { dressCostume } from '../argun/materials.js'
import { createTower, createWatchtower } from '../towers.js'
import { paint } from '../argun/surfaces.js'
import { roofSmoke } from '../argun/air.js'
import { height } from './map.js'
import { underSky } from './atmosphere.js'

const roofs={gate:1.8,house:1.83,mill:1.83,tower:3.14,home:4.65}
export const roof=site=>roofs[site.kind]+(site.upgraded?(site.kind==='house'?.83:.44):0)
const {stone,wood,cloth,plain,metal}=finish

// Batch the painted village pieces by what moves together. Never transform
// the catalogue itself, since the campaign can be paused in the background.
function piece(name, surface, x, y, z, w=1, h=1, d=1, yaw=0) {
  const source=model('aul-'+name)
  const shape=source.clone().scale(w,h,d).rotateY(yaw).translate(x,y,z)
  return shape.setAttribute('finishType',buildingFinish(source,surface))
}

function beam(color,x,y,z,w,h,d,angle=0,surface=wood) {
  // Only the shape comes from the limestone block, not its paint.
  const part=model('aul-block').clone().scale(w,h,d).rotateZ(angle).translate(x,y,z)
  const shade=new T.Color(color)
  const rgb=part.attributes.color
  for(let i=0;i<rgb.count;i++) shade.toArray(rgb.array,3*i)
  const layers=new Float32Array(rgb.count).fill(surface)
  return part.setAttribute('finishType',new T.BufferAttribute(layers,1))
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
    const plank=(color,r,z,w,h,d,surface)=>parts.push(beam(color,0,r,z,w,h,d,0,surface).rotateZ(angle))
    for(const z of [-.16,.16]) {
      plank(0x653421,.54,z,.38,.095,.07)
      plank(0xe4aa67,.56,z,.36,.036,.082)
      plank(0xab6434,.28,z,.056,.55,.052)
      // The dry outer edge of the spoke catches the light on both rims.
      plank(0xe1a760,.31,z*1.17,.036,.398,.014)
      plank(0x484145,.54,z,.055,.055,.099,metal)
    }
    plank(i%2 ? 0x96512a : 0xb5703f,.578,0,.058,.235,.43)
  }
  parts.push(beam(0x69351d,0,0,-.17,.18,.18,.91),beam(0x38414b,0,0,.22,.24,.24,.09,Math.PI/4,metal),
    beam(0xe4b55f,0,0,.295,.13,.13,.05,0,metal))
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
  glow.setAttribute('finishType',new T.Float32BufferAttribute(p.count,1))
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
    piece('door',wood+.2,doorX-.164,0,.719),
    piece('window',wood,-doorX,.55,.672),
    piece('flue',stone,-doorX,1.1,-.28),
  ]
  lights.push(pane(-doorX,.55,.704,.27,.273))
  for(const s of [-1,1]) {
    parts.push(piece('deck',stone,0,1.1,0,.8,1,.84,s===1 ? 0 : Math.PI),
      piece('window',wood,s*.8,.52,-.1,.81,1,1,s*Math.PI/2))
    lights.push(pane(s*.832,.52,-.1,.207,.275,s*Math.PI/2))
  }
  let upstairs,windows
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
    const upper=[
      piece('masonry',stone,0,1.18,0,.91,.86/1.872,.76),
      piece('flue',stone,-doorX,2.04,-.28),
      beam(0x754127,0,1.27,.64,1.56,.12,.17),
      piece(side===1?'madder':'indigo',cloth,0,0,0,1.38,1.16,1).rotateX(-Math.PI/2).translate(0,2.19,0),
    ]
    const panes=[]
    for(const s of [-1,1]) {
      upper.push(piece('deck',stone,0,2.04,0,.74,1,.77,s===1?0:Math.PI),
        piece('window',wood,s*.34,1.63,.62))
      panes.push(pane(s*.34,1.63,.655,.27,.273))
    }
    upstairs=batch(parent,material,upper)
    windows=batch(parent,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),panes)
  }
  batch(parent,material,parts)
  const shutters=[-1,1].map(s=>{
    const leaf=batch(parent,material,[piece('shutter',wood,0,0,0,.13,.31,1)])
    leaf.position.set(-doorX+s*.15,.55,.76)
    return leaf
  })
  return (site,battle,light)=>{
    if(upstairs) {
      upstairs.visible=!!site.upgraded
      windows.visible=upstairs.visible && light<1
      windows.material.opacity=1-light
    }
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
  tower.muzzle.name='aul-muzzle'
  const shot=tower.muzzle.userData
  shot.shotPoint=new T.Vector3()
  parent.add(tower.root)
  parent.scale.setScalar(.63)
  const parts=[]
  lantern(parts,lights,.9,3.68,.9)
  batch(parent,material,parts)
  let fired=-Infinity
  return ({lastAttack=-Infinity,yaw=-Math.PI/2},{time})=>{
    // A render can span several battle ticks. Capture the barrel before
    // recoil, even when the tower was destroyed on the firing tick.
    if(lastAttack!==-Infinity && (lastAttack!==fired || shot.aim)) {
      tower.animate(lastAttack,yaw,1,0,shot.aim)
      tower.muzzle.getWorldPosition(shot.shotPoint)
      shot.aim=null
    }
    fired=lastAttack
    const age=time-lastAttack
    const cooldown=towers.rifle.levels[0].delay*Math.max(0,1-age/1.4)
    tower.animate(time,yaw,Math.max(0,1-age/.45),0,null,0,Infinity,cooldown)
  }
}

function gate(parent,lot,material,lights) {
  const posts=[],leaves=[],frame=[],masonry=[]
  for(const s of [-1,1]) {
    const center=-s*.4
    const leaf=batch(parent,material,[
      piece('door',wood+.2,0,-.16,0,2.46,1.94,2.45,s===1 ? Math.PI : 0),
      beam(0x995329,center,.56,.14,.95,.1,.085,-s*.82),
      beam(0x61311f,center,1.17,0,.81,.2,.26),
      beam(0xd79c56,center,1.27,0,.81,.062,.28),
      beam(0x126164,center,1.19,0,.31,.31,.32,Math.PI/4),
      beam(0xe4c082,center,1.19,0,.16,.16,.34,Math.PI/4,metal),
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
    masonry.push(piece('pillar',stone,s*1.22,y-.16,0,1.58,1.93,1.58),
      piece('block',stone,s*1.22,2.03+y,0,.78,.18,.78))
    lantern(posts,lights,s*.93,1.57,0)
  }
  batch(lot,material,frame)
  batch(parent,material,posts)
  const buttresses=batch(parent,material,masonry)
  return ({x,z,upgraded},{hero,guards},light,dt)=>{
    buttresses.visible=!!upgraded
    const distance=p=>p.hp ? Math.hypot(p.x-x,p.z-z) : Infinity
    let nearest=distance(hero)
    for(const guard of guards) nearest=Math.min(nearest,distance(guard))
    // Start swinging early enough to clear the horse at a gallop.
    const target=(1-T.MathUtils.smoothstep(nearest,1.08,2.2))*Math.PI/2
    const turn=T.MathUtils.damp(leaves[0].rotation.y,target,16,dt)
    leaves[0].rotation.y=turn
    leaves[1].rotation.y=-turn
  }
}

// The campaign shares its materials between towers. Give each building an
// independent stencil and clipping state without losing its paint shaders.
function privateMaterials(parent,painted) {
  const copies=new Map(),crew=new Set()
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
    if(!node.isMesh) return
    node.material=Array.isArray(node.material) ? node.material.map(local) : local(node.material)
    // The keep and flags already carry craft hooks, only the rifleman's
    // shared campaign material needs dressing on its private copy.
    if(painted && node.geometry.hasAttribute('paintLayer')) crew.add(node.material)
  })
  for(const material of crew)underSky(dressCostume(material))
  return [...copies.values()]
}

// Hatch only the part of the player behind masonry. Reuse nearby geometry
// and clear the player's stencil bit on the first depth pass, so a stack
// of roof tiles cannot darken the same hoof repeatedly.
function behindWall(solid,wheel,level) {
  const ink=new T.ShaderMaterial({
    transparent:true,depthWrite:false,stencilWrite:true,stencilRef:1,
    stencilFunc:T.EqualStencilFunc,stencilZPass:T.ZeroStencilOp,
    clipping:true,clippingPlanes:[level],
    vertexShader:`
      #include <clipping_planes_pars_vertex>
      varying float line;
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        line=dot(mat3(viewMatrix)*(modelMatrix*vec4(position,1.)).xyz,vec3(7.,-4.,0.));
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      #include <clipping_planes_pars_fragment>
      varying float line;
      void main(){
        #include <clipping_planes_fragment>
        float w=clamp(fwidth(line)*.6,.035,.16);
        float mark=1.-smoothstep(.15-w,.15+w,abs(fract(line)-.5));
        gl_FragColor=vec4(mix(vec3(.073,.038,.025),vec3(.69,.46,.20),mark),.31+.02*mark);
        #include <colorspace_fragment>
      }`,
  })
  const parts=[]
  solid.traverse(node=>{if(node.isMesh&&!node.material.transparent)parts.push(node)})
  if(wheel)parts.push(wheel)
  for(const part of parts){
    const cover=new T.Mesh(part.geometry,ink)
    cover.layers.set(1)
    cover.renderOrder=2
    part.add(cover)
  }
  return ink
}

function building(root,site,index,lamps) {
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
  const settle=debris(ruin,material,kind==='gate')
  const materials=privateMaterials(solid,painted)
  // Read the glass centres before batching, including the gate rotation,
  // the watchtower scale and each porch's setback from the road.
  for(const part of lights) if(part.name==='aul-glass') {
    part.computeBoundingBox()
    const center=part.boundingBox.getCenter(new T.Vector3())
    lamps.push({position:solid.localToWorld(center),index})
  }
  const glow=batch(solid,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
  }),lights)
  glow.renderOrder=1
  // Reveal the courses without stretching the masonry or moving its footing.
  // The wheel, foundation and loose stones stay outside this cut.
  const level=new T.Plane(new T.Vector3(0,-1,0))
  for(const m of [...materials,glow.material]) {
    m.clippingPlanes=[level]
    m.clipShadows=true
  }
  // Draw masonry after the player, with the usual depth test everywhere
  // except on the actual silhouette. Thin reins, wheel spokes, the roof
  // between the legs and all shadow casters retain their original shapes.
  parent.traverse(node=>{if(node.isGroup)node.renderOrder=1})
  for(const m of [...materials,material,glow.material]){
    m.stencilWrite=true
    m.stencilFunc=T.NotEqualStencilFunc
    m.stencilRef=1
  }
  const ink=behindWall(solid,wheel,level)
  const smoke=roofSmoke(parent,[new T.Vector3(0,0,0)])
  const {seconds,ages}=smoke.material.uniforms
  let lastSite,lastTime,stage,previous,changedAt,damagedAt,spin=0
  return (site,battle,light,selected)=>{
    const {time}=battle
    const reset=site!==lastSite || time<lastTime
    const dt=reset ? 0 : time-lastTime
    const intact=site.hp>0
    const next=intact ? solid : site.built ? ruin : lot
    if(next!==stage || reset) {
      previous=stage
      stage=next
      changedAt=reset ? -Infinity : time
    }
    lastSite=site
    lastTime=time
    // The defeat screen freezes the very frame the keep falls.
    const age=battle.phase==='lost' ? Infinity : time-changedAt
    const progress=intact ? T.MathUtils.smoothstep(age,0,.62) : 1-Math.min(1,age/.44)**2
    level.constant=parent.position.y+(roof(site)+.4)*progress
    const replacing=intact && age<.26 ? previous : null
    lot.visible=stage===lot || replacing===lot
    solid.visible=site.built && progress>0
    const dz=z-battle.hero.z
    ink.visible=solid.visible&&Math.abs(x-battle.hero.x)<r+2.25&&dz> -1.6&&dz<roof(site)+r+2
    ruin.visible=(stage===ruin && age>.08) || replacing===ruin
    if(ruin.visible) settle(intact ? Infinity : age,roof(site))
    material.emissive.setHex(site===selected && !site.built ? 0x865322 : 0)
    if(intact || (kind==='tower' && changedAt===time)) update(site,battle,light,reset || age===0 ? Infinity : dt)
    if(wheel) {
      if(reset) wheel.rotation.z=spin=0
      const target=intact ? .98 : 0, drag=intact ? 4 : 7
      const step=Math.min(dt,age)
      const speed=T.MathUtils.damp(spin,target,drag,step)
      // Integrate the easing curve so a slow frame covers the same arc.
      wheel.rotation.z+=target*step+(spin-speed)/drag
      spin=speed
      const tilt=stage===ruin || (intact && previous===ruin) ? 1-progress : 0
      wheel.rotation.x=-.55*tilt
      wheel.userData.wallHeight=site.built?Math.max(0,level.constant-parent.position.y):0
      wheel.position.y=.44-.2*tilt
    }
    if(reset) damagedAt=undefined
    smoke.visible=site.built && site.hp<site.maxHp*.55
    if(smoke.visible) {
      damagedAt ??= time
      smoke.position.y=T.MathUtils.lerp(.23,roof(site)*.72,progress)
      seconds.value=time
      ages.value.x=time-damagedAt
    } else damagedAt=undefined

    glow.visible=light<1
    glow.material.opacity=1-light
  }
}

export function createBuildings(root,sites) {
  const lamps=[]
  const models=sites.map((site,index)=>building(root,site,index,lamps))
  function update(battle,light,selected) {
    for(let i=0;i<models.length;i++) models[i](battle.sites[i],battle,light,selected)
  }
  update.lamps=lamps
  return update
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
  const parts=[],loose=[]
  const ground=gate ? 0 : .11
  for(const s of [-1,1]) {
    const y=gate ? -.115*s : .115
    parts.push(piece('wall',stone,s*.67,y,0,gate ? .48 : 1.24,.69,1,Math.PI/2))
    const stones=[beam(0x603620,s*.46,ground+.25,s*.17,.98,.14,.13,s*.38)]
    if(!gate) parts.push(piece('wall',stone,0,y,s*.64,1.22,s===1 ? .35 : 1.09,1))
    for(let i=0;i<7;i++) {
      const z=Math.cos(i*3.6+s)
      stones.push(piece('block',stone,0,0,0,.28,.19,.24,i)
        .rotateZ(s*.21).translate(s*(.42+.32*Math.sin(i*2)),ground+.125,z*.48))
    }
    const pile=batch(parent,material,stones)
    if(gate) {
      // Unlike the level foundations, the road follows the slope.
      const yaw=parent.parent.rotation.y
      const {x,z}=parent.parent.position
      pile.geometry.rotateY(yaw).rotateX(Math.atan(height(x,z-.5)-height(x,z+.5))).rotateY(-yaw)
    }
    loose.push(pile)
  }
  batch(parent,material,parts)
  return (age,h)=>{
    for(let i=0;i<2;i++) {
      const t=T.MathUtils.clamp((age-.08-i*.06)/.43,0,1)
      const side=i ? 1 : -1
      const piece=loose[i]
      piece.position.set(side*(t-1)*.34,h*.72*(1-t*t),0)
      piece.rotation.z=side*.51*(1-t)
    }
  }
}
