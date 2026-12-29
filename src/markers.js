import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { towers } from './campaign.js'

const {PI,min,max,cos,sin}=Math
const turn=2*PI, lift=.035
const span=2*max(...Object.values(towers).flatMap(t=>t.levels.map(l=>l.range)))+.3

// Leave vertical drops open along bridge edges and cliffs. The small rings
// also stop at the edge of their own surface, even across a narrow gap.
function trim(geometry,triangles,rise,limit=Infinity) {
  const points=geometry.attributes.position
  points.needsUpdate=true
  let count=0
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
    const high=max(points.getY(a),points.getY(b),points.getY(c))
    const low=min(points.getY(a),points.getY(b),points.getY(c))
    if(high-low>rise || high>limit || low < -limit)continue
    geometry.index.array[count++]=a
    geometry.index.array[count++]=b
    geometry.index.array[count++]=c
  }
  geometry.setDrawRange(0,count)
  geometry.index.needsUpdate=true
  geometry.computeBoundingSphere()
}

export function groundRing() {
  const segments=48
  const geometry=new T.RingGeometry(.68,1,segments,3).rotateX(-PI/2)
  const points=geometry.attributes.position
  const triangles=geometry.index.array.slice()
  const colors=[]
  for(const shade of [.025,1,1,.025]){
    for(let i=0;i<=segments;i++)colors.push(shade,shade,shade)
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
  const ring=new T.Mesh(geometry,material)
  let scale
  ring.place=(view,{x,z},radius)=>{
    if(ring.visible && scale===view.scale && ring.scale.x===radius && ring.position.x===x && ring.position.z===z)return
    scale=view.scale
    ring.visible=true
    const {markerY}=view.land
    const center=markerY(x,z)
    ring.position.set(x,center+lift,z)
    ring.scale.set(radius,1,radius)
    // Keep the stroke thin at high zoom and both edges clear of water ripples.
    const width=min(.32,4/(scale*radius))
    for(let j=0;j<=segments;j++){
      const angle=turn*j/segments
      const u=cos(angle),v=-sin(angle)
      for(let k=0;k<=3;k++){
        const r=1-width*(1-k/3)
        const y=markerY(x+u*r*radius,z+v*r*radius)
        points.setXYZ(k*(segments+1)+j,u*r,y-center,v*r)
      }
    }
    trim(geometry,triangles,.2,.45)
  }
  ring.visible=false
  return ring
}

// One transparent mesh for the whole route. The depth test keeps the
// chevrons under boots and behind trees, even in a close side view.
export function roadSigns(roads) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=120
  const ctx=canvas.getContext('2d')
  ctx.setTransform(5,0,0,5,60,60)
  ctx.lineJoin='round'
  ctx.beginPath()
  for(const x of [-4.5,4.5]){
    ctx.moveTo(x-3,-7)
    ctx.lineTo(x+3,0)
    ctx.lineTo(x-3,7)
  }
  ctx.strokeStyle='#90542bcc'
  ctx.lineWidth=6
  ctx.stroke()
  ctx.strokeStyle='#ffedb4'
  ctx.lineWidth=3.5
  ctx.stroke()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const marks=[]
  for(const road of roads){
    for(let s=2.2;s<road.length-1;s+=10.5)marks.push({road,s})
  }
  const tile=new T.PlaneGeometry(1,1,4,2)
  const geometry=mergeGeometries(marks.map(()=>tile))
  const {position,uv}=geometry.attributes
  const color=new T.BufferAttribute(new Float32Array(position.count*4).fill(1),4)
  geometry.setAttribute('color',color)
  const signs=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map,vertexColors:true,transparent:true,depthWrite:false,fog:false,
  }))
  let size
  signs.show=({time,scale,land})=>{
    const width=T.MathUtils.clamp(24/30,16/scale,52/scale)
    const fit=!signs.visible||size!==width
    let i=0
    for(const {road,s} of marks){
      const opacity=.78+sin(time*3-s)*.18
      for(let j=0;j<tile.attributes.position.count;j++,i++){
        color.setW(i,opacity)
        if(!fit)continue
        const {x,z}=road.at(s+width*(uv.getX(i)-.5),width*(uv.getY(i)-.5))
        position.setXYZ(i,x,land.groundY(x,z)+lift,z)
      }
    }
    color.needsUpdate=true
    if(fit){
      position.needsUpdate=true
      geometry.computeBoundingSphere()
      size=width
    }
    signs.visible=true
  }
  return signs
}

