import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {model} from '../models.js'
import {watch,watchDeck} from './lookouts.js'

const {lerp,smoothstep}=T.MathUtils
const {sin,cos,PI}=Math
const up=new T.Vector3(0,1,0)

// Sentries share their coat, hat and sleeves with the balcony riflemen.
// The rifle has its own pivot so both hands can let go by the fire.
function uniform(){
  return {
    body:model('gar-rifle-defender'),
    head:model('gar-rifle-head'),
    boot:model('gar-watch-boot'),
    leg:model('gar-watch-leg'),
    sleeve:model('gar-rifle-elbow'),
    cuff:model('gar-watch-cuff'),
    hand:model('gar-watch-hand'),
    rifle:model('gar-watch-rifle'),
  }
}

// A two-link sleeve reaches a point on the rifle without stretching.
// In the rest pose each palm approaches the rim on its own short arc.
function arm(person,body,rifle,side,part){
  const upper=part(person,'sleeve'),lower=part(person,'cuff'),palm=part(person,'hand')
  const hold=side<0?new T.Vector3(.035,0,-.078):new T.Vector3(.038,.206,.043)
  const axis=new T.Vector3(),elbow=new T.Vector3(),grip=new T.Vector3()
  return (time,t)=>{
    const take=side<0?smoothstep(t,0,.35):smoothstep(t,.73,1.34)
    const stretch=.5+.5*sin(time*2.35+side*.49+.45*sin(time*1.14))
    const reach=stretch*(.61+.39*cos(time*1.16))
    palm.position.set(side*(.119+.028*reach),.665-.072*reach+.013*sin(time*2.91+side),
      .202+.104*reach)
    palm.position.lerp(grip.copy(hold).applyMatrix4(rifle.matrix),take)
    if(side<0)palm.position.x+=.048*sin(PI*take)
    palm.position.z+=(side<0?.024:.048)*sin(PI*take)
    palm.rotation.set(.24+.54*reach,-side*.25,-side*.18)
    palm.quaternion.slerp(rifle.quaternion,take)
    palm.scale.y=1-.27*take
    upper.position.set(side*.166,.268,0).applyMatrix4(body.matrix)
    axis.subVectors(palm.position,upper.position)
    const a=.205,b=.224,d=axis.length(),along=(a*a-b*b+d*d)/(2*d)
    axis.normalize()
    elbow.set(side*.84,-1,side<0?-.22:.085)
    elbow.addScaledVector(axis,-elbow.dot(axis)).normalize()
    lower.position.copy(upper.position).addScaledVector(axis,along)
      .addScaledVector(elbow,Math.sqrt(Math.max(0,a*a-along*along)))
    upper.quaternion.setFromUnitVectors(up,axis.subVectors(lower.position,upper.position).normalize())
    lower.quaternion.setFromUnitVectors(up,axis.subVectors(palm.position,lower.position).normalize())
  }
}

function foot(deck,person,side,part){
  const boot=part(deck,'boot'),leg=part(deck,'leg'),hip=new T.Vector3()
  return (step)=>{
    const lift=.064*sin(PI*step)
    boot.position.set(lerp(-.07+side*.105,-.298-side*.029,step),lift,lerp(-.815,-.784+side*.094,step))
    boot.rotation.y=-1.57*step+side*.093
    hip.set(side*.091,.372,0).applyMatrix4(person.matrix)
    leg.position.copy(boot.position)
    leg.position.y+=.179
    leg.quaternion.setFromUnitVectors(up,hip.sub(leg.position).normalize())
  }
}

