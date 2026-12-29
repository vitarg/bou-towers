import { MathUtils, Vector3 } from 'three'
import { height } from './map.js'

const {clamp,damp}=MathUtils

// Keep the roads horizontal so the keyboard and the stick always agree
// with the screen. A little lead gives room to see what the rider is facing.
export function trackingCamera(camera) {
  const focus=new Vector3(), goal=new Vector3(), lead=new Vector3()
  let span, angle, zoom=1, overview=false
  function reset(){
    span=undefined
    lead.set(0,0,0)
    zoom=1
    overview=false
  }
  function toggle(){
    overview=!overview
    return overview
  }
  function wheel(delta){
    overview=false
    zoom=clamp(zoom*Math.exp(-clamp(delta,-160,160)*.002),.84,1.76)
  }
  function frame({hero,phase,time},ratio,dt,reduced){
    const instant=span===undefined || reduced
    const wide=overview || (phase==='dawn' && !reduced)
    const base=Math.max(10,Math.min(21*ratio,Math.max(19,14.6*ratio)))
    // On a portrait screen keep both levels visible, and follow the
    // rider horizontally rather than shrinking the village to a thumbnail.
    const full=Math.min(30*ratio,Math.max(28,18.3*ratio))
    const width=wide?Math.max(base,full):base/zoom
    const pitch=wide?.85:.663-(zoom-1)*.14
    angle=instant?pitch:damp(angle,pitch,6,dt)
    span=instant?width:damp(span,width,6,dt)
    const reach=wide || hero.wounded?0:Math.min(hero.speed*.33,span*.115)
    if(reduced)lead.set(0,0,0)
    else {
      lead.x=damp(lead.x,reach*Math.sin(hero.yaw),6,dt)
      lead.z=damp(lead.z,reach*Math.cos(hero.yaw),6,dt)
    }
    const limit=Math.max(0,14.85-span/2)
    const edge=wide?0:Math.min(5.5,Math.max(3,10.8-span/ratio*.49))
    // In a narrow overview share the frame between the gates and the rider.
    const x=wide?(hero.x-1)/2:hero.x+lead.x
    goal.set(clamp(x,-limit,limit),wide?1.8:height(hero.x,hero.z)+.68,
      clamp(hero.z+lead.z,-edge,edge))
    focus.lerp(goal,instant?1:1-Math.exp(-dt*7))
    camera.right=span/2
    camera.left=-camera.right
    camera.top=camera.right/ratio
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    camera.position.set(0,40*Math.sin(angle),40*Math.cos(angle)).add(focus)
    camera.lookAt(focus)
    // A very short impact impulse. No movement on pause or reduced motion.
    const contact=time-hero.lastCharge
    if(!reduced && contact>=0 && contact<.19) {
      camera.position.y+=.075*Math.sin(contact*42)*(1-contact/.19)
    }
    return span
  }
  return {frame,toggle,wheel,reset}
}
