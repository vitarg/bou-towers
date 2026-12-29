import {Group,MathUtils,Quaternion,Vector3} from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Instances} from '../instances.js'
import {units} from '../campaign.js'
import {atRail} from '../towers.js'

// A short, bounded history of articulated poses. Nothing is recorded from
// the canvas. A new lens, light or snowfall can still be chosen afterwards.
const seconds=3.2,capacity=96,stride=11
const {min,max}=Math
const poseList=root=>{
  const nodes=[]
  root.traverse(node=>{
    // On a two-archer tower an empty muzzle moves from one bow to the
    // other. Only the visible rig (including its bones) needs a pose.
    if(node.isMesh||node.isGroup||node.isBone)nodes.push(node)
  })
  return nodes
}

class Frame {
  rigs=new Map()
  moving=[]
  constructor(size=2048){
    this.next=0
    this.buffer=new Float32Array(size)
  }
  save(rig){
    const {nodes,model,person}=rig
    const end=this.next+stride*nodes.length
    if(end>this.buffer.length){
      const large=new Float32Array(MathUtils.ceilPowerOfTwo(end))
      large.set(this.buffer)
      this.buffer=large
    }
    const a=this.buffer
    this.rigs.set(rig,this.next)
    if(person&&model.fell===undefined)this.moving.push(rig)
    // An ordinary soldier shares one of seven materials across all parts.
    this.materials.set(rig,person?model.meshes[0].material:null)
    for(const node of nodes){
      const i=this.next
      node.position.toArray(a,i)
      node.quaternion.toArray(a,i+3)
      node.scale.toArray(a,i+7)
      a[i+10]=Number(node.visible)
      this.next+=stride
    }
  }
  materials=new Map()
  reset(time,view){
    this.time=time
    this.next=0
    this.rigs.clear()
    this.moving.length=0
    this.materials.clear()
    this.effects=view.fx.slice()
    this.drop=view.land.crossing?.drop??0
    this.speed=view.b.hero?.speed??0
  }
}

export class Reel {
  frames=[]
  rigs=new WeakMap()
  until=-Infinity
  clear(){
    this.frames.length=0
    this.rigs=new WeakMap()
    this.until=-Infinity
  }
  finish(time){
    // Let the last impact, falling rider and smoke finish. Keep that
    // ending available while the player decides on the next defence.
    this.until=time+1.24
  }
  add(frame,model,person,ally=false){
    let rig=this.rigs.get(model)
    if(!rig){
      rig={model,person,ally,nodes:poseList(model.root)}
      this.rigs.set(model,rig)
    }
    frame.save(rig)
  }
  release(model,time,retarget=false){
    // A discharge can fall between two display frames. Store only the
    // shooter at that instant, so even a seek can never show two arrows or
    // start the recoil before the projectile actually leaves the weapon.
    const rig=this.rigs.get(model)
    if(!rig)return
    const keys=rig.releases??=[]
    while(keys.length&&keys[0].time<time-seconds)keys.shift()
    const frame=new Frame(stride*rig.nodes.length)
    frame.time=time
    frame.save(rig)
    if(retarget){
      // Another tower can finish the intended target on the very tick
      // of the shot. Use the end of the reload for that last-minute turn
      // in slow motion. Both endpoints and the live poses stay untouched.
      const start=this.frames.findLast(f=>f.time<=time-.54)??this.frames[0]
      const offset=start?.rigs.get(rig)
      if(offset!==undefined){
        // The circular buffer may recycle the original frame first.
        const turn=frame.turn=new Frame(frame.next)
        turn.time=start.time
        turn.rigs.set(rig,0)
        turn.buffer.set(start.buffer.subarray(offset,offset+frame.next))
      }
    }
    keys.push(frame)
  }
  record(view,time,final=false){
    if(view.b.state!=='active'&&time>this.until)return
    const director=view.director
    if(director?.active&&(!director.onResults||director.replay))return
    const frames=this.frames
    if(frames.length&&time-frames.at(-1).time<(final?1e-6:1/30-1e-6))return
    const frame=frames.length===capacity||frames[0]?.time<time-seconds?frames.shift():new Frame()
    while(frames.length&&frames[0].time<time-seconds)frames.shift()
    frame.reset(time,view)
    for(const tower of view.buildings)if(tower)this.add(frame,tower)
    for(const ally of view.allies)this.add(frame,ally,null,true)
    for(const [person,model] of view.models)this.add(frame,model,person)
    frames.push(frame)
  }
  // Prefer a complete impact over a shot that's still leaving the tower.
  // Show the last few strides if the cavalry have not yet come under fire.
  scene(soldier){
    const frames=this.frames
    if(frames.length<2)return
    const from=frames[0].time,to=frames.at(-1).time
    // At quarter speed even the first stride of a hand-picked rider
    // fills most of a second. Prefer a longer run for automatic shots.
    const minSpan=soldier?.2:.38
    if(to-from<minSpan)return
    const effects=[...new Set(frames.flatMap(frame=>frame.effects))]
    let best=-Infinity,subject,first=from
    if(!soldier)for(const hit of effects){
      if(!hit.target||hit.t<from||hit.t>to)continue
      if(hit.type!=='blast'&&hit.type!=='impact')continue
      const bonus=hit.type==='blast'?1.67:hit.arrow?.glance?.96:0
      const score=hit.t+bonus-max(0,hit.t+.28-to)*2-(hit.launch<from?1:0)
      if(score>best){
        best=score
        subject=hit
      }
    }
    if(!subject){
      // If the last soldier slipped past the defences, stop at the
      // gates. An empty road can already fill the last second of tape.
      const frame=frames.findLast(f=>f.moving.length)
      if(!frame)return
      for(const rig of frame.moving){
        const p=rig.person
        if(soldier&&p!==soldier)continue
        const since=frames.find(f=>f.rigs.has(rig)).time
        if(frame.time-since<minSpan)continue
        const score=(units[p.kind].horse?2:0)-.14*Math.abs(p.x)+min(2,frame.time-since)
        if(score>best){
          best=score
          first=since
          const a=frame.buffer,offset=frame.rigs.get(rig)
          subject={x:a[offset],y:a[offset+1],z:a[offset+2],t:frame.time,person:p}
        }
      }
    }
    if(!subject)return
    const start=max(first,subject.t-(subject.person?2.54:.97))
    const end=subject.person?subject.t:min(to,subject.t+1.24)
    return {start,end,subject,effects,frames}
  }
}

