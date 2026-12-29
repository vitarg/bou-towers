import { step } from '../battle.js'

// Keep the last two simulation samples by fighter, not by place in the
// column. A casualty must never slide the next soldier across the map.
export function createMotion() {
  const tracks=new WeakMap()
  function remember(actor) {
    let track=tracks.get(actor)
    if(!track) {
      const pose=Object.create(actor)
      pose.actor=actor
      track={pose,yaw:actor.yaw}
      tracks.set(actor,track)
    }
    track.x=actor.x
    track.z=actor.z
    track.lean=actor.lean??0
    track.speed=actor.speed
    // The horse changes its heading over several steps, even on a U-turn.
    const turn=actor.yaw-track.yaw
    track.yaw+=Math.max(-.36,Math.min(.36,Math.atan2(Math.sin(turn),Math.cos(turn))))
  }
  function beforeTick(game) {
    remember(game.hero)
    game.guards.forEach(remember)
    game.enemies.forEach(remember)
  }
  function sample(game,elapsed) {
    const fraction=Math.min(1,elapsed/step)
    function at(actor) {
      if(!tracks.has(actor))remember(actor)
      const last=tracks.get(actor)
      const {pose,x,z,yaw}=last
      // Input can stop the horse between ticks when a menu opens.
      const progress=actor===game.hero && !actor.speed ? 1 : fraction
      pose.x=x+(actor.x-x)*progress
      pose.z=z+(actor.z-z)*progress
      if(actor===game.hero) {
        pose.lean=last.lean+((actor.lean??0)-last.lean)*progress
        pose.speed=last.speed+(actor.speed-last.speed)*progress
      }
      const turn=actor.yaw-yaw
      pose.yaw=yaw+Math.max(-.36,Math.min(.36,Math.atan2(Math.sin(turn),Math.cos(turn))))*fraction
      return pose
    }
    const target=game.target
    return {
      phase:game.phase, phaseTime:Math.max(0,game.phaseTime+elapsed-step),
      time:Math.max(0,game.time+elapsed-step),
      hero:at(game.hero), guards:game.guards.map(at), enemies:game.enemies.map(at),
      target:target && at(target), mark:game.mark && at(game.mark),
      following:game.following, flag:game.flag,
      sites:game.sites, gold:game.gold, income:game.income,
      canCommand:()=>game.canCommand(),
    }
  }
  return {beforeTick,sample}
}
