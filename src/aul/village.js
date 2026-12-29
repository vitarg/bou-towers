import { BufferAttribute, Group, MathUtils, Sphere, Vector3 } from 'three'
import { dressCostume, finishMaterial, standard } from '../argun/materials.js'
import { underSky } from './atmosphere.js'
import { createFlock } from '../argun/sheep.js'
import { household } from '../residents.js'
import { Layer, tint } from '../terrain.js'
import { height } from './map.js'

const { smoothstep, clamp, lerp }=MathUtils
const { PI }=Math
const pulse=(t,a,b,c,d)=>smoothstep(t,a,b)-smoothstep(t,c,d)

// The strip between the keep and the well fence. Even the last hoof
// stays on the playable slope, before the wooded ridge rises at x=12.5.
const meadow=[
  [[10.66,3.98],[11.3,3.94],[12.15,4.08]],
  [[11.7,3.08],[11.98,2.88],[12.21,2.77]],
  [[10.77,2.14],[11.54,1.94],[12.18,1.58]],
]

function fade(material,opacity) {
  material.opacity=opacity
  if(material.transparent!==(opacity<1)) {
    material.transparent=opacity<1
    material.needsUpdate=true
  }
}

function stream(group,person) {
  const jug=person.root.getObjectByName('water-jug')
  const water=new Layer()
  water.box(0,-.5,0,.034,1,.034,0,tint(0x9fe5ec))
  const line=water.mesh(group,jug.material,false)
  line.geometry.setAttribute('paintLayer',new BufferAttribute(new Int8Array(line.geometry.attributes.position.count).fill(-1),1))
  const down=new Vector3(0,-1,0), delta=new Vector3()
  return (amount,x,y,z)=>{
    line.visible=amount>.84
    if(!line.visible)return
    jug.localToWorld(line.position.set(0,.08,.037))
    delta.set(x,y,z).sub(line.position)
    const r=smoothstep(amount,.84,1)
    line.scale.set(r,delta.length(),r)
    line.quaternion.setFromUnitVectors(down,delta.normalize())
  }
}

function chores(group,carrier,grower) {
  const fill=stream(group,carrier), irrigate=stream(group,grower)
  carrier.root.scale.setScalar(1.65)
  grower.root.scale.setScalar(1.42)
  return (time,leaving)=>{
    // Take the pitcher out of the well before turning to fill the ewer.
    const t=time%7, work=1-smoothstep(leaving,0,.32)
    const turn=pulse(t,1.95,2.9,5.25,6.45)
    const scoop=pulse(t,.2,.91,1.28,1.9)
    const pour=pulse(t,3.12,3.92,4.37,5.09)
    const exit=smoothstep(leaving,0,.46)
    const steps=clamp(leaving-.4,0,1.16)
    const x=10.96-.11*turn+.68*steps,z=6.85+.03*turn-.05*smoothstep(steps,0,.68)
    carrier.root.position.set(x,height(x,z),z)
    carrier.root.rotation.y=lerp(PI+.62*turn,PI/2,exit)
    carrier.animate(steps*7,pulse(steps,0,.12,1,1.16),0,
      1.1-.23*scoop*work-.14*turn-.62*exit,(scoop+pour)*work,t>1 && t<4.2)
    fill(pour*work,10.4,.43,6.12)

    // Walk along the ends of the furrows, facing the plants only to water them.
    const u=time%9, out=pulse(u,0,.42,2.18,2.6), back=pulse(u,4.5,4.92,6.68,7.1)
    const row=clamp((u-.4)/1.8,0,1)-clamp((u-4.9)/1.8,0,1)
    const water=pulse(u%4.5,2.65,3.3,3.65,4.38)*work
    const along=Math.min(1.84,1.42*row+Math.max(0,leaving-.35)*1.33)
    const walk=work*(out+back)+exit*(1-smoothstep(along,1.68,1.84))
    grower.root.position.set(10.31+along,height(10.31+along,-4),-4)
    grower.root.rotation.y=lerp(PI+(back-out)*PI/2,PI/2,exit)
    grower.animate((u%4.5)*8.45+steps*14,walk,0,.31+.29*water,water,true)
    irrigate(water,grower.root.position.x,2.14,-4.76)
  }
}

