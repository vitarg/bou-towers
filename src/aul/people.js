import { AnimationMixer, Color, Euler, MathUtils, Quaternion, ReplaceStencilOp, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { model } from '../models.js'
import { dressCostume, markCostume } from '../argun/materials.js'
import { paint } from '../argun/surfaces.js'
import { underSky } from './atmosphere.js'
import { createUnit, unitMaterials } from '../units.js'
import { part, up } from '../units/rig.js'
import { height } from './map.js'

const { smoothstep } = MathUtils
const pulse=(t,start,peak,end)=>smoothstep(t,start,peak)-smoothstep(t,peak,end)
export const meleeDelay=source=>source.heavy ? .22 : .1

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
  let mark, seen=-Infinity, previous=-Infinity, twist=0, tilt=0, roll=0, pace=0, weight=0
  return ({hero,target,time},hitAge,brace,impact)=>{
    const dt=time-previous
    previous=time
    // The rider gets up in the stirrups first. His weight catches up
    // with the horse a little later, reversing the shift when braking.
    pace=MathUtils.lerp(pace,Math.min(1,hero.speed/5),dt<0 ? 1 : 1-Math.exp(-19*dt))
    weight=MathUtils.lerp(weight,pace,dt<0 ? 1 : 1-Math.exp(-5*dt))
    const push=pace-weight
    const drive=.16*pace+.23*push+.095*brace-.18*impact
    const bank=horse.rotation.z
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
    let yaw=.56+.34*pace, pitch=-.27
    if (mark && !wound) {
      const dx=mark.x-hero.x, dz=mark.z-hero.z
      const angle=Math.atan2(dx,dz)-hero.yaw
      yaw=Math.atan2(Math.sin(angle),Math.cos(angle))
      const drop=height(hero.x,hero.z)-height(mark.x,mark.z)+.9
      pitch=Math.min(.59,Math.atan2(drop,Math.hypot(dx,dz)))
    }
    // Follow the next target smoothly, but line up the shot on the firing
    // frame. The rifle rests across the body at .62 radians.
    const follow=dt<0 || age<=dt ? 1 : 1-Math.exp(-13*dt*smoothstep(age,.18,.4))
    twist=MathUtils.lerp(twist,Math.atan2(Math.sin(yaw-.62),Math.cos(yaw-.62)),follow)
    // Lean along the horse's heading even with the rifle across the chest.
    const bend=mark ? .5*drive : drive
    tilt=MathUtils.lerp(tilt,wound ? .47 : pitch*.61+Math.cos(yaw)*bend,follow)
    roll=MathUtils.lerp(roll,wound ? -.23 : Math.sin(yaw)*bend,follow)
    // Share far turns with the hips, keeping both boots in the stirrups.
    const seat=MathUtils.clamp(twist*.26,-.64,.64)
    rider.rotation.y=seat
    for (const {thigh,rest} of legs) thigh.quaternion.setFromAxisAngle(up,-seat).multiply(rest)
    rider.position.set(-.08*bank,-.183-.26*horse.rotation.x+.014*pace,-.054+.09*drive-.025*impact)
    const aim=.62+MathUtils.clamp(twist-seat,-1.86,1.86)
    // Keep the muzzle above the ears on the way across to a new target.
    const elevation=wound ? tilt : Math.min(tilt,(-.15+Math.abs(aim+seat)*.55)*.61)
    turn.set(elevation-.21*kick+.026*settle+.022*sway-.14*flinch,aim,
      roll+.55*bank-.035*kick+.2*flinch)
    chest.quaternion.setFromEuler(turn).multiply(grip)
    // Let the cloak trail over the blanket even when turning to fire.
    wind.setFromEuler(turn.set(-2.01+.32*pace+.05*sway+.09*pulse(age,.03,.13,.39),.39*twist+.06*sway+.6*bank,0))
    cape.quaternion.copy(chest.quaternion).invert().multiply(wind)
    barrel.updateWorldMatrix(true,false)
    return tip.set(0,.803,.057).applyMatrix4(barrel.matrixWorld)
  }
}

