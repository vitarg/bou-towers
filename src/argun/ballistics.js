import {MathUtils,Vector3} from 'three'
import {towers} from '../campaign.js'
import {designFor,towerTop} from '../tower-models.js'
import {atTick} from './columns.js'

const {min,max,sin,cos}=Math
const up=new Vector3(0,1,0)
const aim=new Vector3(),face=new Vector3()

// Prefer a fixed flag at the left parapet, out of the way of the crew
// and their arrows. On a tight bend the mast must turn with the deck.
export function standard(b,pad){
  if(pad.tower.kind!=='archer')return
  const reach=towers.archer.levels[1].range+.8
  for(const z of [-.68,-.36,0,.11,.32,.68]){
    const x=-.82,r=Math.hypot(x,z)
    const crowded=b.roads.some(road=>road.samples.some(p=>{
      const dx=p.x-pad.x,dz=p.z-pad.z,d=Math.hypot(dx,dz)
      return d<reach && (x*dx+z*dz)/r>.84*d-.57
    }))
    if(!crowded)return {x,z}
  }
}

// Follow a likely target while reloading. The sight belongs to the rig,
// so looking a little beyond range cannot reserve damage or fire early.
export function train(model,b,pad,time,release,models){
  const t=pad.tower
  const sight=model.sight??={yaw:t.yaw,pitch:0,time,next:time}
  const dt=max(0,time-sight.time)
  sight.time=time
  if(release){
    const at=sightPoint(sight,pad,release,models)
    sight.yaw=Math.atan2(at.x-pad.x,at.z-pad.z)
    sight.pitch=elevation(b,pad,at)
    sight.next=time
    sight.target=null
    return sight
  }
  if(b.state!=='active'||time-t.lastShot<.16||t.cd>.74){
    sight.target=null
    return sight
  }
  if(time>=sight.next){
    sight.target=b.targetFor(pad)??b.targetFor(pad,1.08)
    sight.next=time+.092
  }
  const p=sight.target
  if(!p||p.hp<=0)return sight
  const at=sightPoint(sight,pad,p,models)
  const want=Math.atan2(at.x-pad.x,at.z-pad.z)
  const d=want-sight.yaw
  const step=Math.atan2(sin(d),cos(d))
  const rate=1-Math.exp(-dt*13)
  sight.yaw+=MathUtils.clamp(step*rate,-7.2*dt,7.2*dt)
  sight.pitch+=(elevation(b,pad,at)-sight.pitch)*rate
  return sight
}

// Estimate a clear departure angle over neighbouring parapets. Solve
// y(u) = base + (floor-base)u² + distance*slope*u*(1-u) for the slope
// at the far edge. The actual arc below starts at the end of the barrel.
function elevation(b,pad,p){
  const kind=pad.tower.kind
  if(kind==='rifle')return 0
  const dx=p.x-pad.x,dz=p.z-pad.z
  const length=max(.01,Math.hypot(dx,dz))
  const cannon=kind==='cannon'
  const {deck,axle}=designFor(kind,pad.tower.level)
  const base=.259+deck+(axle??.78),drop=base-(cannon?.14:.63)
  let slope=cannon?Math.tan(.067+.037*length):-min(.32,.69/length)
  for(const other of b.pads){
    if(other===pad||!other.tower)continue
    const x=other.x-pad.x,z=other.z-pad.z
    const reach=other.tower.kind==='cannon'?1.43:1.28
    const side=(x*dz-z*dx)/length
    if(Math.abs(side)>=reach)continue
    const along=(x*dx+z*dz)/length
    if(along<=0||along>=length)continue
    const u=min(.87,(along+Math.sqrt(reach*reach-side*side))/length)
    const gap=towerTop(other.tower)-base+drop*u*u
    slope=max(slope,gap/(u*(1-u)*length))
  }
  return min(1.23,Math.atan(slope))
}

export function rise(shot,point){
  const {from,pitch,splash}=shot
  if(!splash&&pitch==null)return .45
  const distance=Math.hypot(point.x-from.x,point.z-from.z)
  return (from.y-point.y+Math.tan(pitch??0)*distance)/4
}

// Sample only the last part of the flight. The tip stops at contact and
// the tail catches up, so seeking to any instant gives the same streak.
export function bulletTrail(view,flash,age){
  const {flight,hit,target}=flash.bullet
  const t=age/flight
  if(t<=0||t>=1.42)return
  const p=hit??view.position(target)
  const end=new Vector3(p.x,hit?hit.y:view.targetY(target,p),p.z)
  const span=min(.42,1.8/end.distanceTo(flash))
  if(t>=1+span)return
  return {
    tail:new Vector3().lerpVectors(flash,end,max(0,t-span)),
    tip:end.lerp(flash,max(0,1-t)),
    opacity:min(1,(1+span-t)/span),
  }
}

// The bridge limits include the projecting lips of the first and last
// planks. Use travelled distance so a curved bank never counts as a deck.
export function footing(land,path,s){
  const span=land.bridges?.[path]
  return span&&s>=span.from&&s<=span.to?span.material:'earth'
}

