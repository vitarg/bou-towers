import { MathUtils, Vector3 } from 'three'
import { createZelimkhan } from '../zelimkhan.js'
import { part, group, stride, tau } from './rig.js'

// During contact the foot travels back at the speed of the ground. Only
// the airborne part of the step carries it forward to the next footprint.
function stepAt(phase, side, contact) {
  const t = (phase + (side < 0 ? .5 : 0)) % 1
  const swing = Math.max(0,(t-contact)/(1-contact))
  return {reach:contact/2-t+MathUtils.smoothstep(swing,0,1), swing}
}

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
    const shift = Math.cos(phase)*walking
    body.position.y = .248 - .023*wave*wave
    body.position.x = -.009*shift
    body.rotation.x = .055*walking + .52*dip
    body.rotation.y = .085*wave
    head.rotation.x = -.36*dip
    head.rotation.y = -.06*wave
    arms.rotation.x = -1.12*lift - .46*dip - .045*wave*wave
    jug.rotation.x = -body.rotation.x - arms.rotation.x + 1.94*dip
    water.visible = full
    for (const {s,thigh,calf} of legs) {
      const {reach,swing} = stepAt(phase/tau+.75,s,.5)
      const z = (potter ? .413 : .369)*reach*walking
      const rise = .065*Math.sin(Math.PI*swing)*walking
      thigh.position.y = body.position.y
      // The villager's shoe and shin are a single mesh. Account for the
      // heel and toe as the boot rolls over the ground or the stairs.
      const down = body.position.y-rise-z*slope
      stride(thigh,calf,.119,.106,down-.023-.039*walking,z,1)
      const angle = thigh.rotation.x+calf.rotation.x
      const tilt = Math.sin(angle)+slope*Math.cos(angle)
      const sole = .023*(Math.cos(angle)-slope*Math.sin(angle))+Math.max(.077*tilt,-.045*tilt)
      stride(thigh,calf,.119,.106,down-sole,z,1)
    }
  }
  return {root, animate}
}

export function createHero(kind, zelimkhan, shalta) {
  if (kind === 'zelimkhan') return createZelimkhan(zelimkhan, shalta)
  const root = group(), figure = group(root)
  figure.scale.set(1.22*1.12,1.22,1.22)
  const body = part(figure, 'idris-coat', [0,.395,0])
  body.rotation.order = 'YXZ'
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

  let heading = 0, pitch = 0, yaw = 0, lastShot = -Infinity
  function fire(time, target, speed) {
    heading = Math.atan2(target.x-root.position.x,target.z-root.position.z)
    animate(time,speed,1,target)
    const {x,y,z} = muzzle.getWorldPosition(new Vector3())
    return {x,y,z,weapon:'pistol'}
  }

  let phase = 0, lastTime = 0, run = 0
  function animate(time, speed = 0, action = 0, target) {
    if (time < lastTime) {
      phase = run = lastTime = 0
      lastShot = -Infinity
    }
    const dt = time-lastTime
    lastTime = time
    const length = 1.28
    phase = (phase + dt*speed/(length*figure.scale.z*root.scale.z)) % 1
    run = MathUtils.clamp(run + (speed ? dt/.11 : -dt/.15),0,1)
    const moving = MathUtils.smoothstep(run,0,1)
    const wave = Math.cos(tau*phase+.6)*moving
    if (target) lastShot = time
    const hold = 1-MathUtils.smoothstep(time-lastShot,.25,.54)
    const kick = MathUtils.smoothstep(1-action,0,.15)*MathUtils.smoothstep(action,.28,.85)
    const turn = heading-root.rotation.y
    const twist = MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-1.35,1.35)
    const y = body.position.y = .395 - moving*(.048+.028*Math.sin(2*tau*phase))
    body.rotation.set((.018*Math.sin(2.4*time)+.16*moving)*(1-hold)-.06*kick,
      twist*hold+.14*wave*(1-hold),.044*wave*(1-hold))
    body.position.z = -.024*kick
    cap.rotation.y = (.075*Math.sin(time*1.75)-.14*wave)*(1-hold)+.18*twist*hold
    if (target) {
      // Aim from the moving shoulder. The boots and hips keep following the path.
      const local = body.worldToLocal(target.clone()).sub(arm.position)
      yaw = Math.atan2(local.x,local.z)
      const range = Math.max(.65,Math.hypot(local.x,local.z))
      pitch = MathUtils.clamp(Math.atan2(muzzle.position.y-local.y,range),-.45,.55)
    }
    const lowered = MathUtils.lerp(.34,.99-.22*moving-.23*wave,MathUtils.smoothstep(time-lastShot,.42,.8))
    arm.rotation.set(lowered*(1-hold)+pitch*hold-kick*.21,yaw*hold-.14*(1-hold),0)
    freeArm.rotation.set(wave*.73*(1-.65*hold)+.13*kick,.17,.136)
    for (const {s,thigh,calf,foot} of limbs) {
      thigh.position.y = y
      const {reach,swing} = stepAt(phase,s,.25)
      const lift = Math.sin(Math.PI*swing)*moving
      const curl = Math.cos(Math.PI*swing)
      stride(thigh,calf,.187,.173,y-.035-lift*(.197+.012*curl),length*reach*moving,1)
      foot.rotation.x = lift*(.27+.54*curl) - thigh.rotation.x - calf.rotation.x
    }
  }
  animate(0)
  return {root, animate, fire, muzzle}
}
