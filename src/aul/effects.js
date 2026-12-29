import { MathUtils, Vector2, Vector3 } from 'three'
import { Fragments } from '../argun/fragments.js'
import { particles, smoke, flash, streak, soil } from '../argun/powder.js'
import { height } from './map.js'
import { meleeDelay } from './people.js'

const {min,max,sin,cos,sqrt}=Math
const terrain={land:{heroY:height}}

export function createEffects(scene,sun,people) {
  const events=[], cloud=particles(192), chips=new Fragments()
  const g=cloud.geometry, {origin,tip,params}=g.attributes
  const {uniforms}=cloud.material
  // Only the noise texture is shared with the campaign. Its last weather
  // and light settings must not follow the player into the village.
  Object.assign(uniforms,{
    climate:{value:new Vector2()},dusk:{value:0},sunlight:{value:sun.position.clone().normalize()}
  })
  scene.add(cloud,chips)
  const start=new Vector3(),end=new Vector3()

  function strike(type,source,target,time,guard=false) {
    const site=type==='built' || type==='ruin'
    const contact=type==='hit' ? time+meleeDelay(source) : time
    const hit=new Vector3(target.x,height(target.x,target.z)+(site?.26:target.heavy?.94:.8),target.z)
    // At blade's reach the contact is on the near wall, not inside the house.
    const axis=new Vector3(target.x-source.x,0,target.z-source.z).normalize()
    if(!site)hit.addScaledVector(axis,-(target.r??(target.heavy?.32:.16)))
    const barrel=type==='shot' && source.kind==='tower'
      ? scene.getObjectByName(source.id).getObjectByName('aul-muzzle').userData : null
    if(barrel)barrel.aim=hit.clone()
    if(!target.kind)people.hit(target,contact,type==='hit')
    const surface=target.kind==='gate'?'wood':target.kind?'stone':null
    const sound=type==='charge'?'charge':type!=='hit'?null:
      surface==='wood'?'timber':surface?'masonry':target.heavy || guard?'shield':'slash'
    const heavy=type==='charge'?target.heavy:source.heavy
    const debris=surface && type!=='built' && {...hit,t:contact,surface,range:site?1.32:.39}
    events.push({type,contact,hit,axis,barrel,surface,debris,site,sound,heavy,aimed:source.cooldown===10,
      shield:target.heavy,seed:contact+hit.x*.71+hit.z*.43})
  }

  const {put}=cloud

  function fire(event,age,muzzle,width,reduced,cheap) {
    const {hit,axis,seed,aimed}=event
    // Capture once, after the tower and rider have aimed. Recoil and
    // subsequent movement cannot drag the smoke along with the gun.
    if(!event.from){
      event.from=(event.barrel?.shotPoint??muzzle).clone()
      axis.subVectors(hit,event.from).normalize()
    }
    if(age>=.68)return
    const {x,y,z}=event.from
    const scale=aimed?1.36:1
    const power=max(0,1-age/.115)*(reduced?.32:1)
    const t=age/.68,travel=1-(1-t)**4
    if(!reduced)for(let i=0;i<(cheap?3:6);i++){
      const a=i*2.4+seed, speed=.5+.5*cos(i*1.72+seed)
      const d=(.06+travel*(.27+.68*speed))*scale
      const spread=.24*sqrt(t)*sin(a)
      const rise=t*(.32+.41*speed)+.09*cos(a)*sqrt(travel)
      put(smoke,x+d*axis.x+spread*axis.z+.19*t,y+d*axis.y+rise,z+d*axis.z-spread*axis.x,
        (.095+.31*sqrt(t)+.09*speed)*scale,t,.78*(1-t)**1.5*min(1,age*24),.83,seed+.17*i,-8,.89,power*.76)
      if(i<3 && age<.17) {
        const trail=.04+age*(2.3+2.9*speed)*scale
        end.copy(event.from).addScaledVector(axis,trail)
        end.y+=age*(1.9*cos(a)-4*age)
        end.z+=age*1.6*sin(a)
        start.lerpVectors(end,event.from,.24)
        put(streak,start.x,start.y,start.z,width*.68,age,2*(1-age/.17),.25,seed,end.x,end.y,end.z)
      }
    }
    if(!power)return
    start.lerpVectors(event.from,hit,reduced?0:MathUtils.smoothstep(age,.012,.09))
    put(streak,start.x,start.y,start.z,width*scale,age,power*2.35,.76,seed,hit.x,hit.y,hit.z)
    put(flash,x,y,z,.29*scale,age,power,1,seed)
    if(reduced)return
    end.copy(event.from).addScaledVector(axis,.54*scale)
    put(streak,end.x,end.y,end.z,.12*scale,age,2*power,.39,seed,x,y,z)
    put(flash,x+axis.x*.21,y+axis.y*.21,z+axis.z*.21,.19*scale,age,.72*power,1,seed+.34)
  }

  function impact(event,age,width,cheap) {
    const {hit,axis,seed,type,site,surface,shield,debris}=event
    const {x,y,z}=hit, shot=type==='shot', ruin=type==='ruin'
    if(type==='charge' && age<.35) {
      const t=age/.35
      for(const side of [-1,1]){
        const dx=t*(.72*axis.x+side*.4*axis.z),dz=t*(.72*axis.z-side*.4*axis.x)
        const floor=height(x+dx,z+dz)
        put(soil,x+dx,floor+.14+.27*t,z+dz,.26+.36*t,t,.78*(1-t),.62,seed+side,floor,.8)
      }
    }
    if(debris)chips.scatter(terrain,debris,age,cheap || !ruin)
    if(surface || shot){
      const n=site?12:4
      for(let i=0;i<n;i+=cheap?2:1){
        const a=i*2.4+seed, roll=.5+.5*sin(a*1.37)
        // The last courses only hit the ground as the roof comes down.
        const t=(age-(ruin?.32*roll:0))/(site?.74:surface?.39:.24)
        if(t<0 || t>=1)continue
        const spread=site ? .67+sqrt(t)*(ruin?.86:.47) : sqrt(t)*.18
        const back=site?0:sqrt(t)*.27
        const radius=(site?(ruin?.76:.53):surface?.3:.18)*(.48+sqrt(t)+.28*roll)
        put(surface==='wood'||type==='built'?soil:smoke,
          x+spread*cos(a)-axis.x*back,y+t*(.15+.34*roll),z+spread*sin(a)-axis.z*back,
          radius,t,(1-t)**1.45*(ruin?.92:.57),.65,seed+i*.16,-8,site?.64:.93)
      }
    }
    if(site || surface==='wood' || age>=.22)return
    // A cut glances off steel. A bullet throws a shorter, hotter fan
    // back towards the shooter. Both tails follow the falling fragments.
    const k=shield?1.46:1.15
    put(flash,x,y,z,(shot?.19:.115)*k,age,1-age/.078,1,seed)
    const n=shield?8:shot?4:6
    for(let i=0;i<n;i+=cheap?2:1){
      const angle=seed+i*2.4
      const t=age/(.16+.06*cos(angle*1.7))
      if(t>=1)continue
      const back=(shot?1.53:.48)+.64*cos(angle)
      const side=sin(angle)*(shot?1.35:2.24)
      const dx=(side*axis.z-back*axis.x)*k,dz=(-side*axis.x-back*axis.z)*k
      const dy=(shot?1:1.68)+2.05*cos(angle*1.38)
      const a=max(0,age-.039), b=age+.013
      put(streak,x+dx*a,y+a*(dy-8*a),z+dz*a,width*.94,t,(1-t*t)*2.65,shot?.28:.89,seed,
        x+dx*b,y+b*(dy-8*b),z+dz*b)
    }
  }

  function reset(){
    for(const event of events)if(event.barrel)event.barrel.aim=null
    events.length=chips.count=g.instanceCount=0
    cloud.visible=chips.visible=false
  }
  reset()
  function update(time,muzzle,light,scale,reduced,cheap,play) {
    chips.count=g.instanceCount=0
    uniforms.dusk.value=(1-light)*.77
    const width=MathUtils.clamp(2.2/scale,.029,.08)
    let active=0
    for(const event of events){
      const age=time-event.contact
      if(age>=1.12)continue
      events[active++]=event
      if(age<0)continue
      if(event.sound && play){
        play(event.sound,event.hit,event.heavy)
        event.sound=null
      }
      if(event.type==='shot')fire(event,age,muzzle,width,reduced,cheap)
      if(!reduced)impact(event,age,width,cheap)
    }
    events.length=active
    cloud.visible=g.instanceCount>0
    chips.visible=chips.count>0
    if(cloud.visible)origin.needsUpdate=tip.needsUpdate=params.needsUpdate=true
    if(chips.visible)chips.instanceMatrix.needsUpdate=chips.instanceColor.needsUpdate=true
  }
  return {strike,update,reset}
}
