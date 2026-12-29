import { MathUtils, Vector3 } from 'three'
import { createZelimkhan } from '../zelimkhan.js'
import { part, group, stride, tau } from './rig.js'

// Both hands turn together. The jug pivots between its handles to scoop or pour.
export function createVillager(potter = false) {
  const root = group()
  const outfit = potter ? 'potter-coat' : 'villager'
  const body = part(root, outfit, [0,.25,0])
  const head = part(body, outfit+'-head', [0,.202,0])
  const arms = part(body, outfit+'-arms', [0,.186,0])
  const jug = part(arms, 'water-jug', [0,-.155,.18], potter ? 'potter-jug' : 'water-jug')
  const water = part(jug, 'jug-water', [0,.081,0])
  const legs = [-1,1].map(s => {
    const thigh = part(root, outfit+'-thigh', [s*.048,.25,0])
    const calf = part(thigh, 'villager-calf', [0,-.119,0])
    return {s,thigh,calf}
  })

  function animate(phase, walking, slope, lift, dip, full) {
    const wave = Math.sin(phase)*walking
    body.position.y = .248 - .014*wave*wave
    body.rotation.x = .055*walking + .52*dip
    head.rotation.x = -.36*dip
    arms.rotation.x = -1.12*lift - .46*dip
    jug.rotation.x = -body.rotation.x - arms.rotation.x + 1.94*dip
    water.visible = full
    for (const {s,thigh,calf} of legs) {
      const swing = Math.max(0,s*Math.cos(phase))*walking
      const z = .097*s*wave
      thigh.position.y = body.position.y
      stride(thigh,calf,.119,.106,body.position.y-.023-.058*swing-z*slope,z,1)
    }
  }
  return {root, animate}
}

export function createHero(kind, zelimkhan, shalta) {
  if (kind === 'zelimkhan') return createZelimkhan(zelimkhan, shalta)
  const root = group(), figure = group(root)
  figure.scale.set(1.22*1.12,1.22,1.22)
  const body = part(figure, 'idris-coat', [0,.395,0])
  const cap = part(body, 'idris-head', [0,.326,.022])
  const arm = part(body, 'idris-gun', [-.189,.264,0])
  arm.rotation.order = 'YXZ'
  const muzzle = group(arm, 0,.048,.595)
  const freeArm = part(body, 'idris-sleeve', [.189,.264,0])
  const limbs = [-1,1].map(s => {
    const thigh = part(figure, 'hero-thigh', [s*.083,.395,0], 'idris-thigh')
    const calf = part(thigh, 'hero-boot', [0,-.187,0], 'idris-boot')
    const foot = part(calf, 'hero-foot', [0,-.173,0], 'idris-foot')
    return {s,thigh,calf,foot}
  })

  let heading = 0, pitch = 0, yaw = 0
  function fire(time, target, speed) {
    // Aim in the scaled figure's coordinates, without changing the direction of travel.
    heading = Math.atan2(target.x-root.position.x,target.z-root.position.z)
    figure.rotation.y = heading-root.rotation.y
    const local = figure.worldToLocal(target)
    const range = Math.max(.65,local.z)
    yaw = Math.atan2(-arm.position.x-muzzle.position.x,range)
    pitch = MathUtils.clamp(Math.atan2(.395+arm.position.y+muzzle.position.y-local.y,range),-.45,.55)
    animate(time,speed,1)
    const {x,y,z} = muzzle.getWorldPosition(new Vector3())
    return {x,y,z,weapon:'pistol'}
  }

  let phase = 0, lastTime = 0
  function animate(time, speed = 0, action = 0) {
    const moving = Math.min(1,speed/3)
    phase = (phase + (time-lastTime)*Math.min(23,speed*3.2)) % tau
    lastTime = time
    const wave = Math.sin(phase)*moving
    const hold = MathUtils.smoothstep(action,0,.65)
    const kick = action>.5 ? Math.sin(tau*(1-action)) : 0
    const turn = heading-root.rotation.y
    figure.rotation.y = Math.atan2(Math.sin(turn),Math.cos(turn))*hold
    const y = body.position.y = .395 - .054*wave*wave*(1-hold)
    body.rotation.set((.013*Math.sin(2.4*time)+.126*moving)*(1-hold),.134*wave*(1-hold),.035*wave*(1-hold))
    body.position.z = -.024*kick
    cap.rotation.y = .075*Math.sin(time*1.75)-body.rotation.y
    const lowered = .99-.22*moving-.23*wave
    arm.rotation.set(lowered*(1-hold)+pitch*hold-kick*.21,yaw*hold-.14*(1-hold),0)
    freeArm.rotation.set(wave*.69,.17,.136)
    for (const {s,thigh,calf,foot} of limbs) {
      thigh.position.y = y
      const swing = Math.max(0,s*Math.cos(phase))*moving
      stride(thigh,calf,.187,.173,y-.036-.099*swing,s*.177*wave,1)
      foot.rotation.x = .27*swing - thigh.rotation.x - calf.rotation.x
    }
  }
  animate(0)
  return {root, animate, fire, muzzle}
}
