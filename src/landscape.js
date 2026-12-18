import * as T from 'three'
import { route, dist } from './battle.js'
import { createVillage } from './village.js'

const { sin, cos, abs, sqrt, min, max, floor, PI } = Math
const tau = PI * 2
const clamp = (x, a=0, b=1)=>max(a,min(b,x))
const blend = (a,b,t)=>a+(b-a)*t
const ramp = (low,high,t)=>clamp((t-low)/(high-low))
const tint = (color,k=1)=>new T.Color(color).multiplyScalar(k)

const nextSeed=seed=>(Math.imul(1664525,seed)+1013904223)>>>0

function noiseTexture(ctx,seed) {
  // Keep the 2.36 million random steps local, then continue the map's sequence.
  const noise=ctx.createImageData(1536,1536)
  const data=noise.data
  for(let i=0; i<data.length; i+=4) {
    seed=nextSeed(seed)
    data[i]=213+42*(seed/4294967296)
    data[i+1]=data[i+2]=data[i]
    data[i+3]=255
  }
  ctx.putImageData(noise,0,0)
  return seed
}

// Static scenery is baked into a few meshes with flat normals and per-vertex shading.
class Layer {
  constructor(textured=false) {
    this.positions=new Float32Array(2048*9)
    this.colors=new Float32Array(this.positions.length)
    this.uv=textured?new Float32Array(2048*6):null
    this.offset=0
  }
  vertex(p,c) {
    const i=this.offset
    this.positions[i]=p[0]
    this.positions[i+1]=p[1]
    this.positions[i+2]=p[2]
    c.toArray(this.colors,i)
    if(this.uv){
      const j=i/3*2
      this.uv[j]=p[0]/52+.5
      this.uv[j+1]=.5-p[2]/52
    }
    this.offset+=3
  }
  tri(a,b,c,ac,bc=ac,cc=ac) {
    if(this.offset===this.positions.length){
      this.positions=grow(this.positions)
      this.colors=grow(this.colors)
      if(this.uv) this.uv=grow(this.uv)
    }
    this.vertex(a,ac)
    this.vertex(b,bc)
    this.vertex(c,cc)
  }
  quad(a,b,c,d,color) {
    this.tri(a,b,d,color)
    this.tri(b,c,d,color)
  }
  box(x,y,z,w,h,d,angle,color) {
    const s=sin(angle), c=cos(angle)
    const p=(u,v,l)=>[x+u*w*c+l*d*s,y+v*h,z-u*w*s+l*d*c]
    const ring=v=>[p(-.5,v,-.5),p(-.5,v,.5),p(.5,v,.5),p(.5,v,-.5)]
    const a=ring(-.5), b=ring(.5)
    this.quad(...b,color)
    for (let i=0;i<4;i++) {
      const j=(i+1)%4
      this.quad(a[i],a[j],b[j],b[i],color)
    }
  }
  flatNormals() {
    // Non-indexed faces share one normal across all three vertices.
    // Match Three.js's Float32 rounding before normalizing the cross product.
    const normals=new Float32Array(this.offset)
    const p=this.positions
    for(let i=0;i<this.offset;i+=9) {
      const ax=p[i]-p[i+3], ay=p[i+1]-p[i+4], az=p[i+2]-p[i+5]
      const cx=p[i+6]-p[i+3], cy=p[i+7]-p[i+4], cz=p[i+8]-p[i+5]
      const x=Math.fround(cy*az-cz*ay)
      const y=Math.fround(cz*ax-cx*az)
      const z=Math.fround(cx*ay-cy*ax)
      const scale=1/(sqrt(x*x+y*y+z*z)||1)
      normals[i]=normals[i+3]=normals[i+6]=x*scale
      normals[i+1]=normals[i+4]=normals[i+7]=y*scale
      normals[i+2]=normals[i+5]=normals[i+8]=z*scale
    }
    return normals
  }
  mesh(parent, material, cast=true) {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(this.positions.slice(0,this.offset),3))
    g.setAttribute('color',new T.BufferAttribute(this.colors.slice(0,this.offset),3))
    if(this.uv) g.setAttribute('uv',new T.BufferAttribute(this.uv.slice(0,this.offset/3*2),2))
    g.setAttribute('normal',new T.BufferAttribute(this.flatNormals(),3))
    this.positions=this.colors=this.uv=null
    const obj = new T.Mesh(g,material)
    obj.receiveShadow = true
    obj.castShadow = cast
    parent.add(obj)
    return obj
  }
}