function mason(scene,sites) {
  const {root,animate}=household(scene)('mason',true)
  const tool=root.getObjectByName('water-jug')
  underSky(dressCostume(tool.material))
  const hammer=new Layer(), bench=new Layer()
  hammer.box(0,0,0,.24,.036,.036,0,tint(0xa56530))
  hammer.box(0,0,.096,.037,.036,.2,0,tint(0xe4b16a))
  hammer.box(0,0,.19,.16,.12,.1,0,tint(0x674129))
  tool.geometry=hammer.geometry()
  const layers=new Int8Array(tool.geometry.attributes.position.count).fill(4)
  layers.fill(7,layers.length/3,2*layers.length/3)
  tool.geometry.setAttribute('paintLayer',new BufferAttribute(layers,1))
  tool.name='mallet'
  for(const s of [-1,1]) bench.box(.1*s,.106,.37,.06,.212,.14,0,tint(0x864320))
  bench.box(0,.222,.37,.32,.052,.17,0,tint(0xd99850))
  const seat=bench.mesh(root,tool.material)
  seat.geometry.setAttribute('paintLayer',new BufferAttribute(new Int8Array(seat.geometry.attributes.position.count).fill(4),1))
  const prices=sites.map(s=>s.price)
  let start=-Infinity
  return (game,reduced)=>{
    const reset=game.sites!==sites
    if(reset) start=-Infinity
    sites=game.sites
    for(let i=0;i<sites.length;i++) {
      const {x,z,kind,price}=sites[i]
      if(!reset && prices[i]!==price) {
        start=game.time
        // Turn the bench sideways between the two foundations. The mill
        // only has a narrow gap on its right, opening onto the river.
        const side=Math.sign(z)
        const [px,pz,yaw]=kind==='mill' ? [x+1.03,z+.32,0]
          : kind==='gate' ? [x-.92+side*.27,side*6.49,-PI/2]
          : kind==='house' ? [x-1.66,side*6.4,PI/2]
          : [x+1.56,side*6.4,-PI/2]
        root.position.set(px,height(px,pz),pz)
        root.rotation.y=yaw
        root.scale.setScalar(kind==='mill'?1.09:1.35)
      }
      prices[i]=price
    }
    const age=game.time-start
    root.visible=game.phase==='day' && age>=0 && age<1.7
    if(!root.visible)return
    const close=p=>Math.hypot(p.x-root.position.x,p.z-root.position.z)<.87
    if(close(game.hero) || game.guards.some(close)) {
      root.visible=false
      return
    }
    fade(tool.material,reduced ? 1 : 1-smoothstep(age,1.45,1.7))
    const raise=reduced?.26:pulse(age%.55,0,.32,.35,.49)
    animate(0,0,0,.08+.92*raise,0,false)
    tool.rotation.x-=1.14*raise
  }
}

export function createVillage(scene,sites) {
  const flock=createFlock({markerY:height},true,meadow)
  const wool=underSky(finishMaterial(standard(flock.root.children[0].material),'fabric'))
  for(const mesh of flock.root.children) {
    mesh.material=wool
    mesh.boundingSphere=new Sphere(new Vector3(11.5,1,3),2.65)
    mesh.frustumCulled=true
  }
  const group=new Group(), resident=household(group)
  scene.add(group)
  group.add(flock.root)
  const carrier=resident('water-carrier'), grower=resident('grower',true)
  underSky(dressCostume(carrier.root.children[0].material))
  const work=chores(group,carrier,grower), build=mason(scene,sites)
  const materials=[carrier.root.children[0].material,flock.root.children[0].material]
  let last,previousExit
  return (game,light,reduced,lowDetail)=>{
    build(game,reduced)
    group.visible=light>.035 && game.phase!=='night' && game.phase!=='lost'
    if(!group.visible)return
    for(const material of materials)fade(material,smoothstep(light,.035,.28))
    const leaving=game.phase==='dusk' && !reduced ? game.phaseTime : 0
    const time=reduced ? 0 : lowDetail && !leaving ? Math.floor(game.time*20)/20 : game.time
    if(time===last && leaving===previousExit)return
    last=time
    previousExit=leaving
    work(time-leaving,leaving)
    flock.update(time,leaving ? time-2.45*leaving : Infinity)
  }
}
