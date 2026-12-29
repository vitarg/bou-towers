import * as THREE from 'three'
import { createVillager } from './units.js'

const { clamp, smoothstep } = THREE.MathUtils

export function household(root) {
  // The scenery is disposed on map changes. Keep the fighters' material separate.
  const skin = new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1})
  return (name, apron=false) => {
    const person = createVillager(apron)
    person.root.name = name
    person.root.traverse(node => { if (node.isMesh) node.material = skin })
    root.add(person.root)
    return person
  }
}

// Each trip is sampled from the clock, including the pose at the instant of alarm.
// The only cached values are for skipping identical frames and shadow updates.
export function residents(root, door, lowerDoor, resident=household(root)) {
  const water = door ? waterTrip(resident('water-carrier'), door) : null
  const pots = tendPots(resident('potter',true), lowerDoor)
  let lastTime, lastStart, lastEnd, previousEnd
  return (time, alarm, sound) => {
    if (time < alarm?.start) alarm = undefined
    if (time === lastTime && alarm?.start === lastStart && alarm?.end === lastEnd
      && alarm?.previousEnd === previousEnd) return false
    lastTime = time
    lastStart = alarm?.start
    lastEnd = alarm?.end
    previousEnd = alarm?.previousEnd
    const moved = water?.(time, alarm, sound)
    return pots(time, alarm, sound) || !!moved
  }
}

function threshold(root, door, visible, opening, sound) {
  const angle = opening ? -1.45 * opening : 0
  if (root.visible === visible && door.rotation.y === angle) return false
  if (!door.rotation.y && angle) sound?.('door',door.position)
  if (door.rotation.y && !angle) sound?.('latch',door.position)
  door.rotation.y = angle
  root.visible = visible
  return true
}

function waterTrip({root, animate}, door) {
  // Follow the landing behind the washing, then the centres of the six treads.
  const path = new THREE.CatmullRomCurve3([
    [-1.66, -1.16], [-1.62, -.48], [-1.49, -.22], [-1.18, -.169], [-.91, -.11],
    [-.64, -.085], [-.412, -.041], [-.368, .217], [-.44, .96], [-.44, 1.174],
  ].map(([x,z]) => new THREE.Vector3(x,0,z)))
  const tangent = new THREE.Vector3()
  let filling = false
  return (time, alarm, sound) => {
    // Even an immediate all-clear leaves time to reach the house and shut the door.
    const hiding = alarm && time < alarm.end + 3.4
    const end = hiding ? alarm.previousEnd : alarm?.end
    const t = ((hiding ? alarm.start : time) - (end == null ? 0 : end + 3.4)) % 26
    let leg = Math.min(t, 16 - t)
    let turn = smoothstep(t,8.35,9.42)
    let dip = smoothstep(t,6.6,7.25)*(1-smoothstep(t,7.5,8.15))
    const elapsed = hiding ? time - alarm.start : 0
    if (elapsed > 0) {
      // Take the jug out of the well before turning. On the way home just speed up.
      const rise = .25*dip
      const pivot = rise + .4*(1-turn)
      dip *= 1-smoothstep(elapsed,0,rise)
      turn += (1-turn)*smoothstep(elapsed,rise,pivot)
      leg = leg < 1 ? leg - elapsed*2 : Math.min(leg,6.5) - 2.4*Math.max(0,elapsed-pivot)
    }
    const opening = smoothstep(leg,.25,.95) * (1-smoothstep(leg,2.1,2.8))
    const moved = threshold(root,door,leg >= 1,opening,sound)
    if (filling !== (dip > .45)) {
      filling = dip > .45
      sound?.('well',root.position,!filling)
    }
    if (!root.visible) return moved
    const progress = clamp((leg-1)/5.5,0,1)
    const pos = path.getPointAt(progress,root.position)
    path.getTangentAt(progress,tangent)
    const slope = .093/.195
    pos.y = clamp(.592 - (pos.z+.085)*slope, .037,.595)
    root.rotation.y = Math.atan2(tangent.x,tangent.z) + turn*Math.PI
    // Take small steps and lift the jug when turning beside the tower plinth.
    const pivot = Math.sin(turn*Math.PI)*(1-smoothstep(pos.z,-.1,.1))
    const walking = (1-smoothstep(leg,6.2,6.5))*(1-.65*pivot)
    const lift = .17*pivot + smoothstep(leg,5.45,6.18) + dip*(.2-.28*dip)
    const incline = pos.z > -.085 && pos.z < 1.085 ? -Math.cos(turn*Math.PI)*slope : 0
    animate((t-1+elapsed*2.4)*Math.PI*18/5.5,walking,incline,lift,dip,t>=7.35)
    return true
  }
}

function tendPots({root, animate}, door) {
  // Step off the porch and pass between its left post and the front wall.
  root.scale.x = .9
  const path = new THREE.CatmullRomCurve3([
    [1.18,.213,1.16], [1.17,.213,1.68], [1.16,.213,1.84], [1.104,.213,1.929],
    [.977,.202,1.985], [.863,.182,2.025], [.77,.037,2.037], [.607,.037,1.994],
    [.5,.037,1.909], [.476,.037,1.8],
  ].map(p => new THREE.Vector3(...p)))
  const tangent = new THREE.Vector3(), behind = new THREE.Vector3()
  let lastPour, pouring=false
  return (time, alarm, sound) => {
    const hiding = alarm && time < alarm.end + 2
    const elapsed = hiding ? time - alarm.start : 0
    // Reverse the same route at double speed after a short turn towards the house.
    const leg = hiding ? 2.1 - 2*(elapsed-.42) : alarm ? time-alarm.end-2.35 : 3
    const opening = smoothstep(leg,-.35,0)*(1-smoothstep(leg,.9,1.4))
    const moved = threshold(root,door,leg >= 0,opening,sound)
    const t = (hiding ? alarm.start : time) % 8
    const pour = smoothstep(t,3,4)*(1-smoothstep(t,4.7,5.7))
      * (1-smoothstep(elapsed,0,.24))*smoothstep(leg,2.1,2.5)
    const working = !hiding && leg >= 2.1
    if (pouring !== (pour > .5)) {
      pouring = pour > .5
      sound?.('pour',root.position,!pouring)
    }
    if (working && pour === lastPour) return moved
    lastPour = working ? pour : undefined
    if (!root.visible) return moved
    const progress = clamp(leg/2.1,0,1)
    path.getPointAt(progress,root.position)
    root.position.y = clamp(root.position.y,.037,.213)
    // Look one step ahead so the jug clears the tight turn beside the post.
    path.getPointAt(Math.max(0,progress-.065),behind)
    path.getPointAt(Math.min(1,progress+.065),tangent).sub(behind).normalize()
    const turn = smoothstep(elapsed,.08,.42)
    const heading = Math.atan2(tangent.x,tangent.z) + turn*Math.PI
    root.rotation.y = THREE.MathUtils.lerp(heading,(turn-1)*Math.PI/2,smoothstep(leg,1.88,2.1))
    const walking = 1-smoothstep(leg,1.9,2.1)
    const steps = (hiding ? 1-progress : progress)*8
    animate(steps*Math.PI,walking,tangent.y*(hiding ? -1 : 1),.48+.27*pour+.62*walking,.95*pour,true)
    return true
  }
}
