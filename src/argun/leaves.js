import * as T from 'three'
import {model} from '../models.js'
import {axis,branchFlow} from '../passes/basin.js'
import {downwindZ,gust,gustPeriod,gustTime} from './wind.js'

const {sin,cos,min,max,exp,PI}=Math
const {smoothstep}=T.MathUtils

function current(end,water,tributary,phase){
  // Above the stone bridge the tributary runs west into the main current.
  const speed=tributary?.[0]??0
  const join=speed<0?max(0,(water.rx(end.z)-end.x)/speed):0
  const side=end.z-axis(end.x)
  const entryX=end.x+speed*join
  const entryZ=join?axis(entryX)+side*exp(-join):end.z
  const offset=(entryX-water.rx(entryZ))/water.width(entryZ)
  return (p,t,time)=>{
    if(t<join){
      p.x=end.x+speed*t
      p.z=axis(p.x)+side*exp(-t)
    }else{
      // The foam moves at 1.55 along Z. Ease off the bank and continue
      // underneath bridges instead of riding up the deck.
      t-=join
      p.z=entryZ+1.55*t
      const pull=1-exp(-t)
      const u=offset*(1-.63*pull)+.076*sin(t*2.7+phase)*pull
      p.x=water.rx(p.z)+u*water.width(p.z)
    }
    p.y=end.y+.023+.014*sin(p.z*11.5+offset*5-8.6*time)
  }
}

function trajectory(tree,start,rand,land,water){
  const {x,y,z,h}=tree
  const wave=gust(start,x,z),height=.52+.31*rand()
  const tip=.083*height*height*wave
  const ox=x+h*(.07+.15*rand()+tip),oy=y+h*height,oz=z+h*((rand()-.5)*.37+tip*downwindZ)
  const phase=rand()*2*PI,spin=2.3+rand()*1.7
  const push=(.84+rand()*1.74)*wave,drift=.23+rand()*.36
  const side=(rand()-.5)*.61,sink=.58+rand()*.29
  function fly(p,t){
    const spread=1-exp(-1.35*t),turn=phase+spin*t
    const travel=push*spread+drift*t
    p.set(ox+travel+.32*spread*sin(turn),
      oy-sink*t+spread*(.17+.104*cos(turn*1.41)),
      oz+travel*downwindZ+side*t+.35*spread*cos(turn))
  }

  // Find the first contact once, including a bridge deck above the channel.
  // No terrain queries or accumulated frame deltas when playing or seeking.
  const end=new T.Vector3()
  function above(t){
    fly(end,t)
    return end.y>land.markerY(end.x,end.z)+.018
  }
  // Keep the last clear point. A leaf hitting the side of the bridge
  // drops straight down from there, never jumping up to the roadway.
  let air=0
  while(air<gustPeriod&&above(air+.125))air+=.125
  for(let step=.0625;step>.001;step*=.5)if(above(air+step))air+=step
  fly(end,air)
  const ground=land.markerY(end.x,end.z)
  const touch=air+max(0,(end.y-ground-.018)/sink)
  end.y=ground+.018
  const wet=ground===land.waterY&&water.bank(end.x,end.z)<0
  const float=wet&&current(end,water,land.falls&&branchFlow(end.x,end.z),phase)
  const life=wet?gustPeriod:min(gustPeriod,touch+3+rand()*4)
  return (o,age,time)=>{
    const afloat=max(0,age-touch),swing=phase+spin*min(age,touch)
    const tilt=smoothstep(touch-age,0,.39)
    if(age<air)fly(o.position,age)
    else if(float&&age>=touch)float(o.position,afloat,time)
    else{
      o.position.copy(end)
      o.position.y+=sink*max(0,touch-age)
    }
    o.rotation.set(tilt*.82*cos(swing),swing*.74+(wet?afloat*.72:0),tilt*1.27*sin(swing),'YXZ')
    return smoothstep(age,0,.17)*smoothstep(life-age,0,1.05)
  }
}

export function leaves(scene,land,index,water){
  if(index===2)return ()=>{}
  const autumn=index===1
  const colors=(autumn?[0xffbf32,0xd46611,0xf0921e,0xffdb65]:[0xadba3d,0xcacc58,0xb6a73c]).map(c=>new T.Color(c))
  let seed=2391
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const batch=[]
  for(const tree of land.woodland){
    if(!tree.gold)continue
    for(let i=0;i<(autumn?7:1);i++){
      const start=gustTime(tree.x,tree.z)+rand()*1.12-.33
      const paths=Array.from({length:2},()=>trajectory(tree,start,rand,land,water))
      batch.push({start,paths,size:.81+.41*rand()})
    }
  }
  if(!batch.length)return ()=>{}
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const mesh=new T.InstancedMesh(model('woods-leaf'),material,batch.length)
  mesh.name='leaves'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  for(let i=0;i<batch.length;i++)mesh.setColorAt(i,colors[i%colors.length])
  scene.add(mesh)
  const o=new T.Object3D(),lensAxis=new T.Vector3()
  return (time,snow,rain,camera)=>{
    mesh.visible=!snow&&!(autumn&&rain)
    if(!mesh.visible)return
    // Taper leaves near a tracking camera, including long lenses on phones.
    if(camera){
      const p=camera.projectionMatrix.elements
      lensAxis.set(0,0,-2/max(p[0],p[5])).applyQuaternion(camera.quaternion)
    }
    const eye=camera?camera.position.dot(lensAxis):0
    for(let i=0;i<batch.length;i++){
      const {start,paths,size}=batch[i]
      const cycle=Math.floor((time-start)/gustPeriod)
      const age=time-start-cycle*gustPeriod
      const scale=paths[cycle&1](o,age,time)
      const width=camera?o.position.dot(lensAxis)-eye:Infinity
      o.scale.setScalar(size*scale*smoothstep(width,.98,2.95))
      o.updateMatrix()
      mesh.setMatrixAt(i,o.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}