function grow(buffer){
  const next=new Float32Array(buffer.length*2)
  next.set(buffer)
  return next
}

function trackDistance(roads) {
  const size=60, grid=Array.from({ length:size*size },()=>[])
  for (const {samples} of roads) {
    for(let i=0;i<samples.length;i+=3) {
      const p=samples[i]
      for(let x=floor(p.x)+25;x<=floor(p.x)+35;x++)
        for(let z=floor(p.z)+25;z<=floor(p.z)+35;z++) grid[x+z*size].push(p)
    }
  }
  return (x,z)=>{
    let d=25
    const points=grid[floor(x)+30+(floor(z)+30)*size]
    if(points) for(const p of points) d=min(d,(p.x-x)**2+(p.z-z)**2)
    return sqrt(d)
  }
}

// Follow the bend at the eastern end of the ridge. Adjacent stones share
// cross sections, so the outside of the turn never opens up between them.
function stoneBridge(layer,paving,path,start,end) {
  const at=(u,w,y)=>{
    const {x,z}=path.at(blend(start,end,(u+1)/2),w)
    return [x,y,z]
  }
  const mortar=tint('#696866')
  const limestone=tint('#c6bcaa')
  const block=(a,b,left,right,y,hue)=>{
    const ring=(inset,h)=>[
      at(a+inset,left+inset,h),at(b-inset,left+inset,h),
      at(b-inset,right-inset,h),at(a+inset,right-inset,h),
    ]
    const base=ring(0,.134), top=ring(.012,y)
    const shade=hue.clone().multiplyScalar(.8)
    paving.tri(top[0],top[1],top[2],shade,hue,hue)
    paving.tri(top[0],top[2],top[3],shade,hue,shade)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      layer.quad(base[i],base[j],top[j],top[i],hue)
    }
  }
  for(let i=0;i<10;i++) {
    const a=i/5-1, b=(i+1)/5-1
    const joints=i%2 ? [-.91,-.36,.27,.91] : [-.91,-.65,-.04,.59,.91]
    for(let j=1;j<joints.length;j++) {
      block(a,b,joints[j-1],joints[j],.15,tint('#dfdacd',.94+.16*sin(i*7+j*4)))
    }
    for(const side of [-1,1]) {
      const cap=i===0 || i===9
      block(a,b,side-.09,side+.09,cap?.41:.31,cap?limestone:tint('#bfb7a8',.94+.12*cos(i*4)))
    }
  }

  // The vault rises under the level paving. The outer ends of the wedges
  // fan out towards the banks, with a projecting keystone at the crown.
  const inner=(u,w)=>at(u*.82,w,-.16-1.08*u*u)
  const outer=(u,w)=>at(u,w,.1-.94*u*u)
  for(let i=0;i<11;i++) {
    const a=2*i/11-1, b=2*(i+1)/11-1
    layer.quad(inner(a,-1.04),inner(b,-1.04),inner(b,1.04),inner(a,1.04),mortar)
    for(const side of [-1,1]) {
      const w=side*1.04
      layer.quad(inner(a,w),inner(b,w),at(b,w,.136),at(a,w,.136),mortar)
      const face=(a,b,w)=>[inner(a,w),inner(b,w),outer(b,w),outer(a,w)]
      const base=face(a,b,w)
      const front=face(a+.009,b-.009,side*(i===5?1.18:1.13))
      const hue=i===5?tint('#f1d395'):tint('#cfc4af',.84+.23*sin(i*4))
      layer.quad(...front,hue)
      for(let j=0;j<4;j++) {
        const k=(j+1)%4
        layer.quad(base[j],base[k],front[k],front[j],hue)
      }
    }
  }
}

