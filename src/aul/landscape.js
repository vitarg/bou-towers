import { BufferAttribute, Group, Matrix4, MeshStandardMaterial, Vector3 } from 'three'
import { Layer, blend, clamp, ramp, tint } from '../terrain.js'
import { model } from '../models.js'
import { buildingFinish, finish as surface, finishMaterial } from '../argun/materials.js'
import { createSites, height, trailX } from './map.js'
import { meadowFinish, riverbed } from './terrain-materials.js'
import { riverFlow } from './river.js'

const { abs, sin, cos, hypot, min, max, PI } = Math

// The mill sits in a straight reach. Beyond its wheel the banks spread
// out again, leaving a spit of gravel on the village side.
function millrace(x) {
  const u=x+3.7
  return 8.3+(.25*sin(u*.79)+.13*sin(u*1.6))*ramp(1.1,4,abs(x-.8))
}

function river(x,z) {
  if(x >= -3.7) {
    const bank=abs(z-millrace(x))-1.17+ramp(-3.7,-2.5,x)*(.14*sin(1.58*(x-.8))-.07)
    return max(bank,7.13-z-max(0,abs(x-3.5)-4.5))
  }
  if(z < 5) return hypot(x+7+.15*sin((z-5)*1.5),min(0,z-1.6))-1.17+.16*sin(2.2*(z-5))
  return abs(hypot(x+3.7,z-5)-3.3)-1.17
}

export const inShallows=(x,z)=>z>3.7 && river(x,z)<0

function road(x,z) {
  const bend=(.32*sin(x*.93+Math.sign(z))+.16*cos(x*1.72))*ramp(.5,4,abs(x+1))
  const u=clamp(((x-5)*3+(5-abs(z))*5)/34)
  return min(hypot(max(0,x-5),abs(z)-5-bend),hypot(x-5-3*u-.49*sin(u*PI),abs(z)-5+5*u))
}

function trail(x,z) {
  return hypot(x-trailX(clamp(z,-4,4)),max(0,abs(z)-4))
}

export function yard(x,z) {
  return hypot((x-9.4)*.79,z)-2.08
}

// The entire rideable surface, including the ford, follows the simulation.
function groundY(x,z) {
  const y=height(x,clamp(z,-7,7))
  const bank=river(x,z)
  // Fade the eastern wall before the near bank rises. Their combined
  // gradient must stay below even the lowest pitch of the zoomed camera.
  const rise=max(0,-z-7.5,(x-12.5)*(1-ramp(8.7,10.3,z)))
  const hill=(.42+.18*sin(x*.93+z*.44)+.19*cos(z*1.3-x*.4))*min(rise,7)
    +(.27+.053*sin(x*.64+z*.23)+.03*cos(z*.76-x*.5))*min(max(0,z-9.3),7)
  const water=height(-7,z)-.1*ramp(7,7.25,z)
  return blend(y+hill,water,ramp(.15,-.04,bank))
}

