import * as T from 'three'

const {sin,cos,min,max,sqrt}=Math
const fall=19.6
const tint=group=>group.map(hex=>new T.Color(hex))
const chips={
  earth:tint([0x4c3223,0x90623d,0xb8804f,0x5a4130,0x88847b,0x775944]),
  wood:tint([0x66371d,0xbb6c34,0xebb776,0x7e4525,0xa26232,0xc3894d]),
  stone:tint([0x606166,0xb18959,0x82766c,0x584e45,0xada293,0xcab999]),
  snow:tint([0x91857c,0xe4f6ff,0xdaf0ff,0x8597ab,0xc1ccdb,0x73543f]),
}
const rotation=new T.Euler(),spin=new T.Quaternion(),scale=new T.Vector3(),position=new T.Vector3(),matrix=new T.Matrix4()

// Pick the distance and launch velocity once. Account for the height
// difference at the far end of each arc, including over a bridge rail.
function scatter(land,hit){
  const {x,y,z,t,range,surface}=hit
  const spread=range/1.65
  const wood=surface==='wood',stone=surface==='stone'
  let seed=(x*7541+z*1093+t*873)|0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  return Array.from({length:38},(_,i)=>{
    const angle=i*2.39996+t+rand()*.45
    const weight=rand()
    const size=.013+.063*weight**3+(i%7===0?.021:0)
    const length=(.41+rand()*1.41)*spread
    const dx=cos(angle)*length,dz=sin(angle)*length
    const top=land?.heroY?.(x+dx,z+dz)??y-.14
    const bottom=y-.074
    const dy=top+size*.51-bottom
    const v=(2.3+rand()*4.6)*(stone?.83:1)*sqrt(spread)
    const air=(v+sqrt(max(0,v*v-2*fall*dy)))/fall
    const r=wood?size*.51:size
    return {dx,dz,bottom,dy,air,r,turn:5+rand()*22,shade:i%6,
      length:wood?2.54+rand()*3.5:1.04+rand()*.64,depth:.51+.29*rand()}
  })
}

// The same irregular solid becomes a long splinter or a stubby stone.
// No simulation objects, per-particle materials or per-frame allocations.
export class Fragments extends T.InstancedMesh {
  constructor(){
    const geo=new T.IcosahedronGeometry(1)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const d=1+.184*sin(x*17+y*6+z*12)
      p.setXYZ(i,x*d,y*d,z*d)
    }
    geo.computeVertexNormals()
    super(geo,new T.MeshLambertMaterial(),380)
    this.frustumCulled=false
    this.receiveShadow=true
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.setColorAt(0,chips.earth[0])
    this.instanceColor.setUsage(T.DynamicDrawUsage)
    this.count=0
  }

  scatter(view,hit,age,cheap){
    const bits=hit.bits??=scatter(view.land,hit)
    const colors=view.options?.weather===2?chips.snow:chips[hit.surface]??chips.earth
    const n=cheap?15:bits.length
    for(let i=0;i<n&&this.count<this.instanceMatrix.count;i++){
      const p=bits[i],u=age/p.air
      if(u>=1.69)continue
      const first=min(1,u),bounce=max(0,min(1,(u-1)*3.2))
      const distance=first+bounce*.135
      const arch=first*(1-first)+.097*bounce*(1-bounce)
      const height=p.bottom+first*p.dy+.5*fall*p.air*p.air*arch
      position.set(hit.x+distance*p.dx,height,hit.z+distance*p.dz)
      const angle=p.turn*p.air*(first+.16*bounce)
      spin.setFromEuler(rotation.set(i+angle,1.32*angle,p.turn+angle*.6))
      const r=p.r*min(1,(1.69-u)*2.8,(1.12-age)*6)
      scale.set(r*p.length,r*p.depth,r)
      matrix.compose(position,spin,scale)
      this.setMatrixAt(this.count,matrix)
      this.setColorAt(this.count++,colors[p.shade])
    }
  }
}
