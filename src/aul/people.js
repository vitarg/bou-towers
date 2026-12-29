import { AnimationMixer, Color, Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { model } from '../models.js'
import { createUnit } from '../units.js'
import { part, up } from '../units/rig.js'
import { height } from './map.js'

const { smoothstep } = MathUtils
const pulse=(t,start,peak,end)=>smoothstep(t,start,peak)-smoothstep(t,peak,end)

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
  let mark, seen=-Infinity, previous=-Infinity, twist=0, tilt=0, roll=0
  return ({hero,target,time},hitAge)=>{
    const moving=Math.min(1,hero.speed/5)
    const sway=Math.sin(time*2.7)
    const age=Math.max(0,Math.min(time-hero.lastAttack,10-hero.cooldown))
    const kick=pulse(age,0,.05,.255)
    const settle=pulse(age,.13,.255,.42)
    const flinch=pulse(hitAge,0,.07,.29)
    const wound=hero.wounded>0 && hitAge>=0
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
      pitch=Math.min(.59,Math.atan2(drop,Math.hypot(dx,dz)))
    }
    // Follow the next target smoothly, but line up the shot on the firing
    // frame. The rifle rests across the body at .62 radians.
    const dt=time-previous
    previous=time
    const follow=dt<0 || age<=dt ? 1 : 1-Math.exp(-13*dt*smoothstep(age,.18,.4))
    twist=MathUtils.lerp(twist,Math.atan2(Math.sin(yaw-.62),Math.cos(yaw-.62)),follow)
    tilt=MathUtils.lerp(tilt,wound ? .47 : pitch*.61,follow)
    roll=MathUtils.lerp(roll,wound ? -.23 : 0,follow)
    // Share far turns with the hips, keeping both boots in the stirrups.
    const seat=MathUtils.clamp(twist*.26,-.64,.64)
    rider.rotation.y=seat
    for (const {thigh,rest} of legs) thigh.quaternion.setFromAxisAngle(up,-seat).multiply(rest)
    rider.position.set(0,-.183-.26*horse.rotation.x,-.054)
    const aim=.62+MathUtils.clamp(twist-seat,-1.86,1.86)
    // Keep the muzzle above the ears on the way across to a new target.
    const elevation=wound ? tilt : Math.min(tilt,(-.15+Math.abs(aim+seat)*.55)*.61)
    turn.set(elevation-.21*kick+.026*settle+.022*sway-.1*flinch,aim,roll-.035*kick+.13*flinch)
    chest.quaternion.setFromEuler(turn).multiply(grip)
    // Let the cloak trail over the blanket even when turning to fire.
    wind.setFromEuler(turn.set(-2.01+.23*moving+.05*sway+.09*pulse(age,.03,.13,.39),.39*twist+.06*sway,0))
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
  return (battle,hitAge)=>{
    const {x,z,yaw,speed}=battle.hero
    mount.root.position.set(x,height(x,z),z)
    const tilt=Math.atan(height(x,z-.5)-height(x,z+.5))
    mount.root.rotation.set(tilt,yaw,0)
    mount.animate(battle.time,speed)
    for (const strap of reins) {
      end.set(Math.sign(strap.position.x)*.115,.35,.196).sub(strap.position)
      strap.scale.y=end.length()
      strap.quaternion.setFromUnitVectors(up,end.normalize())
    }
    return pose(battle,hitAge)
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

function infantry(root,ally,hits,heavy=false) {
  const coat=uniform('gar-rifle-defender',ally)
  const arm=uniform(ally ? 'guard-arm' : 'infantry-arm',ally)
  const sword=uniform('mount-sabre-arm',ally)
  const hat=ally ? model('gar-cannon-head') : uniform('infantry-head',false)
  const shield=heavy && model('buckler').clone()
  if(shield){
    const color=shield.attributes.color
    for(let i=0;i<color.count;i++){
      const g=color.getY(i)
      if(g>color.getX(i)*3)color.setXYZ(i,g*2.7,g*.24,g*.28)
    }
  }
  const kind=ally || heavy ? 'guard' : 'infantry'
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
    unit.root.scale.setScalar(heavy?1.38:1.13)
    if(heavy) {
      unit.shield.geometry=shield
      unit.shield.scale.set(1.32,1.36,1)
      head.scale.set(1.16,1.21,1.16)
    }
    return {unit,body,sabre,head,seed:index*2.4}
  }
  const pool=[], fallDuration=.66
  return (fighters,time)=>{
    // The battle removes casualties immediately. Keep the figure until
    // the blade makes contact and the shoulder has settled on the ground.
    for (const slot of pool) {
      const {fighter}=slot
      if (!fighter) continue
      const impact=hits.get(fighter.actor??fighter)
      if (fighter.hp ? fighters.includes(fighter) : time>=impact-.11 && time<impact+fallDuration) continue
      slot.fighter=null
      slot.unit.root.visible=false
    }
    // Keep each survivor's stride and sword hand when a neighbour falls.
    for (const fighter of fighters) {
      if (!fighter.hp || !!fighter.heavy!==heavy || pool.some(p=>p.fighter===fighter)) continue
      let slot=pool.find(p=>!p.fighter)
      if (!slot) {
        slot=recruit(pool.length)
        pool.push(slot)
      }
      slot.fighter=fighter
      slot.unit.root.visible=true
    }
    for (const slot of pool) {
      const {unit,body,sabre,head,seed,fighter}=slot
      if (!fighter) continue
      const hitAge=time-(hits.get(fighter.actor??fighter)??-Infinity)
      const death=fighter.hp ? 0 : Math.max(0,hitAge/fallDuration)
      const fall=smoothstep(death,.14,.82)
      const {x,z,yaw,speed,lastAttack}=fighter
      unit.root.position.set(x,height(x,z),z)
      unit.root.rotation.set(fall*Math.atan(height(x,z)-height(x,z+1)),yaw,0)
      const k=unit.root.scale.x, sin=k*Math.sin(yaw), cos=k*Math.cos(yaw)
      const floor=(along,across)=>(1-fall)*(height(x+along*sin+across*cos,z+along*cos-across*sin)-unit.root.position.y)/k
      unit.animate(time,fighter.hp ? speed : 0,.68*pulse(hitAge,0,.048,.22),death,null,floor)

      // The shoulders lead the cut. Bring the sabre back low and outside
      // the target instead of playing the strike backwards.
      const age=time-lastAttack
      const wind=pulse(age,0,.032,.082)
      const lean=smoothstep(age,.017,.127)-smoothstep(age,.187,.48)
      const slash=smoothstep(age,.03,.142)-smoothstep(age,.18,.55)
      const draw=pulse(age,.145,.32,.6)
      const breath=.085*Math.sin(time*3+seed)*(1-lean)
      body.rotation.x+=.165*lean-.05*wind
      body.rotation.y+=.115*wind-.38*lean
      body.rotation.z-=.075*lean
      head.rotation.y+=.26*lean-.08*wind
      sabre.rotation.set(MathUtils.lerp(.24+breath-.41*wind+.89*slash+.24*draw,.84,fall),
        MathUtils.lerp(.16*wind-.18*slash+.65*draw,body.parent.rotation.z>0 ? -.72 : -.31,fall),
        MathUtils.lerp(-.19+.29*wind+.44*slash-.21*draw,.04,fall),'YXZ')
    }
  }
}

export function createPeople(root,leader,knife) {
  const hits=new WeakMap()
  const ride=mounted(root,leader,knife)
  const defend=infantry(root,true,hits), advance=infantry(root,false,hits)
  const armored=infantry(root,false,hits,true)
  function people(battle) {
    defend(battle.guards,battle.time)
    advance(battle.enemies,battle.time)
    armored(battle.enemies,battle.time)
    return ride(battle,battle.time-(hits.get(battle.hero.actor??battle.hero)??-Infinity))
  }
  people.hit=(target,time)=>hits.set(target,time)
  return people
}