export function createLandscape() {
  const scene=new Group()
  const flow=riverFlow(river,groundY)
  scene.userData.flow=flow.update
  scene.userData.reflection=flow.uniforms
  const earth=new Layer(true,true), objects=new Layer(), meadow=new Layer(true,true)
  const turf=0, dirt=1, slate=2, limestone=3, wood=4, pottery=8
  const trees=[],finishes=[],soil=[]
  function finish(start,dye){
    finishes.push({start:start/3,end:objects.offset/3,dye})
  }
  let seed=21745
  const rand=(a,b)=>blend(a,b,(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const frame=new Matrix4(), size=new Vector3()
  function stamp(name,x,y,z,w,h,d,color,angle=rand(0,2*PI),layer=objects) {
    frame.makeRotationY(angle).scale(size.set(w,h,d)).setPosition(x,y,z)
    const shape=model(name)
    if(layer===objects&&name.startsWith('woods-'))trees.push({start:objects.offset/3,shape})
    layer.stamp(shape,frame,color,layer===meadow)
  }

  // Paint soil, ruts, worn paths and water on one continuous surface. A
  // coarser grid outside the village keeps a wide camera inside the valley.
  const moss=tint(0x336b53), grass=tint(0xbaca61), clay=tint(0xbc8050)
  const needles=tint(0x64623e),fern=tint(0x335a42)
  const dust=tint(0xe8c38b), gravel=tint(0xb0a588), stone=tint(0x626963)
  const deep=tint(0x16667f), clear=tint(0x4abfb6), ford=tint(0x95d1b7)
  function vertex(x,z) {
    const bank=river(x,z), path=road(x,z), track=trail(x,z)
    const stripes=.5+.24*sin(x*.84-z*1.23)+.2*cos(x*1.52+z*.77)+.12*sin(2*x+3*z)
    const field=moss.clone().lerp(grass,clamp(stripes+.14-.31*ramp(4,8,z)))
    if(z>9.9){
      const patch=.44+.26*sin(.85*x+.57*z)+.27*cos(1.13*z-.42*x)
      field.lerp(fern.clone().lerp(needles,clamp(patch)),.86*ramp(9.9,11.6,z))
    }
    field.lerp(moss,.45*ramp(10,14,z)).multiplyScalar(1-.48*ramp(11,17,z))
    const crags=max(-z-8,3.6-abs(z)-max(0,x-4)*1.7)
    const exposed=ramp(0,1.5,crags)*ramp(.68,1.23,track)
    field.lerp(stone,exposed)
    const doors=hypot(min(abs(x-3),abs(x-6),z>0?abs(x-1):99),max(0,5-abs(z),abs(z)-6.3))
    const way=min(path-.91+.16*sin(x*1.6-z),track-.53,yard(x,z),doors-.46)
    const edge=way+.12*sin(z*5.2+x*4)+.08*cos(x*8-z*7)
    field.lerp(clay,ramp(.32,-.02,edge))
    field.lerp(dust,ramp(.08,-.24,edge)*(.72+.26*stripes))
    field.lerp(clay,.44*ramp(.17,0,abs(path-.42))*ramp(-.1,.7,yard(x,z)))
    field.lerp(gravel,ramp(.57,.05,bank))
    const cover=ramp(.08,-.13,bank)
    if(bank<.1) {
      const water=deep.clone().lerp(clear,clamp(.78+stripes*.38+bank*.78))
      water.lerp(ford,.75*ramp(1.3,.57,path))
      field.lerp(water,cover)
    }
    // Keep the arc length and signed distance from the current continuous
    // through the bend, including dry corners of bank triangles.
    let along,across
    if(x>=-3.7){
      along=3.3*PI/2+x+3.7
      across=millrace(x)-z
    }else if(z<5){
      along=z-5
      across=x+7+.15*sin((z-5)*1.5)
    }else{
      along=3.3*Math.atan2(z-5,-x-3.7)
      across=3.3-hypot(x+3.7,z-5)
    }
    const dye=bank<.27||exposed>.55&&edge>.19?slate:edge<.19?dirt:turf
    return {p:[x,groundY(x,z),z,cover,along,across],color:field.multiplyScalar(rand(.93,1.06)),dye}
  }
  // Bake contact shade into the ground even when shadow maps are disabled.
  const shade=new Map()
  function footprint(x,z,r) {
    for(let i=Math.floor(x-r);i<=x+r;i++) {
      if(!shade.has(i)) shade.set(i,[])
      shade.get(i).push({x,z,r})
    }
  }
  for(const s of createSites()) footprint(s.x,s.z,s.r*1.65)

  function rock(x,z,r,h=r,color=0x9f9e91) {
    const shape=r<.17?'shale-grit':r<.6?'shale-river':'slate-tooth'
    flow.rock(x,z,r,h)
    stamp(shape,x,groundY(x,z)-h*.11,z,r,h,r*rand(.55,.95),tint(color,rand(.78,1.18)))
    if(r>.24) footprint(x,z,r*1.6)
  }

  // Behind the pass the tall ridge gives way to a lower broken shelf.
  for(let i=0;i<10;i++) {
    const x=-35+i*7
    stamp('peaks-spur-'+i%5,x,9,-20,7,9,10,tint(0xe7eeff),0)
  }
  const ridgeCount=objects.offset/3
  for(let x=-23;x<23;x+=rand(1.28,2.8)) {
    const z=rand(-12.2,-10.5)
    stamp('slate-blade',x,groundY(x,z),z,rand(1.82,3.31),rand(1.6,4.7),2.1,tint(0xb4aea3),rand(.3,.72))
    rock(x,rand(-9.9,-8.8),rand(.59,1.5),rand(.4,1.45),0xb7af97)
  }

  // Each escarpment has its own outline. Tilt the strata together, break
  // them at the joints and carry the turf a little over the stone lip.
  const clumps=[]
  function ledge(cx,cz,top,outline) {
    const rim=outline.map(([x,z,y])=>{
      const base=groundY(x,z)
      const split=blend(base,y,.48+.26*sin(x*1.74+z))
      const lean=rand(.69,.94)
      const at=(k,h)=>[blend(cx,x,k),h,blend(cz,z,k)]
      footprint(x,z,.94)
      return [at(1,base-.29),at(.98,split-.05),at(rand(.86,.97),split),
        at(lean,y-rand(.07,.22)),at(lean-.05,y),at(lean-.2,y+.05)]
    })
    for(let i=0;i<rim.length;i++) {
      const a=rim[i],b=rim[(i+1)%rim.length]
      const gain=rand(.73,1.15)
      const slate=tint(i%3?0x686567:0x575e6b,gain)
      const face=tint(i%3?0x9b9186:0x8e9793,gain)
      const moss=tint(i%3?0x8d9f57:0xa1ad5f,gain)
      objects.tri(a[0],b[0],a[1],slate)
      objects.tri(a[1],b[0],b[1],slate,slate,face)
      objects.quad(a[1],b[1],b[2],a[2],tint(0xab9987,gain))
      objects.tri(a[2],b[2],a[3],face,slate,face)
      objects.tri(a[3],b[2],b[3],face)
      objects.quad(a[3],b[3],b[4],a[4],tint(0xada892,gain))
      const lip=objects.offset
      objects.quad(a[4],b[4],b[5],a[5],moss)
      objects.tri(a[5],b[5],[cx,top,cz],moss,moss,tint(0x394e34))
      finish(lip,turf)
      // Plant directly on the sloping facets, including the outer lip.
      for(let j=0;j<15;j++) {
        const k=j<4?4:5, u=rand(0,1),v=k===4?rand(0,.35):rand(.03,.91)
        const [x,y,z]=a[k].map((n,d)=>blend(blend(n,b[k][d],u),[cx,top,cz][d],v))
        if(j===0) {
          const r=rand(.22,.51)
          stamp(i%3?'shale-bank':'woods-scrub',x,y-.08,z,r,rand(.19,.42),r,tint(0xb7b8a3))
        } else clumps.push([x,y,z])
      }
    }
  }
  ledge(-3.1,-.28,2.43,[
    [-6.4,-2.61,2.43],[-5.48,-.9,2.64],[-5.62,1.2,2.31],[-4.7,1.44,2.14],
    [-4.02,2.8,1.58],[-2.63,2.4,1.72],[-2.32,2.76,1.65],[-1.31,2.5,1.42],
    [-.94,1.82,1.87],[-.18,1.29,1.98],[.08,.32,2.15],[-.44,-.4,2.19],
    [-.45,-1.97,2.47],[-1.71,-2.22,2.43],[-2.86,-3.39,2.27],[-4.33,-2.9,2.57],
  ])
  ledge(4.06,-.42,2.22,[
    [1.71,-2.73,2.17],[2.46,-.99,2.06],[2.56,.51,1.78],[2,2.19,1.18],
    [2.67,2.96,1.01],[3.52,2.76,1.12],[4.19,2.23,1.43],[4.96,2.4,1.18],
    [5.45,1.08,1.78],[6.26,.49,1.91],[6.08,-.57,2.12],[4.72,-1.8,2.06],
    [4.57,-2.94,2.31],[3.08,-3.41,2.23],
  ])
  // A spring emerges between the two shoulders of the gorge.
  ledge(-10.45,-.08,2.82,[
    [-16,-2.8,2.4],[-15,.25,2.34],[-14.3,2.64,1.99],[-12.56,2.58,2.04],[-11.87,1.73,2.35],
    [-10.28,2.89,1.66],[-9.65,2.77,1.51],[-8.37,1.91,2.13],[-8.31,.1,2.75],
    [-7.58,-1.09,2.62],[-8.2,-2.84,2.37],[-11.61,-2.62,2.52],
  ])
  // Tall tilted spurs around the spring. The spur at the orchard breaks
  // into smaller steps as it approaches the ford.
  for(const [x,z,w,h,d] of [
    [-14,.17,1.96,2.26,1.25],[-12.3,-1.21,1.53,1.39,1.32],[-9.09,.55,1.14,2.44,1.31],
    [-8.05,.34,.69,2.02,.96],[-6.1,-.34,.83,1.93,1.19],[-5.29,-1.24,1.29,1.82,.96],
    [-4.69,.13,.93,1.83,.97],[-1.24,1.66,.53,1.47,.85],[-3.59,2.34,.77,1.27,.64],
    [3.77,-2.11,1.14,1.23,.87],[4.77,-1.44,.64,1.21,.84],[4.54,1.32,.71,1.46,1.06],
  ]) {
    stamp('slate-blade',x,groundY(x,z),z,w,h,d,tint(0xaca8a0,rand(.83,1.17)),rand(-.8,-.25))
    flow.rock(x,z,w,h)
    footprint(x,z,w*1.37)
  }
  for(const [x,z,r,h] of [[-7.21,-.91,1.27,1.41],[-6.33,-.01,.71,1.04],[-7.85,1.74,.56,.77],
    [-4.87,2.19,.66,.97],[-1.3,2.56,.57,.65],[4.68,2.37,.64,.59],[5.49,.89,.53,.95],
    [2.26,2.36,.41,.42],[-8.76,2.38,.68,1.16],[-13.65,2.32,.99,1.6]]) {
    rock(x,z,r,h,0xa9a393)
    for(let i=0;i<5;i++) rock(x+rand(-r,r),z+rand(.4,.96)*r,rand(.12,.33),rand(.08,.27))
  }

  // Rounded orchard crowns close to the paths, dark conifers further out.
  function tree(x,z,h,walnut,y=groundY(x,z)) {
    const shape=walnut?(rand(0,1)<.13?'woods-maple':'woods-orchard')
      :(rand(0,1)<.52?'woods-fir':'woods-spruce')
    const width=h*rand(1.08,1.48)
    const paint=tint(walnut?(rand(0,1)<.28?0xffbe80:0xbaffcc):0xd1fff3,rand(.8,1.17))
    stamp(shape,x,y-.06,z,width,h,width,paint)
    footprint(x,z,width*.49)
  }
  for(let i=0;i<83;i++) {
    const x=rand(-21,21),z=rand(-10.6,-7.95)-(x>1&&x<8?.81:0)
    tree(x,z,rand(1.19,3.38),z>-9.2 || (x>-5&&x<3))
  }
  for(let i=0;i<78;i++) {
    const x=rand(-20,21),z=rand(10.64,15)+(abs(x-1)<2?1.6:0)
    tree(x,z,rand(1.05,min(2.78,z-9.15)),x<5&&z<11.7)
  }
  for(let i=0;i<32;i++) {
    tree(rand(13.9,19),rand(-8,7),rand(1.45,3.48),i%4!==0)
  }
  tree(-3.1,-.28,2.21,true,2.43)
  tree(-3.98,.44,1.44,true,2.25)
  tree(-2.01,.63,1.08,true,2.12)
  tree(4.06,-.42,1.9,false,2.22)
  tree(4.72,-.16,1.32,false,2.05)
  tree(3.43,.26,1.24,true,1.94)
  tree(-10.45,-.08,2.17,false,2.82)
  tree(-11.28,.2,1.4,false,2.58)
  tree(-12.2,1.13,1.7,true,2.34)
  tree(-13.15,.84,2.16,false,2.32)
  tree(-15.53,2.2,2.25,false)
  tree(-16.46,1.56,2.92,false)
  tree(-7.82,-.63,1.54,false,2.32)
  tree(-10.68,7.63,2.08,true)
  tree(-9.92,8.35,1.47,true)
  tree(12.32,5.86,2.09,true)
  tree(13.14,4.78,1.49,true)
  tree(12.66,-3.1,2.67,true)

  // Two matching pairs mark the only crossing of the rocky strip.
  const markers=objects.offset
  for(const z of [-3.14,3.14]) for(const side of [-1,1]) {
    const x=trailX(z)+side*.84,y=groundY(x,z)
    objects.box(x,y+.27,z,.24,.62,.24,0,tint(0xbcb094))
    objects.box(x,y+.48,z,.25,.085,.25,0,tint(0x9d462d))
    objects.box(x,y+.63,z,.32,.11,.32,0,tint(0xe0cda6))
  }
  finish(markers,limestone)
  const fences=objects.offset
  function fence(x,z,count) {
    for(let i=0;i<=count;i++) {
      const u=x+i*.7,y=groundY(u,z)
      objects.box(u,y+.19,z,.09,rand(.49,.57),.09,0,tint(0x78492d))
      if(i) for(const dy of [.14,.33])
        objects.box(u-.35,y+dy,z+.03,.73,.079,.06,0,tint(0xac7442))
    }
  }
  fence(-7.9,-7.19,5)
  fence(-1.5,-7.28,4)
  fence(7.94,-7.12,6)
  fence(10.12,4.89,3)
  fence(-13.08,7.13,3)
  finish(fences,wood)

  // Crops drying above the keep, firewood and the well on the river side.
  const basket=buildingFinish(model('aul-basket'),surface.plain)
  const wicker=Int8Array.from(basket.array,kind=>kind===surface.wood?wood:-1)
  for(const [name,x,z,r,angle] of [
    ['woodpile',8.69,-6.58,1.34,.12],['basket',7.91,-6.65,1.11,0],
    ['well',10.98,5.84,1.41,0],['ewer',10.4,6.12,1.47,.53],['basket',11.61,6.26,1.21,.38],
    ['woodpile',-3.78,-7.25,1.62,1.4],['woodpile',-3.01,-7.3,1.14,1.45],
  ]) {
    const start=objects.offset
    stamp('aul-'+name,x,groundY(x,z)-.035,z,r,r,r,null,angle)
    finish(start,name==='well'?limestone:name==='ewer'?pottery:name==='basket'?wicker:wood)
    footprint(x,z,r*.48)
  }

  // Two broken lines of flat stones lead across the shallows.
  for(let i=0;i<14;i++) {
    const x=-8.28+.19*i
    for(const side of [-1,1]) {
      const z=5+.25*sin(2.6*x)+side*rand(.26,.55)
      rock(x,z,rand(.11,.24),rand(.024,.068),0xd6c6a9)
    }
  }
  // The lip separates the spring into two short side falls and a deeper
  // central chute. Spray and submerged stones share their landing points.
  const falls=[],foam=[]
  for(let i=0;i<11;i++) {
    const lip=-7.49+.085*i,top=rand(1.93,2.1),edge=rand(.24,.56)
    const blue=tint(i%3?0x54b8bf:0x9aded1,rand(.78,1.16))
    const width=rand(.104,.19)
    const x=lip+(i<3?-.19:i<8?.025:.23)+rand(-.042,.042)
    const z=(i<3?1.66:i<8?2.45:1.99)+rand(-.21,.21)
    falls.push({lip,top,edge,blue,width,x,y:groundY(x,z),z})
  }
  for(let i=0;i<42;i++) {
    const fall=falls[i%falls.length]
    const x=fall.x+rand(-.14,.14),z=fall.z+rand(-.19,.28)
    const r=rand(.055,.18), y=groundY(x,z)
    stamp('shale-grit',x,y-.025,z,r,rand(.035,.106),r,tint(i%3?0x67bcb9:0xb8e6d9))
    const angle=rand(-PI,PI),phase=rand(0,1)
    for(const side of [-1,1]){
      const dx=side*sin(angle)*(.24+r*1.6),dz=.19+side*cos(angle)*.34
      const duration=.24+.29*phase+.05*side
      const radius=.011+r*(side>0?.16:.085)
      const point=(u,v)=>[x+radius*u,y+radius*v,z,0,-1,0]
      foam.push({x,y,z,dx,dz,dy:groundY(x+dx,z+dz)-y,duration,phase:phase+.27*side+1})
      meadow.tri(point(-1,-.5),point(1,-.5),point(0,1.65),tint(0xdffafb))
    }
  }
  // Fine droplets leave the same lip as the main flow. Give them a
  // wider range of horizontal speeds and let gravity separate the arcs.
  for(let i=0;i<66;i++){
    const fall=falls[i%falls.length]
    const {lip:x,top:y,edge:z}=fall
    const phase=i*.618034,side=i%2?1:-1
    const dx=fall.x-x+side*(.061+.24*sin(i*1.76)**2)
    const dz=fall.z-z+.08+.43*cos(i*2.7)**2
    const dy=groundY(x+dx,z+dz)-y,duration=Math.sqrt(-dy/4.905)
    const r=.009+.012*cos(i*6.79)**2
    const point=(u,v)=>[x+r*u,y+r*v,z-r*v*.7,0,-1,0]
    foam.push({x,y,z,dx,dy,dz,duration,phase})
    meadow.tri(point(-1,-.8),point(.8,-.4),point(0,2.4),tint(0xd0f5f2))
  }
  const end=meadow.offset
  // Horizontal travel is linear in time, vertical drop is quadratic.
  // The water stretches and narrows as it accelerates off the ledge.
  for(const {lip,top,edge,blue,width,x,y,z} of falls){
    const speed=Math.sqrt(4.905/(top-y))
    // Round the front of each jet. Let the thin edges peel off sideways
    // so the light breaks across the flow instead of a flat strip.
    const across=[-1,0,1]
    // Continue the flight clock upstream at the lip's horizontal speed.
    // A constant zero here would stretch one row of foam into long lines.
    const upstream=(-.52-edge)/(z-edge)
    let rim=across.map(s=>[lip+width*.54*s,2.11,-.52,s,upstream,speed])
    for(let i=0;i<=12;i++){
      const t=i/12,half=width*(.62-.23*t+.078*sin(t*9+lip*23))
      const center=blend(lip,x,t),drop=blend(top,y-.08,t*t)
      const row=across.map(s=>[
        center+s*half,drop,
        blend(edge,z,t)+half*(1-s*s+.52*s*sin(lip*19+5*t)),s,t,speed,
      ])
      for(let j=0;j<2;j++)meadow.quad(rim[j],row[j],row[j+1],rim[j+1],blue)
      rim=row
    }
  }
  const cascade=meadow.offset/3
  for(let i=0;i<760;i++) {
    const x=rand(-8.6,18),z=rand(1.87,10)
    const bank=river(x,z)
    if(abs(bank)<.18 && abs(z-5)>1.8 && (x<-.29||x>7.38||z>7.43)) {
      rock(x,z,rand(.1,.45),rand(.07,.37),0x94a29d)
      if(i%3===0) stamp('woods-scrub',x,groundY(x,z),z,.44,.47,.36,tint(0xb5ff95))
    }
    if(bank>-.26) continue
    // Reuse the four samples of each former stripe. Keep the rest of the
    // scenery deterministic while the current itself moves in the shader.
    const radius=rand(.016,.03),angle=rand(0,PI*2),jet=rand(0,1),phase=rand(0,1)
    if(meadow.offset/3-cascade>=48*3)continue
    const point=(u,v)=>[u*radius,0,v*radius,phase,angle,jet]
    meadow.tri(point(-1,-.8),point(0,1.2),point(1,-.8),tint(0xe0fffc))
  }
  const droplets=meadow.offset/3

  // Worn stone paving in front of the keep and loose gravel at the verge.
  function slab(x,z,w,d) {
    const start=objects.offset
    const dx=(height(x+.2,z)-height(x-.2,z))/.4
    const dz=(height(x,z+.2)-height(x,z-.2))/.4
    frame.makeShear(dx,0,0,0,0,dz).scale(size.set(w,.027,d)).setPosition(x,groundY(x,z),z)
    objects.stamp(model('chalk-shelf'),frame,tint(0xdac39d,rand(.81,1.16)))
    finish(start,limestone)
  }
  for(let row=-5;row<=5;row++) {
    const z=row*.34
    for(let i=0;i<8;i++) {
      const x=7.21+i*.49+.24*(row%2)
      if(yard(x,z)<-.33 && x<10 && rand(0,1)<.79) slab(x+rand(-.05,.05),z+rand(-.03,.03),rand(.2,.26),rand(.15,.21))
    }
  }
  for(const z of [-3.34,-3,-2.62,-1.17,-.87,1.55,1.95,2.28,3.35]) {
    slab(trailX(z)+rand(-.16,.16),z,rand(.24,.45),rand(.11,.17))
  }
  for(let i=0;i<750;i++) {
    const x=rand(-14,12),z=rand(-6,6)
    if(river(x,z)<.06 || yard(x,z)<-.15) continue
    if(abs(road(x,z)-.94)<.18 || abs(trail(x,z)-.55)<.13) {
      for(let j=0;j<3;j++)
        rock(x+rand(-.19,.19),z+rand(-.15,.15),rand(.03,.095),rand(.014,.047),0xd6c092)
    }
  }
  for(let j=0;j<4;j++) {
    const x=10.14+j*.57
    const start=objects.offset
    stamp('chalk-shelf',x,groundY(x,-5.64),-5.64,.27,.078,1.49,tint(0x926538),0)
    finish(start,dirt)
    for(let i=0;i<27;i++) {
      const z=rand(-6.62,-4.58)
      stamp('woods-blades',x+rand(-.13,.13),groundY(x,z)+.04,z,.53,rand(.31,.57),.48,
        tint(j%3?0xf9cf74:0xe3dd81,rand(1.33,2.6)),rand(0,PI*2),meadow)
    }
  }
  for(const [x,y,z] of clumps) {
    const r=rand(.15,.32)
    stamp(rand(0,1)<.17?'woods-daisy':'woods-blades',x,y,z,r,r,r,tint(0xfffcd3),rand(0,PI*2),meadow)
  }
  for(let i=0;i<5500;i++) {
    const x=rand(-17,16),z=rand(-10,11)
    const d=min(road(x,z)-.96,trail(x,z)-.67,yard(x,z))
    if(river(x,z)<.09 || d<0 || (abs(z)>5.44&&abs(z)<7&&x>0&&x<7)) continue
    if(d>.32&&sin(2.6*x+z)+cos(3*z-.7*x)<-.34) continue
    const h=rand(.069,.2),flower=i%9===0
    stamp(flower?'woods-daisy':'woods-blades',x,groundY(x,z),z,h*1.3,h,h,
      tint(0xfffada,rand(.72,1.38)),rand(0,PI*2),meadow)
  }
  // Stagger the near tree line beyond the bank. Leave a low gap at the
  // mill so the wheel and both roads stay clear even at grazing angles.
  for(let i=0;i<60;i++){
    const x=-19+i*.64+rand(-.22,.22), z=rand(13.6,16.9)
    tree(x,z,rand(1.47,abs(x-1)<2?2.45:3.71),false)
  }
  let last=[]
  // Spend the extra rows on the visible forest floor, then step out
  // faster towards the bottom of the map beyond the camera.
  for(let z=-30;z<=26;z+=z< -10?.85:z<=10?.2:z<16.4?.41:1.55) {
    const row=[]
    for(let x=-42;x<=42;x+=abs(x)>14?1:.2) {
      const i=row.length
      const v=vertex(x+rand(-.059,.059),z+rand(-.059,.059))
      const [u,,w]=v.p
      let light=1
      for(const s of shade.get(Math.floor(u))??[]) {
        const distance=((u-s.x)**2+(w-s.z)**2)/s.r**2
        light=min(light,.39+.61*distance)
      }
      v.color.multiplyScalar(light)
      row.push(v)
      if(!i||!last.length) continue
      const a=last[i-1],b=row[i-1],c=last[i]
      soil.push(a.dye,v.dye)
      earth.tri(a.p,b.p,c.p,a.color,b.color,c.color)
      earth.tri(b.p,v.p,c.p,b.color,v.color,c.color)
    }
    last=row
  }
  const ground=earth.mesh(scene,riverbed(flow.uniforms),false)
  ground.name='ground'
  ground.geometry.deleteAttribute('uv')
  const patches=new Int8Array(ground.geometry.attributes.position.count)
  for(let i=0;i<soil.length;i++)patches.fill(soil[i],i*3,i*3+3)
  ground.geometry.setAttribute('paintLayer',new BufferAttribute(patches,1))

  const ridges=objects.mesh(scene,finishMaterial(new MeshStandardMaterial({vertexColors:true}),'land'))
  ridges.name='ridges'
  ridges.geometry.userData.ridgeCount=ridgeCount
  const dyes=new Int8Array(ridges.geometry.attributes.position.count).fill(slate)
  for(const {start,end,dye} of finishes){
    if(dye===wicker)dyes.set(wicker,start)
    else dyes.fill(dye,start,end)
  }
  for(const {start,shape} of trees){
    // Distinguish bark from autumn foliage before applying the tree tint.
    const {color}=shape.attributes
    for(let i=0;i<color.count;i+=3){
      const bark=color.getX(i)>color.getY(i)&&color.getZ(i)>.33*color.getY(i)
      dyes.fill(bark?wood:turf,start+i,start+i+3)
    }
  }
  ridges.geometry.setAttribute('paintLayer',new BufferAttribute(dyes,1))

  const blades=meadow.mesh(scene,meadowFinish(flow.uniforms),false)
  blades.name='grass'
  blades.geometry.deleteAttribute('uv')
  const {position}=blades.geometry.attributes
  const bladesPaint=new Int8Array(position.count).fill(-2,0,cascade).fill(-1,cascade,droplets)
  blades.geometry.setAttribute('paintLayer',new BufferAttribute(bladesPaint,1))
  const rest=position.array.slice(0,end)
  scene.userData.update=time=>{
    let k=0
    for(const {x,y,z,dx,dy,dz,duration,phase} of foam) {
      const t=(time/duration+phase)%1,size=sin(t*PI)
      const lift=4.905*duration*duration*t*(1-t)
      for(let j=0;j<3;j++,k+=3) {
        position.array[k]=x+dx*t+(rest[k]-x)*size
        position.array[k+1]=y+dy*t+lift+(rest[k+1]-y)*size
        position.array[k+2]=z+dz*t
      }
    }
    position.clearUpdateRanges()
    position.addUpdateRange(0,end)
    position.needsUpdate=true
  }
  scene.userData.update(0)
  return scene
}
