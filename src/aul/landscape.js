import { Group, Matrix4, MeshLambertMaterial, Vector3, DoubleSide } from 'three'
import { Layer, blend, clamp, ramp, tint } from '../terrain.js'
import { model } from '../models.js'
import { createSites, height, trailX } from './map.js'

const { abs, sin, cos, hypot, min, max, PI } = Math

// A quarter bend joins the shallows on the road to the millrace.
function river(x,z) {
  if(x >= -3.7) return abs(z-8.3-.17*sin((x-1)*.92))-1.25
  if(z < 5) return hypot(x+7,min(0,z-2.25))-1.25
  return abs(hypot(x+3.7,z-5)-3.3)-1.25
}

function road(x,z) {
  const u=clamp(((x-5)*3+(5-abs(z))*5)/34)
  return min(hypot(max(0,x-5),abs(z)-5),hypot(x-5-3*u,abs(z)-5+5*u))
}

function trail(x,z) {
  return hypot(x-trailX(clamp(z,-4,4)),max(0,abs(z)-4))
}

function yard(x,z) {
  return hypot((x-9.4)*.79,z)-2.08
}

// The entire rideable surface, including the ford, follows the simulation.
function groundY(x,z) {
  const y=height(x,clamp(z,-7,7))
  const bank=river(x,z)
  const rise=max(0,-z-7,x-12.5,z-9.3)
  const hill=(.29+.12*sin(x*.93+z*.44)+.12*cos(z*1.3-x*.4))*min(rise,7)
  const water=blend(y,-.37,ramp(6.6,7.15,z))
  return blend(water,y+hill,ramp(-.16,.52,bank))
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
  const moss=tint(0x648451), grass=tint(0xb9c66c), clay=tint(0xc89158)
  const dust=tint(0xeac385), gravel=tint(0xb6ab82), stone=tint(0x777e70)
  const deep=tint(0x268899), clear=tint(0x6dccbf), ford=tint(0x95c6b3)
  function vertex(x,z) {
    const bank=river(x,z), path=road(x,z), track=trail(x,z)
    const stripes=.49+.17*sin(x*.9-z*1.6)+.19*cos(x*1.42+z*.76)+.09*sin(3*x+4*z)
    const field=moss.clone().lerp(grass,clamp(stripes+.13))
    const crags=max(-z-8,3.8-abs(z)-max(0,x-4)*1.8)
    field.lerp(stone,ramp(0,1.9,crags)*ramp(.68,1.56,track))
    const doors=hypot(min(abs(x-3),abs(x-6),z>0?abs(x-1):99),max(0,5-abs(z),abs(z)-6.3))
    const way=min(path-.86,track-.48,yard(x,z),doors-.4)
    const edge=way+.12*sin(z*5.2+x*4)+.05*cos(x*8-z*7)
    field.lerp(clay,ramp(.48,-.08,edge))
    field.lerp(dust,ramp(.07,-.24,edge)*(.78+.18*stripes))
    field.lerp(clay,.25*ramp(.19,0,abs(path-.39))*ramp(-.1,.7,yard(x,z)))
    field.lerp(gravel,ramp(.57,.05,bank))
    if(bank<.1) {
      const water=deep.clone().lerp(clear,clamp(.8+stripes*.26+bank*.55))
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
  for(let x=-28;x<28;x+=rand(.65,1.59)) {
    const z=rand(-12.2,-10.5)
    rock(x,z,rand(.9,2.1),rand(1.28,3.7))
    rock(x,rand(-9.9,-8.4),rand(.38,1.08),rand(.35,1.26),0xb7af97)
  }
  for(let i=0;i<200;i++) {
    const x=rand(-22,5),z=rand(-3.3,3.3),r=rand(.27,1.08)
    if(abs(z)+r>3.74 || trail(x,z)<.88+r || x+r>4.9 || (z>1.3&&river(x,z)<r)) continue
    if(i%5===0) {
      stamp('woods-orchard',x,groundY(x,z)-r*.26,z,2.1*r,r,2.1*r,tint(0x9ae6bf))
      footprint(x,z,r)
    } else rock(x,z,r,min(r*rand(.85,2.15),1.52+.22*z),i%3?0xa9a494:0x959b98)
  }
  // The pointed end of the ridge separates the paths into the courtyard.
  for(let i=-4;i<=4;i++) {
    const z=i*.69,x=5.86-abs(z)*.54
    const radius=.68-.065*abs(i)
    stamp('slate-blade',x,groundY(x,z),z,radius,1.27*radius,.65,tint(0xa6a592),.37*Math.sign(z))
    footprint(x,z,radius*1.7)
  }

  // Rounded orchard crowns close to the paths, dark conifers further out.
  function tree(x,z,h,walnut) {
    const shape=walnut?(rand(0,1)<.13?'woods-maple':'woods-orchard')
      :(rand(0,1)<.52?'woods-fir':'woods-spruce')
    const width=h*rand(1.02,1.35)
    const paint=tint(walnut?0xcbffdc:0xf0ffff,rand(.8,1.27))
    stamp(shape,x,groundY(x,z)-.06,z,width,h,width,paint)
    footprint(x,z,width*.49)
  }
  for(let i=0;i<105;i++) {
    const x=rand(-24,24),z=rand(-10.6,-7.65)
    tree(x,z,rand(1.19,3.38),z>-9.1 || (x>-6&&x<6))
  }
  for(let i=0;i<95;i++) {
    const x=rand(-22,23),z=rand(10.3,15)
    tree(x,z,rand(1.05,2.73),x<5&&z<11.7)
  }
  for(let i=0;i<44;i++) {
    tree(rand(13.5,20),rand(-8,6),rand(1.47,3.3),i%4!==0)
  }
  tree(4.53,.1,2.38,true)
  tree(4.16,1.05,1.49,true)

  // Two matching pairs mark the only crossing of the rocky strip.
  for(const z of [-3.76,3.76]) for(const side of [-1,1]) {
    const x=trailX(z)+side*.84,y=groundY(x,z)
    objects.box(x,y+.27,z,.24,.62,.24,0,tint(0xbcb094))
    objects.box(x,y+.48,z,.25,.085,.25,0,tint(0x9d462d))
    objects.box(x,y+.63,z,.32,.11,.32,0,tint(0xe0cda6))
  }
  function fence(x,z,count) {
    const y=groundY(x,z)
    for(let i=0;i<=count;i++) {
      const u=x+i*.7
      objects.box(u,y+.19,z,.09,rand(.49,.57),.09,0,tint(0x78492d))
      if(i) for(const dy of [.14,.33])
        objects.box(u-.35,y+dy,z+.03,.73,.079,.06,0,tint(0xac7442))
    }
  }
  fence(-7.3,-7.08,6)
  fence(-.5,-7.08,4)
  fence(7.5,-7.08,5)
  fence(10.3,4.7,4)

  // Low flattened stepping stones and broken glints along the current.
  for(let i=0;i<39;i++) {
    const x=rand(-8.24,-5.78),z=rand(4.09,5.91)
    rock(x,z,rand(.063,.21),rand(.016,.052),0xd6c6a9)
  }
  for(let i=0;i<1200;i++) {
    const x=rand(-8.5,23),z=rand(1,10)
    const bank=river(x,z)
    if(abs(bank)<.19 && abs(z-5)>1.65 && hypot(x-1,z-7.3)>1)
      rock(x,z,rand(.09,.39),rand(.09,.28),0xadb3a6)
    if(bank>-.15) continue
    const angle=x>=-3.7?0:z<5?PI/2:Math.atan2(-3.7-x,z-5)
    const length=rand(.09,.35),dx=cos(angle)*length,dz=sin(angle)*length
    const point=(u,v)=>[u,groundY(u,v)+.021,v]
    meadow.tri(point(x-dx,z-dz),point(x+dx,z+dz),point(x+.04*sin(angle),z-.04*cos(angle)),
      tint(i%3?0xa9e4dc:0xe0fffc))
  }

  // Worn stone paving in front of the keep and loose gravel at the verge.
  for(let i=0;i<750;i++) {
    const x=rand(-14,12),z=rand(-6,6)
    if(river(x,z)<.06) continue
    if(yard(x,z)<-.15) {
      const r=rand(.14,.36)
      frame.makeShear(0,0,0,0,height(x,z+1)-height(x,z),0)
      frame.scale(size.set(r,.012,r*.72)).setPosition(x,groundY(x,z),z)
      objects.stamp(model('chalk-shelf'),frame,tint(0xdac39d,rand(.84,1.13)))
    } else if(abs(road(x,z)-.94)<.18 || abs(trail(x,z)-.55)<.13) {
      for(let j=0;j<3;j++)
        rock(x+rand(-.19,.19),z+rand(-.15,.15),rand(.03,.095),rand(.014,.047),0xd6c092)
    }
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
  let last=[]
  for(let z=-30;z<=26;z+=abs(z)>10?.59:.2) {
    const row=[]
    for(let x=-42;x<=42;x+=abs(x)>14?.65:.2) {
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
  meadow.mesh(scene,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}),false)
  return scene
}