function station(id,deck,part){
  const {x,z,top,angle,w}=watchDeck(id)
  deck.name='watch-'+id
  deck.position.set(x,top,z)
  deck.rotation.y=angle+(id===0?0:PI/2)
  deck.scale.setScalar(w*.54)
  const person=new T.Group()
  deck.add(person)
  const body=part(person,'body'),head=part(body,'head'),rifle=part(person,'rifle')
  head.position.set(0,.321,.023)
  const right=arm(person,body,rifle,-1,part),left=arm(person,body,rifle,1,part)
  const first=foot(deck,person,-1,part),second=foot(deck,person,1,part)
  const barrel=new T.Vector3()
  const delay=.047*id
  const resting=seconds=>Math.max(0,1.75-(seconds-delay)*.76)
  return (time,wave,active,elapsed,duration)=>{
    // The unlit posts keep watch. On the all-clear, reverse the steps more
    // slowly and let the next fire catch before the hands approach it.
    const t=id>wave?2:active?resting(duration)+Math.max(0,elapsed-delay):resting(elapsed)
    const lift=smoothstep(t,.35,.81),carry=smoothstep(t,.76,1.42)
    const step1=smoothstep(t,.83,1.26),step2=smoothstep(t,1.26,1.69)
    const move=(step1+step2)*.5,turn=smoothstep(t,.78,1.65)
    const warm=1-smoothstep(t,0,.36)
    const clock=time+id*8.15,breath=sin(clock*2.37)
    const bend=.046*(sin(PI*step1)+sin(PI*step2))
    // Swing the shoulder away from the coals and lift the stock clear
    // of the corner stone before planting the second boot.
    const swing=sin(PI*turn)
    person.position.set(lerp(-.07,-.298,move),0,lerp(-.828,-.807,move)-.063*swing)
    person.rotation.y=-1.57*turn
    person.updateMatrix()
    first(step1)
    second(step2)
    body.position.set(0,.382+.006*breath-bend,0)
    body.rotation.set(.043+.012*breath+warm*(.104+.051*sin(clock*2.35)),
      -.23*(smoothstep(t,.01,.33)-turn),0)
    body.updateMatrix()
    head.rotation.set(.16+.064*breath+.23*(1-warm)*(1-lift),
      -.57*(smoothstep(t,0,.27)-lift)-.37*(smoothstep(t,.57,1.01)-turn)
      +.22*sin(clock*.81)*(1-warm),0)
    rifle.position.set(lerp(-.365,-.207,lift),lerp(.32435,.569+.007*breath-bend+.14*swing,lift),
      lerp(.058,.208+.057*swing,lift))
    barrel.set(lerp(-.135,.69,carry),lerp(1,.53+.017*breath,carry),.48*smoothstep(t,.84,1.66))
    rifle.quaternion.setFromUnitVectors(up,barrel.normalize())
    rifle.updateMatrix()
    right(clock,t)
    left(clock,t)
  }
}

// Each rigid part uses one bone. Only the small palette of transforms changes
// per frame, and the three large watchtowers share one draw and shadow pass.
export function createSentries(land){
  const kit=uniform(),bones=[],shapes=[],decks=[],posts=[]
  function part(parent,name){
    const bone=new T.Bone()
    bone.name=name
    parent.add(bone)
    bones.push(bone)
    shapes.push(kit[name])
    return bone
  }
  for(const [id,[,,,width]] of watch.entries())if(width>1.3){
    const deck=new T.Group()
    decks.push(deck)
    posts.push(station(id,deck,part))
  }
  const geometry=mergeGeometries(shapes)
  const count=geometry.attributes.position.count
  const indices=new Uint16Array(count*4),weights=new Float32Array(count*4)
  let slot=0
  for(const [i,g] of shapes.entries())for(let j=0;j<g.attributes.position.count;j++){
    indices[slot]=i
    weights[slot]=1
    slot+=4
  }
  geometry.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88})
  material.onBeforeCompile=shader=>land.signals.illuminate(shader,true)
  const root=new T.SkinnedMesh(geometry,material)
  root.name='sentries'
  root.add(...decks)
  root.bind(new T.Skeleton(bones,bones.map(()=>new T.Matrix4())),new T.Matrix4())
  root.castShadow=root.receiveShadow=true
  root.frustumCulled=false
  function update(time,wave,active,elapsed,duration=Infinity){
    for(const pose of posts)pose(time,wave,active,elapsed,duration)
  }
  update(0,0,false,Infinity)
  return {root,update}
}