function mounted(root,leader,knife,dress,colors) {
  const mount=createUnit('officer',0,colors)
  const horse=mount.root.getObjectByName('officer-horse')
  const neck=horse.getObjectByName('officer-neck')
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
  dress(mount.root)
  root.add(mount.root)
  mount.root.scale.setScalar(1.08)
  const point=new Vector3(), normal=new Vector3()
  const k=mount.root.scale.x
  function floor(along,across) {
    // The horse follows the average slope. Solve for each sole separately
    // where the slope changes, moving along the horse's local vertical.
    point.set(across,0,along).multiplyScalar(k).applyQuaternion(mount.root.quaternion).add(mount.root.position)
    let lift=0
    for(let i=0;i<4;i++) {
      const gap=height(point.x,point.z)-point.y
      if(Math.abs(gap)<1e-6)break
      lift+=gap*normal.y
      point.addScaledVector(normal,gap*normal.y)
    }
    return lift/k
  }
  return (battle,hitAge,onHoof)=>{
    const {x,z,yaw,speed,lean=0,run=0,lastCharge=-Infinity}=battle.hero
    mount.root.position.set(x,height(x,z),z)
    const sin=Math.sin(yaw), cos=Math.cos(yaw)
    const tilt=Math.atan(height(x-.5*sin,z-.5*cos)-height(x+.5*sin,z+.5*cos))
    mount.root.rotation.set(tilt,yaw,0,'YXZ')
    normal.copy(up).applyQuaternion(mount.root.quaternion)
    mount.animate(battle.time,speed,.6*pulse(hitAge,0,.07,.29),0,onHoof && ((along,across,age)=>{
      if(age>.1)return
      floor(along,across)
      onHoof(point.x-sin*speed*age,point.z-cos*speed*age,age)
    }),floor)
    // Bank the saddle and turn the neck without rolling the planted legs.
    horse.rotation.z=lean
    horse.position.x=-.26*lean
    neck.rotation.y-=.85*lean
    const age=battle.time-lastCharge
    const brace=Math.max(smoothstep(run,.55,1.55),1-smoothstep(age,0,.2))
    const impact=pulse(age,0,.065,.28)
    neck.rotation.x+=.12*brace+.16*impact
    horse.position.y-=.038*impact
    for (const strap of reins) {
      strap.position.set(Math.sign(strap.position.x)*.16,.295,-.036).applyQuaternion(neck.quaternion).add(neck.position)
      end.set(Math.sign(strap.position.x)*.115,.35,.196).sub(strap.position)
      strap.scale.y=end.length()
      strap.quaternion.setFromUnitVectors(up,end.normalize())
    }
    return pose(battle,hitAge,brace,impact)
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

function infantry(root,ally,hits,colors,heavy=false) {
  const kind=ally || heavy ? 'guard' : 'infantry'
  const coat=uniform('gar-rifle-defender',ally)
  const arm=uniform(kind+'-arm',ally)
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
  const hand=new Vector3(), front=new Vector3(0,0,1), flat=new Quaternion()
  function recruit(index) {
    const unit=createUnit(kind,index,colors)
    const body=unit.root.getObjectByName(kind)
    body.geometry=coat
    const sleeve=body.getObjectByName(kind+'-arm')
    sleeve.geometry=arm
    const head=body.getObjectByName(kind+'-head')
    head.geometry=hat
    head.position.y=.325
    const sabre=part(body,'mount-sabre-arm',[.17,.25,0])
    sabre.geometry=sword
    sabre.material=colors[0]
    root.add(unit.root)
    unit.root.scale.setScalar(heavy?1.38:1.13)
    if(heavy) {
      unit.shield.geometry=shield
      unit.shield.scale.set(1.32,1.36,1)
      head.scale.set(1.16,1.21,1.16)
    }
    return {unit,body,sabre,head,sleeve,seed:index*2.4}
  }
  const pool=[], fallDuration=.66
  return (fighters,time,onStep)=>{
    // The battle removes casualties immediately. Keep the figure until
    // the blade makes contact and the shoulder has settled on the ground.
    for (const slot of pool) {
      const {fighter}=slot
      if (!fighter) continue
      const impact=hits.get(fighter.actor??fighter)?.time
      if (fighter.hp ? fighters.includes(fighter) : time>=impact-.25 && time<impact+fallDuration) continue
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
      const {unit,body,sabre,head,sleeve,seed,fighter}=slot
      if (!fighter) continue
      const hit=hits.get(fighter.actor??fighter)
      const hitAge=time-(hit?.time??-Infinity)
      const death=fighter.hp ? 0 : Math.max(0,hitAge/fallDuration)
      const fall=smoothstep(death,.14,.82)
      const {x,z,yaw,speed,lastAttack}=fighter
      unit.root.position.set(x,height(x,z),z)
      if(fall)unit.root.rotation.set(fall*Math.atan(height(x,z-.5)-height(x,z+.5)),yaw,
        fall*Math.atan(height(x+.5,z)-height(x-.5,z)),'XZY')
      else unit.root.rotation.set(0,yaw,0)
      const k=unit.root.scale.x, sin=k*Math.sin(yaw), cos=k*Math.cos(yaw)
      const floor=(along,across)=>(1-fall)*(height(x+along*sin+across*cos,z+along*cos-across*sin)-unit.root.position.y)/k
      const age=time-lastAttack
      const swing=age-meleeDelay(fighter)+.1
      // When both fighters strike, the cut must still reach its target.
      const hurt=pulse(hitAge,0,.062,.28)*(1-fall)*(1-pulse(swing,.01,.1,.24))
      const stagger=fighter.staggerUntil>time ? smoothstep(hitAge,0,.12)*
        (1-smoothstep(time,fighter.staggerUntil-.22,fighter.staggerUntil))*(1-fall) : 0
      unit.animate(time,fighter.hp ? speed : 0,.68*hurt,death,onStep && ((along,across,age)=>{
        if(age>.1)return
        along-=speed*age/k
        onStep(x+along*sin+across*cos,z+along*cos-across*sin)
      }),floor)

      // The heavy fighter loads the back shoulder longer, cuts just as
      // fast at contact and takes longer to recover the weight of the blade.
      const wind=heavy ? pulse(age,0,.116,.2) : pulse(age,0,.032,.082)
      const lean=smoothstep(swing,.017,.127)-smoothstep(swing,.187,heavy ? .62 : .48)
      const slash=smoothstep(swing,.03,.142)-smoothstep(swing,.18,heavy ? .68 : .55)
      const draw=pulse(swing,.145,heavy ? .4 : .32,heavy ? .79 : .6)
      const slam=heavy ? pulse(swing,.043,.156,.52) : 0
      const breath=.085*Math.sin(time*3+seed)*(1-lean)
      body.rotation.x+=(.165*lean-(heavy ? .17 : .05)*wind+.17*slam)*(1-fall)-.09*hurt-.2*stagger
      body.rotation.y+=((heavy ? .28 : .115)*wind-.38*lean)*(1-fall)+.19*hurt
      body.rotation.z+=.18*stagger-(.075*lean+.05*slam)*(1-fall)
      head.rotation.y+=(.26*lean-.08*wind)*(1-fall)-.15*hurt
      const land=smoothstep(death,.14,.64)
      const side=body.parent.rotation.z
      if(side<0)body.parent.position.y+=land*(unit.shield ? .03 : .078)
      sabre.rotation.set(MathUtils.lerp(.24+breath-(heavy ? .67 : .41)*wind+.89*slash+.24*draw-.26*hurt,.72,land),
        MathUtils.lerp(.16*wind-.18*slash+.65*draw+.26*hurt,-.72,land),
        MathUtils.lerp(-.19+.29*wind+.44*slash-.21*draw,side>0 ? .04 : -.4,land),'YXZ')
      if (unit.shield) {
        const guard=unit.shield
        const block=(hit?.melee ? pulse(hitAge,-.1,-.005,.24) : .6*hurt)*(1-.9*slash)*(1-fall)
        const open=(.35*wind+.6*slash)*(1-fall)
        sleeve.rotation.set(sleeve.rotation.x-.95*block-.23*open,.57*block-.52*open,-.14*block,'YXZ')
        guard.rotation.x+=.39*block-.13*hurt
        guard.rotation.y+=.76*block-.4*open
        if(side>0) {
          // Lay the shield flat before the shoulder reaches the ground.
          sleeve.rotation.y+=.61*land
          const down=hand.set(-Math.sin(side),-Math.cos(side),0).applyQuaternion(flat.copy(body.quaternion).invert())
          guard.quaternion.slerp(flat.setFromUnitVectors(front,down),land)
        }
        // Keep the handle in the palm through a block, a cut and the fall.
        hand.set(-.048,-.079,.163).applyQuaternion(sleeve.quaternion).add(sleeve.position)
        guard.position.set(0,0,.068).applyQuaternion(guard.quaternion).add(hand)
      }
    }
  }
}

export function createPeople(root,leader,knife) {
  // Only the mounted player marks pixels for the buildings drawn later.
  // Keep the campaign and foot soldiers on their own materials.
  function local(base){
    const material=base.clone()
    if(paint.surfaceAtlas.value)dressCostume(material)
    return underSky(material)
  }
  function mountedFinish(base){
    const material=local(base)
    material.stencilWrite=true
    material.stencilRef=1
    material.stencilZPass=ReplaceStencilOp
    return material
  }
  const colors=paint.surfaceAtlas.value?unitMaterials.map(local):unitMaterials
  const saddle=unitMaterials.map(mountedFinish)
  function dress(group) {
    const palette=new Map([[saddle[0],saddle[0]],[unitMaterials[0],saddle[0]]])
    group.traverse(mesh=>{
      if(!mesh.isMesh) return
      const base=mesh.material
      if(base.name==='Pigment') markCostume(mesh.geometry,'Pigment')
      if(!palette.has(base))palette.set(base,mountedFinish(base))
      mesh.material=palette.get(base)
    })
  }
  const ride=mounted(root,leader,knife,dress,saddle)
  const hits=new WeakMap()
  const defend=infantry(root,true,hits,colors),advance=infantry(root,false,hits,colors)
  const armored=infantry(root,false,hits,colors,true)
  function people(battle,onHoof,onStep) {
    defend(battle.guards,battle.time,onStep)
    advance(battle.enemies,battle.time,onStep)
    armored(battle.enemies,battle.time,onStep)
    return ride(battle,battle.time-(hits.get(battle.hero.actor??battle.hero)?.time??-Infinity),onHoof)
  }
  people.hit=(target,time,melee=true)=>hits.set(target,{time,melee})
  return people
}