export function landscape(battle) {
  const {map, pads, roads, index}=battle
  const scene=new T.Group()
  const [vx,vz]=map.village
  // The river flows monotonically along Z. Start at the nearest grid cell
  // instead of searching hundreds of samples for every foam streak.
  const river=route(map.river).samples
  const cells=16, first=floor(river[0].z*cells), segments=[]
  for(let k=first,i=0;k<=river.at(-1).z*cells;k++){
    while(i+2<river.length && river[i+1].z*cells<=k)i++
    segments.push(i)
  }
  const rx=z=>{
    let i=segments[clamp(floor(z*cells)-first,0,segments.length-1)]
    while(i+2<river.length && river[i+1].z<=z)i++
    const a=river[i], b=river[i+1]
    return blend(a.x,b.x,clamp((z-a.z)/(b.z-a.z)))
  }
  const width=z=>1.15+.22*sin(.74*z)+.115*sin(2.4*z)+.3*ramp(-5,9,z)
  const bank=(x,z)=>abs(x-rx(z))-width(z)
  const roadDistance=trackDistance(roads)
  const vd=(x,z)=>max(abs(x-vx)-3.25,abs(z-vz)-2.85)
  const padDist=(x,z)=>{
    let d=100
    for(const p of pads) d=min(d,(x-p.x)**2+(z-p.z)**2)
    return sqrt(d)
  }
  const height=(x,z,b=bank(x,z),trail=roadDistance(x,z))=>{
    const open=clamp(min((trail-1.08)*.64,(padDist(x,z)-1.21)*.72,vd(x,z)*.8))
    const riverBed=-1.52*clamp((.55-b)/1.07)
    const crags = .58+.25*sin(x*1.63+z*.55)+.15*cos(z*1.35-x*.45)+.1*sin(x*3.1+z*.35)
    const back=-z-8.4+.68*sin(x*.72)+.87*sin(x*.35+index)
    const peak=3.1+1.9*sin(x*.8+index)+.9*cos(x*1.6)+.52*cos(x*3.1)
    const ridge=min(back*(.73+crags*.5),peak+1.5-abs(z+13.1)*.92)
    const far=-z-16.7+1.28*sin(x*.96+z*.55)
    const rim=max(abs(x)-16+.9*sin(z),(z-9.6+cos(x*.64))*.49)
    const cliff=max(0,ridge,far*1.2,rim*(.93+crags*.6))
    const ridges=.5+.24*sin(x*.67+z*.34)+.18*cos(z*.97-x*.42)+.085*cos(x*2+z*2.35)
    const turf=(.26+ridges**2*.88)*ramp(1.05,3.8,trail)
    return riverBed + open * (turf+cliff)*ramp(.15,2.4,b)
  }

  const ground=new Layer(true), details=new Layer(), water=new Layer(), trees=new Layer()
  const surface=document.createElement('canvas')
  surface.width=surface.height=1536
  const ctx=surface.getContext('2d')
  let seed=noiseTexture(ctx,1024+index*39)
  const rnd=()=>(seed=nextSeed(seed))/4294967296
  const range=(a,b)=>blend(a,b,rnd())
  ctx.scale(1536/52,1536/52)
  ctx.translate(26,26)
  function ao(x,z,r,a) {
    const g=ctx.createRadialGradient(x,z,0,x,z,r)
    g.addColorStop(0,'rgba(23,38,46,'+a+')')
    g.addColorStop(.52,'rgba(36,49,56,'+a*.48+')')
    g.addColorStop(1,'rgba(28,53,60,0)')
    ctx.fillStyle=g
    ctx.fillRect(x-r,z-r,r*2,r*2)
  }
  ao(vx,vz,5,.88)
  for(const pad of pads) ao(pad.x,pad.z,1.96,.79)
  const green=tint(['#a0bd58','#acb556','#c6b356'][index])
  const soil=tint(['#518044','#517848','#727d42'][index])
  const sand=tint('#dac272'), bankColor=tint('#474f51'), snowColor=tint('#f1f8ff')
  const shade=tint('#5b6b74'), sun=tint('#959185'), stone=new T.Color()
  const vertex=(x,z)=>{
    const b=bank(x,z), d=roadDistance(x,z)
    const y=height(x,z,b,d)
    const n=.4+.2*cos(x*1.1+z*.83)+.18*sin(z*1.2-x*.77)+.12*sin(x*3.2+z)+range(-.17,.17)
    const meadow=soil.clone().lerp(green,clamp(n+.32))
    meadow.lerp(sand,clamp(1.32-d*.53+n*.36)*.76)
    stone.copy(shade).lerp(sun,clamp(n+.1))
    meadow.lerp(stone,clamp(max(ramp(.92,1.9,y),ramp(.86,.06,b))))
    meadow.lerp(bankColor,ramp(.3,-.6,b)*.72)
    const snow = ramp(2.42,3.32,y + (index===1?1.13:0) + .48*sin(x*1.84+z)+.36*cos(x*2.4+z*.55)+range(-.5,.5))*ramp(-6,-11,z)
    meadow.lerp(snowColor,snow)
    return {p:[x,y,z],c:meadow.multiplyScalar(range(.95,1.055))}
  }
  let prev=[]
  const stride=.34
  for(let z=-27;z<=23;z+=stride) {
    const row=[]
    for(let x=-32,i=0;x<=32;x+=stride,i++) {
      const v=vertex(x+range(-.135,.135),z+range(-.135,.135))
      row.push(v)
      if(!prev.length || !i) continue
      const a=prev[i-1],b=row[i-1],c=prev[i]
      ground.tri(a.p,b.p,c.p,a.c,b.c,c.c)
      ground.tri(b.p,v.p,c.p,b.c,v.c,c.c)
    }
    prev=row
  }

  function rock(x,y,z,size,hue,layer=details) {
    const n=5+floor(rnd()*3), r=range(.72,1.05)*size, h=range(.58,1.28)*size
    const rot=rnd()*tau
    const base=[],top=[]
    for(let i=0;i<n;i++) {
      const a=rot+i*tau/n, k=range(.75,1.13)
      const u=sin(a)*r*k, v=cos(a)*size*.87*k
      base.push([x+u,y-.16*size,z+v])
      top.push([x+u*.72,y+h*range(.52,.9),z+v*.65])
    }
    for(let i=0;i<n;i++) {
      const j=(i+1)%n
      layer.quad(base[i],base[j],top[j],top[i],hue)
      layer.tri(top[i],top[j],[x+.09*r,y+h,z],hue)
    }
    return h
  }

  // A rippled stream and bank stones follow an independent winding spline.
  const waterY=-.69
  const rocks=[], posts=[]
  prev=[]
  for(let z=-26;z<22;z+=.42) {
    const row=[]
    for(let i=0;i<=10;i++) {
      const t=i/5-1
      const p=[rx(z)+t*(width(z)+.38),waterY+range(-.025,.025),z+range(-.075,.075)]
      row.push(p)
      if(i && prev.length) {
        const c=tint('#278b9e').lerp(tint('#7ce2d2'),clamp(abs(t)*.77+range(-.26,.19)))
        water.quad(prev[i-1],row[i-1],p,prev[i],c)
      }
    }
    prev=row
    for(const side of [-1,1]) {
      const x=rx(z)+side*(width(z)+range(-.24,.45))
      const r=range(.18,.67)
      let y=height(x,z)-.11
      if(index===1 && roadDistance(x,z)<1.07+r) y=min(y,.1-1.28*r)
      const h=rock(x,y,z,r,tint('#858987',range(.7,1.25)))
      if(index===0 && z>-9 && z<-3 && y+h>waterY) {
        rocks.push({x,z,r:r*blend(.64,1,ramp(0,h,y+h-waterY)),side})
      }
    }
  }
  const foamGeo=new T.PlaneGeometry(1,1)
  foamGeo.rotateX(-PI/2)
  const foam=new T.InstancedMesh(foamGeo,new T.MeshBasicMaterial({color:0xd9ffff,transparent:true,opacity:.73}),350)
  const flake=new T.Matrix4()
  foam.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const streaks=Array.from({length:foam.count},()=>[range(-.95,.95),range(-19,15),range(.055,.48)])
  foam.frustumCulled=false
  scene.add(foam)
  // Keep the side of each post fixed for the whole passage, even where
  // the river turns. Ease back into the original current downstream.
  function current(u,z) {
    const center=rx(z), half=.95*(width(z)-.12)
    let left=center-half, right=center+half
    for(const stone of rocks) {
      const dz=(z-stone.z)/(stone.r*1.6)
      if(abs(dz)>=1) continue
      const weight=(1-dz*dz)**2
      if(stone.side<0) left=max(left,blend(center-half,stone.x+stone.r,weight))
      else right=min(right,blend(center+half,stone.x-stone.r,weight))
    }
    let x=blend(left,right,(u+.95)/1.9)
    for(const post of posts) {
      const dz=z-post.z
      if(abs(dz)>.84) continue
      const side=u<post.u?-1:1
      const push=max(0,.23-.6*side*(x-post.x))
      x+=side*push*(1-(dz/.84)**2)**2
    }
    return clamp(x,left,right)
  }
  let streamTime
  function stream(t) {
    if(t===streamTime) return
    streamTime=t
    for(let i=0;i<streaks.length;i++) {
      const [u,base,len]=streaks[i]
      const z=((base+19+t*1.55)%34)-19
      // The stream tangent gives the rotated Z axis directly, without Euler angles.
      const bend=index===0 ? ramp(4,3,abs(z+6)) : 0
      const x=rx(z)+u*(width(z)-.12)
      let slope=(rx(z+.1)-rx(z-.1))*5
      if(bend) slope=blend(slope,(current(u,z+.1)-current(u,z-.1))*5,bend)
      const c=1/sqrt(1+slope*slope), s=slope*c
      const w=.036+.013*sin(t*4+i), length=len*(1+.35*cos(z*6+i))
      const span=blend(length,min(length,.3),bend)
      flake.set(
        c*w,0,s*span,bend?blend(x,current(u,z),bend):x,
        0,1,0,waterY+.036,
        -s*w,0,c*span,z,
        0,0,0,1)
      foam.setMatrixAt(i,flake)
    }
    foam.instanceMatrix.needsUpdate=true
  }

  function pine(x,y,z,h) {
    const hue=tint(['#2c694c','#3d7450','#28574b','#42784c','#476e3f'][floor(rnd()*5)],range(.76,1.19))
    const r=h*range(.155,.218)
    trees.box(x,y+.22*h,z,r*.26,h*.62,r*.26,0,tint('#62422e'))
    const n=7
    for(let l=0;l<4;l++) {
      const a=l*1.25, start=y+(.19+l*.168)*h
      const width=r*(1-.175*l)
      const ring=[]
      for(let j=0;j<n;j++){
        const angle=a+j*tau/n,w=width*range(.84,1.14)
        ring.push([x+sin(angle)*w,start+h*range(-.045,.04),z+cos(angle)*w])
      }
      const top=[x+.06*r,min(y+h,start+.39*h),z]
      const lit=hue.clone().lerp(tint('#83a747'),l*.052)
      for(let j=0;j<n;j++) {
        const left=ring[j],right=ring[(j+1)%n]
        trees.tri(left,right,top,hue,hue,lit)
        trees.tri(right,left,[x,start+.035*h,z],hue)
      }
    }
  }

  function tree(x,y,z,h) {
    trees.box(x,y+h*.24,z,h*.09,h*.66,h*.085,.25,tint('#61432b'))
    const leaf=tint(index===2 ? '#cf822d':'#92ab3e').lerp(tint('#ecb542'),rnd()*.85)
    for(let i=0;i<5;i++){
      const a=i*2.4
      rock(x+cos(a)*h*.165,y+h*(.38+i*.066),z+sin(a)*h*.17,h*.235,leaf.clone().multiplyScalar(range(.7,1.2)),trees)
    }
  }

  const points=[]
  for(let i=0;i<8500;i++){
    const x=range(-25,25),z=range(-16,16), b=bank(x,z)
    const road=roadDistance(x,z)
    if(road<1.6 || padDist(x,z)<1.9 || vd(x,z)<.34 || b<.62) continue
    const y=height(x,z,b,road)
    if(y>2.65 || z< -12) continue
    const grove=clamp((abs(x)-11)*.19+max(-z-5.3,z-6)*.3+sin(x*1.25+z*.7)*.36)
    if(rnd()>grove*grove*.92+.012) continue
    const h=range(1.48,3.55)*(1-.46*ramp(1.2,3.7,y))*(.62+.38*grove)
    if(road<1.6+h*.54 && roadDistance(x,z-h*.63)<road) continue
    if(points.some(p=>dist(p,{x,z})<.162*(p.h+h))) continue
    if(pads.some(p=>abs(p.x-x)<1.33 && z>p.z && z-p.z<1.12*h+.9)) continue
    points.push({x,z,h})
    ao(x,z,.54*h,.77)
    if(rnd()<.13) tree(x,y-.05,z,h*.84)
    else pine(x,y-.1,z,h)
  }
  for(let i=0;i<880;i++){
    const x=range(-24,24),z=range(-14,14)
    if(roadDistance(x,z)<1.25 || padDist(x,z)<1.43 || vd(x,z)<0 || bank(x,z)<.2) continue
    const y=height(x,z)
    const s=range(.09,.26)+Math.pow(rnd(),3)*min(.97,y*.45+.19)
    if(y>2.13) continue
    rock(x,y-.34*s,z,s,tint('#969582', range(.68,1.35)))
    ao(x,z,s*1.65,.61)
  }

  for(let i=0;i<5200;i++) {
    const x=range(-21,21),z=range(-12,12)
    if(roadDistance(x,z)<1.08 || padDist(x,z)<1.18 || vd(x,z)<-.1 || bank(x,z)<.3) continue
    const y=height(x,z)
    if(y>1.8) continue
    const tint1=tint(rnd()<.5?'#788e37':'#b0be50',range(.74,1.2))
    for(let j=-1;j<2;j++) {
      const a=x+j*.052,h=range(.094,.23)
      details.tri([a-.046,y-.025,z],[a+.044,y-.025,z],[a+j*.081,y+h,z-.04],tint1)
      if(rnd()<.058) details.tri([a-.04,y+h,z],[a+.04,y+h,z],[a,y+h+.09,z-.04],tint(rnd()<.6?'#fff5ce':'#f9b031'))
    }
  }

  const road=new Layer(true)
  const approaches=[]
  const distanceToMain=roads.length>1 ? trackDistance([roads[0]]) : null
  roads.forEach((path,k)=>{
    let last, bridge=false, start
    const masonry=index===1 && k===0
    const end=path.length
    const n=Math.ceil((end+8)*3.65)
    const step=(end+8)/n
    const first=path.at(0)
    for(let i=0;i<=n;i++) {
      const s=(end+8)*i/n-8
      const {x,z,yaw}=s<0?{x:first.x+s*sin(first.yaw),z:first.z+s*cos(first.yaw),yaw:first.yaw}:path.at(s)
      const deck=bank(x,z)<.67
      const sx=cos(yaw),sz=-sin(yaw)
      const u=range(-.06,.06)
      const offsets=[-1.09+u,-.82+u,-.57,-.39,.39,.57,.82-u,1.09-u]
      const p=offsets.map(w=>{
        const px=x+sx*w, pz=z+sz*w
        // Sink the branch's shoulder below the main road, but keep its centre above the other shoulder.
        const lift=k ? clamp((distanceToMain(px,pz)-abs(w))*.012,-.006,.006) : 0
        return [px,.026+lift+min(1,s/end)*.002,pz]
      })
      if(index===1 && (deck || bridge)) {
        // Close both approaches against the last strip of dirt. Dark backing
        // keeps water from showing between planks on the curved ford.
        if(deck!==bridge) {
          const at=deck?s:s-step, sign=deck?1:-1
          const wet=path.at(at), dry=path.at(at-sign*step)
          const overhang=masonry?0:.129
          wet.x-=sign*overhang*sin(wet.yaw)
          wet.z-=sign*overhang*cos(wet.yaw)
          approaches.push({wet,dry,sign})
          const row=deck?last:p
          const edge=w=>[wet.x+w*cos(wet.yaw),.15,wet.z-w*sin(wet.yaw)]
          const lip=[-1.075,-.82,-.57,-.39,.39,.57,.82,1.075].map(edge)
          for(let j=0;j<7;j++) {
            details.quad(row[j],row[j+1],lip[j+1],lip[j],tint(masonry?'#ada495':'#915d37'))
          }
          if(deck) start=s
          else if(masonry) stoneBridge(details,road,path,start,at)
        } else if(!masonry) {
          const edge=v=>[v[0],.134,v[2]]
          details.quad(edge(last[0]),edge(last[7]),edge(p[7]),edge(p[0]),tint('#55331e'))
        }
      }
      if(deck) {
        // Keep the map's seeded colour sequence identical on both routes.
        const wood=tint('#955d32',range(.75,1.22))
        if(!masonry) {
          details.box(x,.06,z,2.15,.18,.258,yaw,wood)
          for(const m of [-1,1]) {
            const ax=x+m*sx,az=z+m*sz
            details.box(ax,-.11,az,.195,.23,.38,yaw,tint('#563721'))
            details.box(ax,.42,az,.088,.091,.33,yaw,tint('#855633'))
            if(i%4===0 || !bridge) {
              const support=index===0 && bank(ax,az)<0
              if(support) posts.push({x:ax,z:az,u:(ax-rx(az))/(width(az)-.12)})
              details.box(ax,support?-.22:.06,az,.16,support?1.68:1.12,.16,yaw,tint('#59361f'))
              details.box(ax,.55,az,.173,.07,.17,yaw,tint('#b7975a'))
            }
          }
        }
      } else {
        if(last && !bridge) {
          for(let j=0;j<7;j++){
            const color=tint(['#b2a25f','#ce9e61','#cf9d60','#e0b779','#ce995a','#d5a467','#ada05d'][j],range(.94,1.05))
            road.quad(last[j],last[j+1],p[j+1],p[j],color)
          }
        }
        // Once the centre lines meet, draw the shared stretch only once.
        if(k && distanceToMain(x,z)<.16) break
        for(let j=0;j<5;j++) {
          const m=range(-1.07,1.07)
          const px=x+m*sx, pz=z+m*sz
          const verge=abs(m)>.77 && (!distanceToMain || roadDistance(px,pz)>.77)
          const r=range(.018,.075)*(verge ? 1.65 : .69)
          rock(px,.027,pz,r,tint(rnd()<.4?'#a57f4d':'#f2cd96',range(.75,1.14)))
        }
      }
      last=p
      bridge=deck
    }
  })

  // Rustic split rail fences alongside the mountain tracks.
  for(const path of roads) for(let d=3.5;d<path.length-3;d+=range(5,9)) {
    const side=rnd()<.5 ? 1.33 : -1.33
    let prev=null
    for(let i=0;i<5;i++) {
      const p=path.at(d+i*.66,side)
      const {x,z}=p
      if(bank(x,z)<.7||padDist(x,z)<1.58||vd(x,z)<0||roadDistance(x,z)<1) break
      const y=height(x,z)
      details.box(x,y+.19,z,.095,.46,.095,p.yaw,tint('#73512d'))
      if(prev) {
        const l=dist(p,prev),a=Math.atan2(x-prev.x,z-prev.z)
        for(const h of [.14,.31]) details.box((x+prev.x)/2,(y+prev.y)/2+h,(z+prev.z)/2,.072,.061,l+.02,a,tint('#91653b'))
      }
      prev={x,y,z}
    }
  }

  const texture=new T.CanvasTexture(surface)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const settings={vertexColors:true,side:T.DoubleSide}
  const landMat=new T.MeshLambertMaterial({...settings,map:texture})
  const solid=new T.MeshLambertMaterial(settings)
  ground.mesh(scene,landMat,false)
  road.mesh(scene,landMat,false)
  trees.mesh(scene,solid)
  details.mesh(scene,solid)
  water.mesh(scene,new T.MeshPhongMaterial({...settings,shininess:30,specular:0x538891}),false)
  const village=createVillage(2+index,index===0)
  village.root.scale.x=Math.sign(vx)
  village.root.position.set(vx,0,vz)
  scene.add(village.root)
  const chimneys=village.chimneys.map(p=>p.clone().multiply(village.root.scale).add(village.root.position))
  function groundY(x,z,b=bank(x,z)) {
    for(const {wet,dry,sign} of approaches) {
      const dx=x-wet.x, dz=z-wet.z
      if(dx*dx+dz*dz>1.3) continue
      const toDeck=-sign*(dx*sin(wet.yaw)+dz*cos(wet.yaw))
      const fromRoad=sign*((x-dry.x)*sin(dry.yaw)+(z-dry.z)*cos(dry.yaw))
      return blend(.04,.15,clamp(fromRoad/(fromRoad+toDeck)))
    }
    return b<.67?.15:.04
  }
  function heroY(x,z) {
    if (padDist(x,z)<1.17) return .26
    const b=bank(x,z), d=roadDistance(x,z)
    if (d<1.08) return groundY(x,z,b)
    return max(waterY+.08,height(x,z,b,d)+.04)
  }
  return {scene, stream, chimneys, heroY, groundY, yard:village.yard}
}
