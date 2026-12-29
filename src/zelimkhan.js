import { AnimationClip, AnimationMixer, Group, LoopOnce, MathUtils, Quaternion, Vector3 } from 'three'

// The two loops were authored in place, at 5.2 and 8.4 map units per second.
const runSpeed = 5.2, sprintSpeed = 8.4

export function createZelimkhan({scene, animations}, shalta) {
  const root = new Group()
  scene.scale.setScalar(.75) // Match the other heroes in the portrait camera and on the map.
  root.add(scene)
  scene.traverse(part=>{
    if (part.isMesh) part.castShadow = part.receiveShadow = true
  })
  const rifle = scene.getObjectByName('Rifle')
  const pistol = scene.getObjectByName('Pistol')
  const rifleBone = scene.getObjectByName('weapon_rifle')
  const pistolBone = scene.getObjectByName('weapon_pistol')
  if (shalta) {
    // The belt rides on the pelvis bone, so the dagger hangs there at the front-left.
    const dagger = shalta.scene.getObjectByName('Shalta')
    dagger.position.set(.098,.116,.136)
    // The rosettes face out (+Z) and the tip clears the flaring coat.
    dagger.rotation.set(-.21,.08,.8)
    dagger.scale.setScalar(.95)
    dagger.traverse(part=>{
      if (part.isMesh) part.castShadow = part.receiveShadow = true
    })
    scene.getObjectByName('pelvis').add(dagger)
  }
  // The pistol hangs from the pelvis, but must turn with the chest when drawn.
  const pelvis = scene.getObjectByName('pelvis')
  const aim = new Group()
  pelvis.add(aim)
  aim.add(scene.getObjectByName('chest'),pistolBone)
  const mixer = new AnimationMixer(scene)
  const actions = {}, strides = {}
  for (const {name,duration,tracks} of animations) {
    const upper = [], lower = []
    for (const track of tracks) {
      if (/^(root|pelvis|thigh|shin|foot|hem)/.test(track.name)) lower.push(track)
      else upper.push(track)
    }
    actions[name] = mixer.clipAction(new AnimationClip(name,duration,upper))
    strides[name] = mixer.clipAction(new AnimationClip(name,duration,lower))
    if (name.includes('Shoot')) for (const action of [actions[name],strides[name]]) {
      action.setLoop(LoopOnce,1)
      action.clampWhenFinished = true
    }
  }
  const shotHips = strides.RunShootPistol.getClip().tracks.find(t=>t.name==='pelvis.quaternion').createInterpolant()
  const orientation = new Quaternion(), vertical = new Vector3(0,0,1)
  let current, gait, lastTime, lastSpeed, heading, recoverAt, detailed=false
  // The GLB animates both carries, including a lowered rifle during the
  // pistol shot. Only submit the holstered meshes for a close view.
  function equipment(close) {
    const changed = detailed!==close
    detailed = close
    rifle.visible = close || current===actions.ShootRifle
    pistol.visible = close || current===actions.ShootPistol || current===actions.RunShootPistol
    return changed
  }

  function blend(previous, action, phase=0) {
    if (previous===action) return action
    previous.fadeOut(.11)
    action.reset().fadeIn(.11).play()
    action.time = phase*action.getClip().duration
    return action
  }

  function turnToTarget() {
    // Keep the authored shoulder and pistol orientation over the running hips.
    // In the rig's root coordinates the vertical axis is Z.
    const turn = heading-root.rotation.y
    orientation.setFromAxisAngle(vertical,Math.atan2(Math.sin(turn),Math.cos(turn)))
    aim.quaternion.copy(pelvis.quaternion).invert().multiply(orientation)
      .multiply(orientation.fromArray(shotHips.evaluate(current.time)))
    aim.quaternion.slerp(orientation.identity(),MathUtils.smoothstep(lastTime,recoverAt-.24,recoverAt))
  }

  function reset() {
    lastTime = lastSpeed = 0
    mixer.stopAllAction()
    aim.quaternion.identity()
    current = actions.Idle.reset().play()
    gait = strides.Idle.reset().play()
    mixer.update(0)
    equipment(detailed)
  }

  function attack(time, distance, boosted, runningTarget) {
    if (runningTarget) animate(time,lastSpeed || runSpeed)
    else lastTime = time
    const close = !!runningTarget || boosted || distance<=2.4
    const name = runningTarget ? 'RunShootPistol' : close ? 'ShootPistol' : 'ShootRifle'
    // The clips include a lead-in. The combat event is already the release.
    const release = runningTarget ? .18 : close ? .22 : .24
    // Cancel an unfinished fade too, or the previous carry pulls the muzzle down.
    for (const action of Object.values(actions)) action.stop()
    current = actions[name].reset().play()
    current.time = release*current.getClip().duration
    current.timeScale = boosted ? 1.45 : 1
    recoverAt = time + (current.getClip().duration-current.time+.08)/current.timeScale
    if (runningTarget) {
      heading = Math.atan2(runningTarget.x-root.position.x,runningTarget.z-root.position.z)
    } else {
      for (const action of Object.values(strides)) action.stop()
      gait = strides[name].reset().play()
      gait.time = current.time
      gait.timeScale = current.timeScale
      aim.quaternion.identity()
    }
    // Sample the barrel tip in the firing pose, before recoil moves the weapon.
    mixer.update(0)
    if (runningTarget) turnToTarget()
    equipment(detailed)
    const tip = close ? pistolBone.localToWorld(new Vector3(0,.32,.071))
      : rifleBone.localToWorld(new Vector3(0,.803,.057))
    return {x:tip.x, y:tip.y, z:tip.z, weapon:close ? 'pistol' : 'rifle'}
  }

  function animate(time, speed=0) {
    const dt = Math.max(0,time-lastTime)
    lastTime = time
    lastSpeed = speed
    const runningShot=current===actions.RunShootPistol
    const finished=time>=recoverAt
    if (speed || runningShot || current.loop!==LoopOnce || finished) {
      const name = speed>runSpeed ? 'Sprint' : speed ? 'Run' : 'Idle'
      const phase = gait===strides.Run || gait===strides.Sprint ? gait.time/gait.getClip().duration : 0
      gait = blend(gait,strides[name],speed ? phase : 0)
      gait.timeScale = speed ? speed/(speed>runSpeed ? sprintSpeed : runSpeed) : 1
      if (!runningShot || finished) {
        current = blend(current,actions[name],gait.time/gait.getClip().duration)
        current.timeScale = gait.timeScale
        equipment(detailed)
      }
    }
    mixer.update(dt)
    if (current===actions.RunShootPistol) turnToTarget()
    else aim.quaternion.identity()
  }

  reset()
  return {root, animate, attack, reset, equipment}
}
