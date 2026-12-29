import { inShallows, yard } from './landscape.js'
import { trailX } from './map.js'
import { meleeDelay } from './people.js'

const falls={x:-7,z:2}

export function listenAul(audio,pan,{x,z}) {
  const ford=Math.hypot(x-falls.x,z-5)
  const race={x:Math.max(-3.7,x)}
  const mill=Math.hypot(x-race.x,z-8.3)
  audio.setLandscape(0,Math.min(ford,mill),pan(ford<mill?falls:race))
  // The cascade above the ford is much smaller than the one in the campaign.
  audio.setFalls(3*Math.hypot(x-falls.x,z-falls.z),pan(falls))
}

export function playFootfall(audio,pan,hero,type,point) {
  const {x,z}=point
  // Keep the rider audible above the marching column.
  if(type==='step' && Math.hypot(hero.x-x,hero.z-z)>(hero.speed?2:4))return
  const paved=yard(x,z)<-.33 || (Math.abs(z)<3.6 && Math.abs(x-trailX(z))<.45)
  audio.play(type+(inShallows(x,z)?'-water':paved?'-stone':'-earth'),pan(point))
}

export function playAul(audio,pan,type,source,target) {
  if(type==='shot') {
    // Both models fire rifles. Keep the rider's report separate from a
    // simultaneous tower volley and place the impact at the opposite end.
    const shot=source.kind==='tower' ? {tower:source,pad:source,target}
      : {origin:source,target,aimed:source.cooldown===10}
    audio.play('rifle',pan(source),shot)
    audio.play(target.heavy?'shield':'impact',pan(target),{...shot,delay:.06,heavy:shot.aimed})
  } else if(type==='built') {
    const wood=source.kind==='gate' && !source.upgraded
    audio.play('buy',pan(source))
    audio.play(wood?'timber':'masonry',pan(source),{delay:.22})
  } else if(type==='wound' || type==='ruin' && source.kind!=='home') {
    // The fall of the keep already plays the defeat collapse.
    audio.play(type,pan(source),{delay:target?meleeDelay(target):0})
  } else if(type==='order')audio.play('flag',pan(source))
  else if(type==='mark')audio.play(source?'select':'click',source?pan(source):0)
  else if(type==='dawn')audio.play('clear')
  else if(type==='lost')audio.play('lose')
}
