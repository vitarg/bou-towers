import { Group, Matrix4, MeshLambertMaterial, Vector3, DoubleSide } from 'three'
import { Layer, blend, clamp, ramp, tint } from '../terrain.js'
import { model } from '../models.js'
import { createSites, height, trailX } from './map.js'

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
  const rise=max(0,-z-7.5,x-12.5)
  const hill=(.42+.18*sin(x*.93+z*.44)+.19*cos(z*1.3-x*.4))*min(rise,7)
    +(.27+.06*sin(x*.64+z*.23)+.04*cos(z*.76-x*.5))*min(max(0,z-9.3),7)
  const water=height(-7,z)-.1*ramp(7,7.25,z)
  return blend(y+hill,water,ramp(.15,-.04,bank))
}

export function createLandscape() {
  const scene=new Group()
  const earth=new Layer(), objects=new Layer(), meadow=new Layer()
  let seed=21745
  const rand=(a,b)=>blend(a,b,(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const frame=new Matrix4(), size=new Vector3()
  function stamp(name,x,y,z,w,h,d,color,angle=rand(0,2*PI),layer=objects) {
    frame.makeRotationY(angle).scale(size.set(w,h,d)).setPosition(x,y,z)
    layer.stamp(model(name),frame,color)
  }

  // Paint soil, ruts, worn paths and water on one continuous surface. A
  // coarser grid outside the village keeps a wide camera inside the valley.
  const moss=tint(0x336b53), grass=tint(0xbaca61), clay=tint(0xbc8050)
  const dust=tint(0xe8c38b), gravel=tint(0xb0a588), stone=tint(0x626963)
  const deep=tint(0x16667f), clear=tint(0x4abfb6), ford=tint(0x95d1b7)
  function vertex(x,z) {
    const bank=river(x,z), path=road(x,z), track=trail(x,z)
    const stripes=.5+.24*sin(x*.84-z*1.23)+.2*cos(x*1.52+z*.77)+.12*sin(2*x+3*z)
    const field=moss.clone().lerp(grass,clamp(stripes+.14-.31*ramp(4,8,z)))
    field.lerp(moss,ramp(10,14,z)).multiplyScalar(1-.48*ramp(11,17,z))
    const crags=max(-z-8,3.6-abs(z)-max(0,x-4)*1.7)
    field.lerp(stone,ramp(0,1.5,crags)*ramp(.68,1.23,track))
    const doors=hypot(min(abs(x-3),abs(x-6),z>0?abs(x-1):99),max(0,5-abs(z),abs(z)-6.3))
    const way=min(path-.91+.16*sin(x*1.6-z),track-.53,yard(x,z),doors-.46)
    const edge=way+.12*sin(z*5.2+x*4)+.08*cos(x*8-z*7)
    field.lerp(clay,ramp(.32,-.02,edge))
    field.lerp(dust,ramp(.08,-.24,edge)*(.72+.26*stripes))
    field.lerp(clay,.44*ramp(.17,0,abs(path-.42))*ramp(-.1,.7,yard(x,z)))
    field.lerp(gravel,ramp(.57,.05,bank))
    if(bank<.1) {
      const water=deep.clone().lerp(clear,clamp(.78+stripes*.38+bank*.78))
      water.lerp(ford,.75*ramp(1.3,.57,path))
      field.lerp(water,ramp(.08,-.13,bank))
    }
    return {p:[x,groundY(x,z),z],color:field.multiplyScalar(rand(.93,1.06))}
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
    stamp(shape,x,groundY(x,z)-h*.11,z,r,h,r*rand(.55,.95),tint(color,rand(.78,1.18)))
    if(r>.24) footprint(x,z,r*1.6)
  }

  // Behind the pass the tall ridge gives way to a lower broken shelf.
  for(let i=0;i<10;i++) {
    const x=-35+i*7
    stamp('peaks-spur-'+i%5,x,9,-20,7,9,10,tint(0xe7eeff),0)
  }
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
      const turf=tint(i%3?0x8d9f57:0xa1ad5f,gain)
      objects.tri(a[0],b[0],a[1],slate)
      objects.tri(a[1],b[0],b[1],slate,slate,face)
      objects.quad(a[1],b[1],b[2],a[2],tint(0xab9987,gain))
      objects.tri(a[2],b[2],a[3],face,slate,face)
      objects.tri(a[3],b[2],b[3],face)
      objects.quad(a[3],b[3],b[4],a[4],tint(0xada892,gain))
      objects.quad(a[4],b[4],b[5],a[5],turf)
      objects.tri(a[5],b[5],[cx,top,cz],turf,turf,tint(0x394e34))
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
  for(const z of [-3.14,3.14]) for(const side of [-1,1]) {
    const x=trailX(z)+side*.84,y=groundY(x,z)
    objects.box(x,y+.27,z,.24,.62,.24,0,tint(0xbcb094))
    objects.box(x,y+.48,z,.25,.085,.25,0,tint(0x9d462d))
    objects.box(x,y+.63,z,.32,.11,.32,0,tint(0xe0cda6))
  }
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

  // Crops drying above the keep, firewood and the well on the river side.
  for(const [name,x,z,r,angle] of [
    ['woodpile',8.69,-6.58,1.34,.12],['basket',7.91,-6.65,1.11,0],
    ['well',10.98,5.84,1.41,0],['ewer',10.4,6.12,1.47,.53],['basket',11.61,6.26,1.21,.38],
    ['woodpile',-3.78,-7.25,1.62,1.4],['woodpile',-3.01,-7.3,1.14,1.45],
  ]) {
    stamp('aul-'+name,x,groundY(x,z)-.035,z,r,r,r,null,angle)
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
  // Only the leading triangles of the meadow buffer move. Cache the
  // endpoints in advance so no terrain queries are needed during play.
  const foam=[]
  function ripple(x,y,z,dx,dy,dz,w,color) {
    const a=Math.atan2(dz,dx)
    const offset=meadow.offset
    meadow.tri([x-dx,y-dy,z-dz],[x+dx,y+dy,z+dz],[x+w*sin(a),y,z-w*cos(a)],color)
    foam.push({offset,x,y,z,speed:rand(.58,1.3),phase:rand(0,1)})
  }
  // Narrow cascade from the ledge into the spring pool.
  for(let i=0;i<11;i++) {
    const x=-7.55+.088*i, y=rand(1.81,2.1), z=rand(.38,.57)
    const blue=tint(i%3?0x54b8bf:0x9aded1,rand(.8,1.19))
    const width=rand(.09,.16)
    const edge=(x,y,z)=>[[x,y,z],[x+width,y,z]]
    const [a,b]=edge(x,2.11,-.52), [c,d]=edge(x,y,z)
    const end=1.86+.15*sin(i*1.72)
    const [e,f]=edge(x-.04,groundY(x,end)+.21,end)
    const [g,h]=edge(x+.12,groundY(x,2.68)-.053,2.68)
    meadow.quad(a,c,d,b,blue)
    meadow.quad(c,e,f,d,blue)
    const splash=tint(0xb9f0e2)
    meadow.tri(e,g,f,blue,splash,blue)
    meadow.tri(g,h,f,splash,splash,blue)
    ripple(x+.04,(y+e[1])*.5,(z+e[2])*.5+.057,-.01,-.46,.49,.04,tint(0xe4faf4))
  }
  for(let i=0;i<42;i++) {
    const x=rand(-7.59,-6.27),z=rand(2.06,2.68)
    const r=rand(.09,.24), y=groundY(x,z)
    stamp('shale-grit',x,y,z,r,rand(.03,.13),r,tint(i%3?0x7bd2cd:0xdbf8f2))
    ripple(x,y+.09,z,.04,-.075,.23,.09,tint(0xe1fbfc))
  }
  for(let i=0;i<760;i++) {
    const x=rand(-8.6,18),z=rand(1.87,10)
    const bank=river(x,z)
    if(abs(bank)<.18 && abs(z-5)>1.8 && (x<-.29||x>7.38||z>7.43)) {
      rock(x,z,rand(.1,.45),rand(.07,.37),0x94a29d)
      if(i%3===0) stamp('woods-scrub',x,groundY(x,z),z,.44,.47,.36,tint(0xb5ff95))
    }
    if(bank>-.26) continue
    const angle=x>=-3.7?Math.atan(millrace(x+.5)-millrace(x-.5)):z<5?PI/2:Math.atan2(-3.7-x,z-5)
    const length=rand(.14,.41),dx=cos(angle)*length,dz=sin(angle)*length
    const dy=(groundY(x+dx,z+dz)-groundY(x-dx,z-dz))*.5
    ripple(x,groundY(x,z)+.027,z,dx,dy,dz,rand(.03,.08),tint(i%3?0xa9e4dc:0xe0fffc))
  }

  // Worn stone paving in front of the keep and loose gravel at the verge.
  function slab(x,z,w,d) {
    const dx=(height(x+.2,z)-height(x-.2,z))/.4
    const dz=(height(x,z+.2)-height(x,z-.2))/.4
    frame.makeShear(dx,0,0,0,0,dz).scale(size.set(w,.027,d)).setPosition(x,groundY(x,z),z)
    objects.stamp(model('chalk-shelf'),frame,tint(0xdac39d,rand(.81,1.16)))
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
    stamp('chalk-shelf',x,groundY(x,-5.64),-5.64,.27,.078,1.49,tint(0x926538),0)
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
  for(let z=-30;z<=26;z+=abs(z)>10?.85:.2) {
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
      earth.tri(a.p,b.p,c.p,a.color,b.color,c.color)
      earth.tri(b.p,v.p,c.p,b.color,v.color,c.color)
    }
    last=row
  }
  const surface=new MeshLambertMaterial({vertexColors:true})
  earth.mesh(scene,surface,false)
  objects.mesh(scene,surface)
  const blades=meadow.mesh(scene,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),false)
  const {position}=blades.geometry.attributes
  const end=foam.at(-1).offset+9
  const rest=position.array.slice(0,end)
  scene.userData.update=time=>{
    for(const {offset,x,y,z,speed,phase} of foam) {
      const t=(time*speed+phase)%1
      const length=sin(t*PI)*.84
      for(let j=0;j<3;j++) {
        const k=offset+j,centre=j===0?x:j===1?y:z
        const u=(t-.5)*(rest[k+3]-rest[k])*.81
        for(let i=k;i<=k+6;i+=3) position.array[i]=centre+u+(rest[i]-centre)*length
      }
    }
    position.clearUpdateRanges()
    position.addUpdateRange(0,end)
    position.needsUpdate=true
  }
  scene.userData.update(0)
  return scene
}