// Aim at the visible shield only on its exposed side. Back shots still
// meet the guard's armour. All damage and slowing remain in Battle.
export function contact(point,normal,view,shot,at){
  const {target,from}=shot
  const {x,z}=at
  normal.set(0,0,0)
  if(shot.splash)return point.set(x,view.land.groundY(x,z)+.14,z)
  point.set(x,view.targetY(target,at),z)
  if(shot.tower.kind!=='archer'||target.kind!=='guard')return point
  if(shieldPoint(point,normal,from,view.models.get(target),at))point.y+=view.land.groundY(x,z)
  return point
}

function sightPoint(sight,pad,p,models){
  const at=atTick(p,models)
  if(pad.tower.kind!=='archer')return at
  const mark=p.kind==='guard'&&shieldPoint(aim,face,pad,models?.get(p),at)?aim:at
  sight.range=Math.hypot(mark.x-pad.x,mark.z-pad.z)
  return mark
}

function shieldPoint(point,normal,from,model,at){
  if(!model?.shield||model.fell!==undefined)return false
  const {x,z}=at
  const {shield,root}=model
  shield.updateWorldMatrix(true,false)
  // Simulation hits can be a few ticks ahead of the displayed pose.
  const turn=at.yaw==null?0:at.yaw-root.rotation.y
  normal.setFromMatrixColumn(shield.matrixWorld,2).normalize().applyAxisAngle(up,turn)
  if((from.x-x)*normal.x+(from.z-z)*normal.z<=0){
    normal.set(0,0,0)
    return false
  }
  point.setFromMatrixPosition(shield.matrixWorld).sub(root.position).applyAxisAngle(up,turn)
  point.x+=x
  point.z+=z
  point.addScaledVector(normal,.11)
  return true
}

// Solve the landing once, in the coordinates of the road. It can cross
// a bridge lip but the shaft must not get stuck in thin air over the river.
function landing(view,shot,start,normal){
  const {target,from}=shot
  const {path,yaw,offset,progress}=target
  const incoming=start.clone().sub(from)
  incoming.y-=4*rise(shot,start)
  incoming.normalize()
  const glance=normal.lengthSq()>0
  const out=incoming.clone()
  if(glance)out.reflect(normal)
  const spin=sin(shot.time*13.47+target.id)
  out.applyAxisAngle(up,spin*(glance?.39:.147))
  const travel=glance?1.13+.28*spin:min(1.34,.9/max(.51,-out.y))
  const dx=start.x-target.x+travel*out.x,dz=start.z-target.z+travel*out.z
  const s=progress+sin(yaw)*dx+cos(yaw)*dz
  const width=MathUtils.clamp(offset+cos(yaw)*dx-sin(yaw)*dz,-.82,.82)
  const {x,z}=view.b.roads[path].at(s,width)
  const surface=footing(view.land,path,s)
  const flat=surface==='stone'
  const ground=view.land.groundY(x,z)
  const end=new Vector3(x,ground,z)
  const final=end.clone().sub(start)
  final.y=flat?-.012:glance?-.64-.14*spin:final.y-.23
  final.normalize()
  const air=glance?.44+.082*spin:.105+.023*spin
  return {end,incoming,final,air,flat,glance}
}

export function strike(view,shot){
  const {target,splash,tower}=shot
  const normal=new Vector3()
  const at=atTick(target,view.models)
  const point=contact(new Vector3(),normal,view,shot,at)
  const {x,y,z}=point
  const hit={type:splash?'blast':'impact',kind:tower.kind,range:splash,t:view.b.time,x,y,z,target,yaw:at.yaw,
    from:shot.from,sound:shot,site:shot.pad?.id,flag:shot.flag,launch:shot.time,rise:rise(shot,point)}
  if(splash)hit.surface=footing(view.land,target.path,target.progress+(view.models.get(target)?.lead??0))
  if(tower.kind==='archer')hit.arrow=landing(view,shot,point,normal)
  return hit
}

// Time is absolute. Sampling the same instant for a photo, a resize or
// a paused battle always returns the same tangent and the same vibration.
export function spentArrow(tip,axis,hit,age,land){
  const {end,incoming,final,air,flat,glance}=hit.arrow
  const u=min(1,age/air)
  const rest=max(0,age-air)
  const y=land.groundY(end.x,end.z)
  const lift=glance?.27:.009
  tip.set(hit.x,hit.y,hit.z).lerp(end,u)
  tip.y+=4*lift*u*(1-u)+(y-end.y)*u
  axis.copy(incoming).lerp(final,MathUtils.smoothstep(u,0,.91))
  if(glance)axis.y-=sin(Math.PI*u)*.55
  if(flat){
    // A stone parapet will not take a point. The shaft skips and settles.
    const skip=min(1,rest/.154)
    tip.y+=.038*u+.231*skip*(1-skip)
    axis.y-=.53*skip*(1-skip)
  }else{
    axis.x+=.125*sin(82*rest)*Math.exp(-14*rest)
    tip.addScaledVector(final,.129*min(1,rest/.027))
  }
  axis.normalize()
}