const pos=new Vector3(),rot=new Quaternion()
// Interpolate bones and hinges in local space. In particular a sabre and
// its hand move along the same arc, even across a skipped display frame.
function pose(copy,rig,left,right,time){
  let turning=false
  if(rig.releases)for(const key of rig.releases){
    if(key.turn?.time<=time&&time<key.time){
      left=key.turn
      right=key
      turning=true
      break
    }
    // A turn and a display frame may share a timestamp. At release the
    // recorded muzzle pose has priority over either neighbouring sample.
    if(key.time<left.time||key.time>right.time)continue
    if(key.time<=time)left=key
    else right=key
  }
  let t=left.time===right.time?0:MathUtils.clamp((time-left.time)/(right.time-left.time),0,1)
  if(turning)t=MathUtils.smoothstep(t,0,.94)
  let i=left.rigs.get(rig),j=right.rigs.get(rig)
  if(j===undefined){right=left;j=i;t=0}
  const a=left.buffer,b=right.buffer
  const material=(t<.5?left:right).materials.get(rig)
  for(const node of copy.nodes){
    node.position.fromArray(a,i)
    node.quaternion.fromArray(a,i+3)
    node.scale.fromArray(a,i+7)
    if(t){
      node.position.lerp(pos.fromArray(b,j),t)
      node.quaternion.slerp(rot.fromArray(b,j+3),t)
      node.scale.lerp(pos.fromArray(b,j+7),t)
    }
    if(node.name==='rifleman')atRail(node)
    // Even when the live map hides holstered weapons at a distance,
    // a close-up needs both of the hero's animated carries.
    node.visible=!!a[i+10]||node.name==='Rifle'||node.name==='Pistol'
    if(material&&node.isMesh)node.material=material
    i+=stride
    j+=stride
  }
}

