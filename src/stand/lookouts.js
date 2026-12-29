import {Matrix4,Vector3} from 'three'
import {model} from '../models.js'
import {tint} from '../terrain.js'

// In the order in which the warning travels, from the river to the village.
// Height is the level of the hearth, measured from the road.
export const watch=[
  [17.16,-.81,4.23,1.68],
  [15.61,-10.07,3.28,1.13],
  [8.28,-8.92,2.56,1.12],
  [3.41,-9.24,3.07,1.62],
  [-1.11,-9.66,2.81,1.14],
  [-7.06,-9.15,3.27,1.42],
  [-16.97,-1.56,3.02,1.26],
]
const {sin,cos,PI}=Math

// The watchmen stand on the upper face of the capstone, in the same
// coordinates as the gaps between the corner merlons.
export function watchDeck(id){
  const [x,z,y,w]=watch[id]
  const angle=.13+sin(id*4.52)*.32
  const deck=y-w*.22
  return {x,z,y,w,angle,deck,top:deck+w*.052}
}

// Only the wall below the brackets stretches to meet the slope. The deck,
// basket and the sentry all use the same local origin and uniform scale.
export function lookouts(stone,wood,land,cloth){
  for(const id of watch.keys()){
    const {x,z,w,angle,deck}=watchDeck(id)
    const corners=[-1,1].flatMap(a=>[-1,1].map(b=>land.height(x+a*w*.53,z+b*w*.53)))
    const foot=Math.min(land.height(x,z),...corners)-.48
    land.ao(x,z,w*1.21,.91)
    const frame=new Matrix4().makeRotationY(angle).setPosition(x,deck,z)
    const wall=frame.clone().scale(new Vector3(w,(deck-foot)/2,w))
    const tone=tint('#fffaf1',.98+.09*sin(id*3.86))
    stone.stamp(model('watch-shaft'),wall,tone)
    frame.scale(new Vector3(w,w,w))
    stone.stamp(model('watch-deck'),frame,tone)
    wood.stamp(model('watch-rack'),frame)
    for(const theta of [angle,angle-PI/2]){
      cloth.banner(x+.494*w*sin(theta),deck-.231*w,z+.494*w*cos(theta),
                   theta,.465*w,Math.min(1.69,w*1.116))
    }
  }
}
