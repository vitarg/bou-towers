import { AnimationMixer, Group, LoopOnce, MathUtils, Quaternion, Vector3 } from 'three'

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
    dagger.position.set(.105,.115,.082)
    // Rosette turned outward along the belt, grip tilted forward and the
    // scabbard swung away from the flaring chokha skirt.
    dagger.quaternion.setFromAxisAngle(new Vector3(1,0,0),.21)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-2.52))
      .premultiply(new Quaternion().setFromAxisAngle(new Vector3(.75,0,-.66),-.55))
    dagger.scale.setScalar(.85)
    dagger.traverse(part=>{
      if (part.isMesh) part.castShadow = part.receiveShadow = true
    })
    scene.getObjectByName('pelvis').add(dagger)
  }
  const mixer = new AnimationMixer(scene)
  const actions = Object.fromEntries(animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  for (const action of [actions.ShootPistol,actions.ShootRifle,actions.RunShootPistol]) {
    action.setLoop(LoopOnce,1)
    action.clampWhenFinished = true
  }
  let current, lastTime, heading, detailed=false
  // The GLB animates both carries, including a lowered rifle during the
  // pistol shot. Only submit the holstered meshes for a close view.
  function equipment(close) {
    const changed = detailed!==close
    detailed = close
    rifle.visible = close || current===actions.ShootRifle
    pistol.visible = close || current===actions.ShootPistol || current===actions.RunShootPistol
    return changed
  }

  function play(action, fade=0) {
    if (fade && current===action) return
    if (fade) current.fadeOut(fade)
    else mixer.stopAllAction()
    scene.rotation.y=0
    current = action.reset().play()
    if (fade) current.fadeIn(fade)
    equipment(detailed)
  }

  function reset() {
    lastTime = 0
    play(actions.Idle)
    mixer.update(0)
  }

  function attack(time, distance, boosted, runningTarget) {
    lastTime = time
    const close = !!runningTarget || boosted || distance<=2.4
    play(runningTarget ? actions.RunShootPistol : close ? actions.ShootPistol : actions.ShootRifle)
    if(runningTarget){
      heading=Math.atan2(runningTarget.x-root.position.x,runningTarget.z-root.position.z)
      scene.rotation.y=heading-root.rotation.y
    }
    current.timeScale = boosted ? 1.45 : 1
    // Sample the barrel tip in the firing pose, before recoil moves the weapon.
    mixer.update(0)
    const tip = close ? pistolBone.localToWorld(new Vector3(0,.32,.071))
      : rifleBone.localToWorld(new Vector3(0,.803,.057))
    return {x:tip.x, y:tip.y, z:tip.z, weapon:close ? 'pistol' : 'rifle'}
  }

  function animate(time, speed=0) {
    const dt = Math.max(0,time-lastTime)
    lastTime = time
    const runningShot=current===actions.RunShootPistol
    if(runningShot)current.timeScale=speed/runSpeed
    const next=current.time+dt*current.timeScale
    const finished=next>=current.getClip().duration
    if (runningShot && speed>0 && !finished) {
      // Keep the walk direction on the root. Turn back into the stride after recoil.
      const turn=heading-root.rotation.y
      scene.rotation.y=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-MathUtils.smoothstep(next,.08,.39))
    } else if (speed>0) {
      const sprint = speed>runSpeed
      play(sprint ? actions.Sprint : actions.Run, .08)
      current.timeScale = speed/(sprint ? sprintSpeed : runSpeed)
    } else if (runningShot || current.loop!==LoopOnce || finished) {
      play(actions.Idle,.08)
    }
    mixer.update(dt)
  }

  reset()
  return {root, animate, attack, reset, equipment}
}
