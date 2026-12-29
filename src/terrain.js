import * as T from 'three'
import {model} from './models.js'
import { tributary } from './passes/basin.js'

const { sin, cos, abs, sqrt, min, max, floor, PI } = Math
const tau = PI * 2
export const clamp = (x, a=0, b=1)=>max(a,min(b,x))
export const blend = (a,b,t)=>a+(b-a)*t
export const ramp = (low,high,t)=>clamp((t-low)/(high-low))
export const tint = (color,k=1)=>new T.Color(color).multiplyScalar(k)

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
export class Layer {
  constructor(textured=false, painted=false) {
    this.positions=new Float32Array(2048*9)
    this.colors=new Float32Array(this.positions.length)
    this.uv=textured?new Float32Array(2048*6):null
    this.strata=painted?new Float32Array(this.positions.length):null
    this.offset=0
  }
  vertex(p,c) {
    const i=this.offset
    this.positions[i]=p[0]
    this.positions[i+1]=p[1]
    this.positions[i+2]=p[2]
    c.toArray(this.colors,i)
    if(this.uv){
      if(this.strata) {
        this.strata[i]=p[3]??4
        this.strata[i+1]=p[4]??0
        this.strata[i+2]=p[5]??1
      }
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
      if(this.strata) this.strata=grow(this.strata)
    }
    this.vertex(a,ac)
    this.vertex(b,bc)
    this.vertex(c,cc)
  }
  quad(a,b,c,d,color) {
    this.tri(a,b,d,color)
    this.tri(b,c,d,color)
  }
  // Flatten a Blender part into the existing map batch, including vertex paint.
  stamp(geometry,matrix,tone,wind=false) {
    const {position,color}=geometry.attributes
    const m=matrix.elements, v=new T.Vector3(), rgb=new T.Color(), p=[]
    while(this.offset+position.count*3>this.positions.length){
      this.positions=grow(this.positions)
      this.colors=grow(this.colors)
      if(this.uv)this.uv=grow(this.uv)
      if(this.strata)this.strata=grow(this.strata)
    }
    const flip=matrix.determinant()<0
    for(let i=0;i<position.count;i++){
      const j=flip?i+2-2*(i%3):i
      v.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(p)
      if(wind){
        p[3]=m[12]
        p[4]=m[14]
        p[5]=position.getY(j)**2*m[5]
      }
      rgb.fromBufferAttribute(color,j)
      if(tone)rgb.multiply(tone)
      this.vertex(p,rgb)
    }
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
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(this.positions.slice(0,this.offset),3))
    g.setAttribute('color',new T.BufferAttribute(this.colors.slice(0,this.offset),3))
    if(this.strata) g.setAttribute('strata',new T.BufferAttribute(this.strata.slice(0,this.offset),3))
    if(this.uv) g.setAttribute('uv',new T.BufferAttribute(this.uv.slice(0,this.offset/3*2),2))
    g.setAttribute('normal',new T.BufferAttribute(this.flatNormals(),3))
    this.positions=this.colors=this.uv=this.strata=null
    return g
  }
  mesh(parent, material, cast=true) {
    const obj = new T.Mesh(this.geometry(),material)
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

export function trackDistance(roads,extend=false) {
  const size=60, grid=Array.from({ length:size*size },()=>[])
  for (const path of roads) {
    // The road mesh runs for eight units beyond its spawn point. Keep the
    // mouth of the pass on that same surface as it leaves the camera frame.
    const {samples}=path,first=path.at(0)
    for(let i=extend?-96:0;i<samples.length;i+=3) {
      const p=i>=0?samples[i]:{x:first.x+i/12*sin(first.yaw),z:first.z+i/12*cos(first.yaw)}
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

export function riverProfile(river,index,painted) {
  // The river flows monotonically along Z. Start at the nearest grid cell
  // instead of searching hundreds of samples for every foam streak.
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
  const passes=painted&&index===1
  const width=z=>1.15+.22*sin(.74*z)+.115*sin(2.4*z)+.3*ramp(-5,9,z)
    +(passes?.3*ramp(6.7,10.6,z):painted?.178*ramp(-4.3,-1.7,z)+.13*ramp(6.7,10.6,z):0)
  const shore=(x,z)=>abs(x-rx(z))-width(z)
  const bank=passes?(x,z)=>min(shore(x,z),tributary(x,z)):shore
  return {rx,width,bank}
}

// Use the very same cross sections for the road mesh and the walkable deck.
export function* roadSections(path,bank) {
  const length=path.length+8, n=Math.ceil(length*3.65), first=path.at(0)
  for(let i=0;i<=n;i++) {
    const s=length*i/n-8
    const {x,z,yaw}=s<0?{x:first.x+s*sin(first.yaw),z:first.z+s*cos(first.yaw),yaw:first.yaw}:path.at(s)
    yield {x,z,yaw,s,i,step:length/n,deck:bank(x,z)<.67}
  }
}

// Both versions use the campaign’s actual roads, river and build sites.
// Argun widens the water downstream and makes room for a second ridge.
export function terrain(battle,painted=false) {
  const {map, pads, roads, index}=battle
  const [vx,vz]=map.village
  const passes=painted&&index===1,stand=painted&&index===2
  const {rx,width,bank}=battle.water
  const roadDistance=trackDistance(roads,painted)
  const vd=(x,z)=>max(abs(x-vx)-3.25,abs(z-vz)-2.85)
  const padDist=(x,z)=>{
    let d=100
    for(const p of pads) d=min(d,(x-p.x)**2+(z-p.z)**2)
    return sqrt(d)
  }
  const height=(x,z,b=bank(x,z),trail=roadDistance(x,z))=>{
    const pad=padDist(x,z)
    const open=clamp(min((trail-1.08)*.64,(pad-1.21)*.72,vd(x,z)*.8))
    // A flat stone shelf supports the westernmost build site above the bend.
    const toe=passes||stand?ramp(1.27,1.81,pad):1
    const riverBed=-1.52*clamp((.55-b)/1.07)*toe
    const crags = .58+.25*sin(x*1.63+z*.55)+.15*cos(z*1.35-x*.45)+.1*sin(x*3.1+z*.35)
    const back=-z-8.4+.68*sin(x*.72)+.87*sin(x*.35+index)
    const peak=3.1+1.9*sin(x*.8+index)+.9*cos(x*1.6)+.52*cos(x*3.1)
    const ridge=min(back*(.73+crags*.5),peak+1.5-abs(z+13.1)*.92)
    const far=-z-16.7+1.28*sin(x*.96+z*.55)
    // In portrait the camera looks in from beyond the village. Keep the
    // out-of-bounds slope below that sightline, including the mirrored map.
    const side=abs(x)-16+.9*sin(z)
    const flank=!painted&&x*vx>0 ? min(side,1.8+.24*max(0,abs(x)-18)) : side
    const rim=max(flank,(z-9.6+cos(x*.64))*(painted?.18:.49))
    const shoulder=ramp(1.48,4.24,trail)
    const gate=ramp(13.6,17.4,abs(x))*ramp(9.8,7.6,abs(z))
    const limit=.52*(trail-1.4)+14*(1-gate)
    // Drop the outer slopes towards the next ridge beyond the playable area.
    const spur=(passes||stand)&&abs(x)>18
      ? 1.4+3.1*crags+min(4.2,abs(z)*.29)+1.55*sin(z*.62+x*.41)
      : limit
    const edge=min(rim*(.93+crags*.6)*shoulder,limit,spur)
    const cliff=painted?max(0,ridge*.64,far*.24,edge):max(0,ridge,far*1.2,rim*(.93+crags*.6))
    const ridges=.5+.24*sin(x*.67+z*.34)+.18*cos(z*.97-x*.42)+.085*cos(x*2+z*2.35)
    const turf=(.26+ridges**2*.88)*ramp(1.05,3.8,trail)
    return riverBed + open * (turf+cliff)*ramp(.15,2.4,b)
  }

  const ground=new Layer(true,painted), details=new Layer(), stones=painted?new Layer():details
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
  for(const pad of pads) ao(pad.x,pad.z,painted?1.62:1.96,painted?.17:.79)
  const green=tint([painted?'#b3b868':'#a0bd58',passes?'#96a657':'#acb556',stand?'#b8b865':'#c6b356'][index])
  const soil=tint([painted?'#587347':'#518044',passes?'#30534a':'#517848',stand?'#3c6551':'#727d42'][index])
  const sand=tint(painted?'#ce9e60':'#dac272'), bankColor=tint('#474f51'), snowColor=tint('#f1f8ff')
  const shade=tint(painted?'#354759':'#5b6b74'), sun=tint(painted?'#686867':'#959185'), stone=new T.Color()
  const vertex=(x,z)=>{
    const b=bank(x,z), d=roadDistance(x,z)
    const y=height(x,z,b,d)
    const n=.4+.2*cos(x*1.1+z*.83)+.18*sin(z*1.2-x*.77)+.12*sin(x*3.2+z)+range(-.17,.17)
    const meadow=soil.clone().lerp(green,clamp(n+(painted?.19:.32)))
    meadow.lerp(sand,clamp(1.32-d*.53+n*.36)*.76)
    stone.copy(shade).lerp(sun,clamp(n+.1))
    meadow.lerp(stone,clamp(max(ramp(.92,1.9,y),ramp(.86,.06,b))))
    meadow.lerp(bankColor,ramp(.3,-.6,b)*.72)
    const snow = ramp(2.42,3.32,y + (index===1?1.13:0) + .48*sin(x*1.84+z)+.36*cos(x*2.4+z*.55)+range(-.5,.5))*ramp(-6,-11,z)
    if(!painted && snow>0){
      // Expose the steep rock faces. Keep snow on ledges and broad shoulders.
      const dx=height(x+stride,z,b,d)-y, dz=height(x,z+stride,b,d)-y
      const slope=Math.hypot(dx,dz)/stride
      meadow.lerp(shade,snow*.62)
      meadow.lerp(snowColor,snow*ramp(1.86,.57,slope))
    }else if(painted)meadow.lerp(snowColor,snow*.034)
    if(painted)meadow.lerp(shade,ramp(-9,-16,z)*.75)
    return {p:[x,y,z,max(ramp(.71,1.81,y),ramp(.93,.22,b)),d,b],c:meadow.multiplyScalar(range(.95,1.055))}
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

  // The wide, tilted finale lens sees beyond the edge of the playable
  // grid in a phone screenshot. Stitch a coarser apron to its last row.
  if(stand){
    const keep=seed
    for(let i=1;i<=21;i++){
      const row=[]
      for(let j=0;j<prev.length;j++){
        const x=-32+j*stride
        const v=vertex(x*(1+i*.034),22.98+i*.78)
        row.push(v)
        if(!j)continue
        const a=prev[j-1],b=row[j-1],c=prev[j]
        ground.tri(a.p,b.p,c.p,a.c,b.c,c.c)
        ground.tri(b.p,v.p,c.p,b.c,v.c,c.c)
      }
      prev=row
    }
    seed=keep
  }

  const stoneFrame=new T.Matrix4()
  const bankStone=model('shale-bank'),riverStone=model('shale-river'),grit=model('shale-grit')
  function rock(x,y,z,size,hue,layer=stones) {
    const n=5+floor(rnd()*3), r=range(.72,1.05)*size, h=range(.58,1.28)*size
    const rot=rnd()*tau
    // Preserve the campaign's seeded scatter for all following trees and paths.
    for(let i=0;i<2*n;i++)rnd()
    const c=cos(rot),s=sin(rot),d=size*.87
    stoneFrame.set(r*c,0,d*s,x, 0,h,0,y, -r*s,0,d*c,z, 0,0,0,1)
    const shape=size<(painted?.095:.29)?grit:n===7?riverStone:bankStone
    layer.stamp(shape,stoneFrame,hue)
    return h
  }

  return {
    ground,details,stones,surface,columns:prev.length-1,stride,
    rx,width,bank,roadDistance,padDist,vd,height,ao,rock,range,rnd,
    get seed(){return seed}, set seed(n){seed=n},
  }
}

export function animateStream({scene,foam,rocks,posts,waterY,riverTime,index},{range,rx,width}) {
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
      // Near a bank the ford has no space for a second filament. Route the
      // whole current inboard so clamping at the rocks cannot cross a post.
      const narrow=index===1&&abs(post.u)>.55
      const side=narrow?-Math.sign(post.u):u<post.u?-1:1
      const push=max(0,.23-(index===1?1:.6)*side*(x-post.x))
      x+=side*push*(1-(dz/.84)**2)**2
    }
    return clamp(x,left,right)
  }
  let streamTime
  function stream(t) {
    if(t===streamTime) return
    streamTime=t
    if(riverTime)riverTime.value=t
    for(let i=0;i<streaks.length;i++) {
      const [u,base,len]=streaks[i]
      const z=((base+19+t*1.55)%34)-19
      // The stream tangent gives the rotated Z axis directly, without Euler angles.
      const bend=index===0 ? ramp(4,3,abs(z+6))
        : index>0&&riverTime ? ramp(4.5,3.55,abs(abs(z)-5.9)) : 0
      const x=rx(z)+u*(width(z)-.12)
      let slope=(rx(z+.1)-rx(z-.1))*5
      if(bend) slope=blend(slope,(current(u,z+.1)-current(u,z-.1))*5,bend)
      const c=1/sqrt(1+slope*slope), s=slope*c
      const w=riverTime?.032+.014*sin(t*4+i):.036+.013*sin(t*4+i)
      const length=len*(riverTime?.79+.31*cos(z*6+i):1+.35*cos(z*6+i))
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
  return stream
}
