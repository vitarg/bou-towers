import { AnimationMixer, Group, LoopOnce } from 'three'

// The two loops were authored in place, at 5.2 and 8.4 map units per second.
const runSpeed = 5.2, sprintSpeed = 8.4

export function createZelimkhan({scene, animations}) {
  const root = new Group()
  scene.scale.setScalar(.75) // Match the other heroes in the portrait camera and on the map.
  root.add(scene)
  scene.traverse(part=>{
    if (part.isMesh) part.castShadow = part.receiveShadow = true
  })
  const rifle = scene.getObjectByName('Rifle')
  const pistol = scene.getObjectByName('Pistol')
  const mixer = new AnimationMixer(scene)
  const actions = Object.fromEntries(animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  for (const action of [actions.ShootPistol,actions.ShootRifle]) {
    action.setLoop(LoopOnce,1)
    action.clampWhenFinished = true
  }
  let current, lastTime

  function play(action, fade=0) {
    if (fade && current===action) return
    if (fade) current.fadeOut(fade)
    else mixer.stopAllAction()
    current = action.reset().play()
    if (fade) current.fadeIn(fade)
    rifle.visible = action===actions.ShootRifle
    pistol.visible = action===actions.ShootPistol
  }

  function reset() {
    lastTime = 0
    play(actions.Idle)
    mixer.update(0)
  }

  function attack(time, distance, boosted) {
    lastTime = time
    play(boosted || distance<=2.4 ? actions.ShootPistol : actions.ShootRifle)
    current.timeScale = boosted ? 1.45 : 1
  }

  function animate(time, speed=0) {
    const dt = Math.max(0,time-lastTime)
    lastTime = time
    if (speed>0) {
      const sprint = speed>runSpeed
      play(sprint ? actions.Sprint : actions.Run, .08)
      current.timeScale = speed/(sprint ? sprintSpeed : runSpeed)
    } else if (current.loop!==LoopOnce || current.time+dt*current.timeScale>=current.getClip().duration) {
      play(actions.Idle,.08)
    }
    mixer.update(dt)
  }

  reset()
  return {root, animate, attack, reset}
}