// Draw in map coordinates. Clipping the road by the actual ranges keeps
// every bend and every branch, including the portions shared by two towers.
function paint(ctx,{pads,roads},{pad,range,valid,upgrade},unit) {
  const shade=valid?'#82ffcf':'#ff8b67'
  const size=ctx.canvas.width, scale=size/span
  ctx.save()
  ctx.clearRect(0,0,size,size)
  ctx.setTransform(scale,0,0,scale,size/2-pad.x*scale,size/2-pad.z*scale)
  function stroke(color,width) {
    ctx.strokeStyle=color
    ctx.lineWidth=width*unit
    ctx.stroke()
  }
  function paths() {
    ctx.beginPath()
    for(const {samples} of roads){
      ctx.moveTo(samples[0].x,samples[0].z)
      for(const p of samples)ctx.lineTo(p.x,p.z)
    }
  }
  if(upgrade){
    ctx.beginPath()
    ctx.arc(pad.x,pad.z,upgrade.range,0,turn)
    ctx.setLineDash([6*unit,5*unit])
    stroke('#ffe194',2.5)
    ctx.setLineDash([])
  }
  ctx.beginPath()
  ctx.arc(pad.x,pad.z,range,0,turn)
  ctx.fillStyle=shade+'22'
  ctx.fill()
  stroke(shade,2.2)
  ctx.clip()
  paths()
  stroke(shade+'ba',10)
  stroke('#fffdd9',2.4)

  ctx.beginPath()
  let shared=false
  for(const other of pads){
    if(other===pad || !other.tower)continue
    const {kind,level}=other.tower
    const r=towers[kind].levels[level].range
    ctx.moveTo(other.x+r,other.z)
    ctx.arc(other.x,other.z,r,0,turn)
    shared=true
  }
  if(shared){
    ctx.clip()
    paths()
    stroke('#ffe29a',13)
    stroke('#573e24',9)
    ctx.setLineDash([6*unit,5*unit])
    stroke('#ffda76',9)
  }
  ctx.restore()
}

export function towerCoverage() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const geometry=new T.PlaneGeometry(span,span,128,128).rotateX(-PI/2)
  const points=geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  const triangles=geometry.index.array.slice()
  const area=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  area.renderOrder=-1
  area.visible=false
  const deck=[]
  let previous,unit

  function fit({markerY,crossing},pad) {
    area.position.set(pad.x,lift,pad.z)
    deck.length=0
    for(let i=0;i<points.count;i++){
      const x=pad.x+points.getX(i),z=pad.z+points.getZ(i)
      points.setY(i,markerY(x,z))
      if(crossing?.influence(x,z))deck.push(i)
    }
    trim(geometry,triangles,.35)
  }

  area.bend=({markerY})=>{
    if(!deck.length)return
    for(const i of deck)points.setY(i,markerY(area.position.x+points.getX(i),area.position.z+points.getZ(i)))
    points.needsUpdate=true
  }
  area.show=(view,coverage)=>{
    const {pad,range,valid,upgrade}=coverage
    // Keep the same texture while panning and zooming the map.
    const pixel=1/T.MathUtils.clamp(Math.round(view.scale/view.zoom),20,44)
    if(previous?.pad!==pad)fit(view.land,pad)
    else if(!area.visible)area.bend(view.land)
    else if(unit===pixel && previous.range===range && previous.valid===valid && previous.upgrade===upgrade)return
    area.visible=true
    previous=coverage
    unit=pixel
    paint(canvas.getContext('2d'),view.b,coverage,unit)
    map.needsUpdate=true
  }
  return area
}