// Only playback allocates a second set of joints. The geometry, painted
// materials and lighting are shared. Never rewind a live animation mixer,
// issue another combat event, or mutate the simulation to take a photo.
export class Replay {
  layer=new Group()
  instances=new Instances()
  copies=new Map()
  models=new Map()
  fx=[]
  b={shots:[],hero:null}
  allies=[]
  time=0
  constructor(view,scene){
    this.view=view
    this.scene=scene
    this.land=view.land
    this.options=view.options
    if(view.b.hero)this.b.hero={}
    this.duration=scene.end-scene.start
    // Pick the first bright frame of the burst. A finger on a small
    // timeline can easily skip the whole muzzle flash of a rifle.
    const {subject,start}=scene
    if(subject.target){
      this.impact=min(this.duration,subject.t-start+.052)
      if(subject.launch>=start)this.muzzle=subject.launch-start+(subject.kind==='rifle'?.01:subject.arrow?.012:.025)
    }
    // An impact is emitted on the first simulation tick after flight.
    // Keep the projectile visible through that last fraction of a tick.
    this.arrivals=new Map()
    this.cues=[]
    for(const f of scene.effects){
      if(f.from)this.arrivals.set(f.from,f.t)
      if(f.type==='fire'?(f.shot||f.sound):['impact','blast','hoof','step','yard'].includes(f.type))this.cues.push(f)
      if(f.arrow){
        const {air,flat,end}=f.arrow
        this.cues.push({type:flat?'skitter':'land',t:f.t+air,x:end.x,y:end.y,z:end.z})
      }
    }
    this.layer.add(this.instances)
    view.actors.visible=view.instances.visible=false
    view.scene.add(this.layer)
    view.renderer.shadowMap.needsUpdate=true
  }
  copy(rig){
    if(this.copies.has(rig))return this.copies.get(rig)
    const root=clone(rig.model.root)
    const nodes=poseList(root)
    // SkeletonUtils clones a skeleton for each skinned mesh. Keep one
    // palette for all garments originally driven by the very same bones.
    const bones=new Map()
    for(const [i,node] of nodes.entries())if(node.isSkinnedMesh){
      const source=rig.nodes[i].skeleton
      if(bones.has(source))node.skeleton=bones.get(source)
      else bones.set(source,node.skeleton)
    }
    const copy={root,nodes,meshes:nodes.filter(node=>node.isMesh),shield:root.getObjectByName('buckler')}
    this.copies.set(rig,copy)
    if(!rig.person)this.layer.add(root)
    return copy
  }
  position(p){
    return this.models.get(p)?.root.position??p
  }
  targetY(p){
    const {x,z}=this.position(p)
    return this.land.groundY(x,z)+(units[p.kind].horse?1.18:.63)
  }
  sample(){
    const {frames,effects,start}=this.scene
    const time=this.clock=start+this.time
    const next=frames.findIndex(frame=>frame.time>time)
    const left=next<0?frames.at(-1):frames[max(0,next-1)],right=next<0?left:frames[next]
    const t=left===right?0:MathUtils.clamp((time-left.time)/(right.time-left.time),0,1)
    this.models.clear()
    this.allies.length=0
    for(const copy of this.copies.values())copy.root.visible=false
    for(const rig of left.rigs.keys()){
      const copy=this.copy(rig)
      pose(copy,rig,left,right,time)
      if(rig.person){
        this.instances.collect(copy)
        this.models.set(rig.person,copy)
      }else if(rig.ally)this.allies.push(copy)
    }
    if(this.b.hero){
      this.b.hero.speed=MathUtils.lerp(left.speed,right.speed,t)
      this.b.hero.yaw=this.allies[0].root.rotation.y
    }
    this.instances.flush(this.land.lamps?.palette)
    this.fx.length=this.b.shots.length=0
    for(const f of effects){
      if(f.t>time)continue
      this.fx.push(f)
      if(f.shot&&(this.arrivals.get(f.shot.from)??f.t+f.shot.flight)>time)this.b.shots.push(f.shot)
    }
    this.lowDetail=this.view.lowDetail
    this.land.crossing?.display(MathUtils.lerp(left.drop,right.drop,t))
    this.land.stream(time)
    this.land.yard?.(time,this.view.b)
    this.view.renderer.shadowMap.needsUpdate=true
  }
  // Project only new sounds into the listener's space. A still or a seek
  // has no playback interval, so it cannot produce an avalanche of shots.
  listen(previous,camera){
    const play=this.options.replaySound
    if(!play||this.time<=previous)return
    const right=pos.set(1,0,0).applyQuaternion(camera.quaternion)
    const p=camera.position
    for(const f of this.cues){
      if(f.t<=this.scene.start+previous||f.t>this.clock)continue
      const x=f.x-p.x,y=f.y-p.y,z=f.z-p.z
      const distance=Math.hypot(x,y,z)
      if(distance>16)continue
      const pan=(x*right.x+y*right.y+z*right.z)/max(1,distance)
      play(f,MathUtils.clamp(pan*1.72,-1,1),min(1,24/(distance*distance+5)))
    }
  }
  dispose(){
    this.options.replaySound?.()
    const v=this.view
    v.scene.remove(this.layer)
    for(const mesh of this.instances.children)mesh.dispose()
    const bones=new Set()
    this.layer.traverse(o=>{if(o.skeleton)bones.add(o.skeleton)})
    for(const skeleton of bones)skeleton.dispose()
    v.instances.visible=v.actors.visible=true
    v.renderer.shadowMap.needsUpdate=true
    this.land.crossing?.display()
    this.land.stream(v.time)
    this.land.yard?.(v.time,v.b)
  }
}
