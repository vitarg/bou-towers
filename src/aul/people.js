import { AnimationMixer, Color, Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { model } from '../models.js'
import { createUnit } from '../units.js'
import { part, up } from '../units/rig.js'
import { height } from './map.js'

// Keep the campaign's two-handed grip, moustache and weapons. The legs
// straddle the saddle, independently of where the upper body is aiming.
function seatRider(horse, leader, knife) {
  const rider=clone(leader.scene)
  const bone=name=>rider.getObjectByName(name)
  rider.rotation.set(0,0,0)
  rider.scale.setScalar(.82)
  horse.add(rider)
  const mixer=new AnimationMixer(rider)
  mixer.clipAction(leader.animations.find(clip=>clip.name==='ShootRifle')).play()
  mixer.setTime(.19)
  const hips=bone('pelvis'), chest=bone('chest'), cape=bone('cape')
  const barrel=bone('weapon_rifle')
  const grip=bone('root').quaternion.clone().multiply(hips.quaternion).multiply(chest.quaternion)
  hips.quaternion.copy(bone('root').quaternion).invert()
  hips.position.set(0,0,.714)
  const legs=[]
  for (const [side,s] of [['L',1],['R',-1]]) {
    const thigh=bone('thigh'+side), shin=bone('shin'+side)
    thigh.rotation.set(2.57,0,s*1.11,'ZXY')
    const boot=new Quaternion().setFromEuler(new Euler(3.37,0,-s*.12))
    shin.quaternion.copy(thigh.quaternion).invert().multiply(boot)
    bone('foot'+side).quaternion.copy(boot).invert().multiply(new Quaternion().setFromEuler(new Euler(1.95,s*.13,0)))
    bone('hem'+side).rotation.set(2.3,0,s*.81,'ZXY')
    legs.push({thigh,rest:thigh.quaternion.clone()})
  }
  bone('hem_back').rotation.x=-2.1
  for (const key of ['Rifle','Pistol']) bone(key).visible=true
  if (!bone('Shalta')) {
    const dagger=knife.scene.getObjectByName('Shalta').clone()
    dagger.position.set(.098,.116,.136)
    dagger.rotation.set(-.21,.08,.8)
    dagger.scale.setScalar(.95)
    hips.add(dagger)
  }
  rider.traverse(mesh=>{
    if(mesh.isMesh) mesh.castShadow=mesh.receiveShadow=true
  })
  const turn=new Euler(0,0,0,'YXZ'), wind=new Quaternion(), tip=new Vector3()
  let mark, seen=-Infinity
  return ({hero,target,time})=>{
    const moving=Math.min(1,hero.speed/5)
    const sway=Math.sin(time*2.7)
    const age=Math.min(time-hero.lastAttack,10-hero.cooldown)
    const kick=Math.sin(Math.PI*Math.min(1,age/.21))
    const wound=hero.wounded>0
    // A fatal hit removes the target before this frame is drawn.
    if (time<seen || age>=.21 || time-seen>.3) mark=target
    if (target && !mark) mark=target
    if (mark===target) seen=time
    let yaw=.56, pitch=-.27
    if (mark && !wound) {
      const dx=mark.x-hero.x, dz=mark.z-hero.z
      const angle=Math.atan2(dx,dz)-hero.yaw
      yaw=Math.atan2(Math.sin(angle),Math.cos(angle))
      const drop=height(hero.x,hero.z)-height(mark.x,mark.z)+.9
      // Clear the ears even at the high point of the gallop.
      pitch=Math.min(.59, Math.atan2(drop,Math.hypot(dx,dz)), -.15+Math.abs(yaw)*.55)
    }
    // The rifle rests across the body at .62 radians. Share far turns
    // with the hips, keeping both boots down against the stirrups.
    const twist=Math.atan2(Math.sin(yaw-.62),Math.cos(yaw-.62))
    const seat=MathUtils.clamp(twist*.26,-.64,.64)
    rider.rotation.y=seat
    for (const {thigh,rest} of legs) thigh.quaternion.setFromAxisAngle(up,-seat).multiply(rest)
    rider.position.set(0,-.183-.26*horse.rotation.x,-.054)
    const aim=.62+MathUtils.clamp(twist-seat,-1.86,1.86)
    turn.set((wound ? .47 : pitch*.61)-.18*kick+.022*sway, aim, wound ? -.23 : 0)
    chest.quaternion.setFromEuler(turn).multiply(grip)
    // Let the cloak trail over the blanket even when turning to fire.
    wind.setFromEuler(turn.set(-2.01+.23*moving+.05*sway,.39*twist+.06*sway,0))
    cape.quaternion.copy(chest.quaternion).invert().multiply(wind)
    barrel.updateWorldMatrix(true,false)
    return tip.set(0,.803,.057).applyMatrix4(barrel.matrixWorld)
  }
}

function mounted(root,leader,knife) {
  const mount=createUnit('officer')
  const horse=mount.root.getObjectByName('officer-horse')
  horse.remove(horse.getObjectByName('officer-rider'))
  // Both hands are on the rifle. Fasten the reins to the saddle bow.
  const reins=horse.children.filter(child=>child.name==='rein')
  const end=new Vector3()
  for(const s of [-1,1]) {
    const strap=part(horse,'stirrup',[s*.23,.32,-.02],'mount-rein')
    end.set(s*.175,-.395,.102)
    strap.scale.set(1.38,end.length(),1.38)
    strap.quaternion.setFromUnitVectors(up,end.normalize())
    const tread=part(horse,'tread',[s*.405,-.075,.082],'mount-rein')
    tread.rotation.z=s*Math.PI/2
    tread.scale.set(1.7,.146,1.7)
  }
  const pose=seatRider(horse,leader,knife)
  root.add(mount.root)
  mount.root.scale.setScalar(1.08)
  return battle=>{
    const {x,z,yaw,speed}=battle.hero
    mount.root.position.set(x,height(x,z),z)
    mount.root.rotation.set(Math.atan(height(x,z)-height(x,z+1)),yaw,0)
    mount.animate(battle.time,speed)
    for (const strap of reins) {
      end.set(Math.sign(strap.position.x)*.115,.35,.196).sub(strap.position)
      strap.scale.y=end.length()
      strap.quaternion.setFromUnitVectors(up,end.normalize())
    }
    return pose(battle)
  }
}

// Dye the wool on local copies. Keep the original brass, skin and steel.
function uniform(name,ally) {
  const shape=model(name).clone(), {position,color}=shape.attributes
  const wool=new Color(ally ? 0x119d8e : 0xde382a)
  for (let i=0;i<color.count;i++) {
    const r=color.getX(i), g=color.getY(i), b=color.getZ(i)
    const crown=name==='infantry-head'
    if (crown) {
      if (position.getY(i)<.17 || b<r) continue
    } else if (name==='gar-rifle-defender') {
      if (b<g || r<b || r<.042) continue
    } else if (g<r*3 || b<.035) continue
    const k=crown ? .77+g*10 : Math.min(1.32,.42+Math.max(r,g,b)*4)
    color.setXYZ(i,wool.r*k,wool.g*k,wool.b*k)
  }
  return shape
}

function infantry(root,ally) {
  const coat=uniform('gar-rifle-defender',ally)
  const arm=uniform(ally ? 'guard-arm' : 'infantry-arm',ally)
  const sword=uniform('mount-sabre-arm',ally)
  const hat=ally ? model('gar-cannon-head') : uniform('infantry-head',false)
  const kind=ally ? 'guard' : 'infantry'
  function recruit(index) {
    const unit=createUnit(kind,index)
    const body=unit.root.getObjectByName(kind)
    body.geometry=coat
    body.getObjectByName(kind+'-arm').geometry=arm
    const head=body.getObjectByName(kind+'-head')
    head.geometry=hat
    head.position.y=.325
    const sabre=part(body,'mount-sabre-arm',[.17,.25,0])
    sabre.geometry=sword
    root.add(unit.root)
    unit.root.scale.setScalar(1.13)
    return {unit,body,sabre}
  }
  const pool=[]
  return (fighters,time)=>{
    for(let i=0;i<Math.max(pool.length,fighters.length);i++) {
      const {unit,body,sabre}=pool[i]??=recruit(i)
      const fighter=fighters[i]
      unit.root.visible=!!fighter && fighter.hp>0
      if(!unit.root.visible) continue
      const {x,z,yaw,speed,lastAttack}=fighter
      unit.root.position.set(x,height(x,z),z)
      unit.root.rotation.y=yaw
      unit.animate(time,speed)
      const swing=Math.sin(Math.PI*Math.min(1,(time-lastAttack)/.47))
      const breath=Math.sin(time*3+i*2.4)
      body.rotation.x+=.23*swing+.025*breath
      body.rotation.y-=.31*swing
      sabre.rotation.set(.24+1.06*swing+.115*breath,-.24*swing,-.19+.44*swing)
    }
  }
}

export function createPeople(root,leader,knife) {
  const ride=mounted(root,leader,knife)
  const defend=infantry(root,true), advance=infantry(root,false)
  return battle=>{
    defend(battle.guards,battle.time)
    advance(battle.enemies,battle.time)
    return ride(battle)
  }
}
