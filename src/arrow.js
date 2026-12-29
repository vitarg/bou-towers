import * as T from 'three'
import {model} from './models.js'

// One shaft from the bowstring to the road. Its origin is the steel point,
// local +Z follows the flight and the nock is exactly one draw behind it.
export const arrowLength=.63
export const arrowGeometry=model('gar-arrow')
export const arrowMaterial=new T.MeshLambertMaterial({
  vertexColors:true,side:T.DoubleSide,emissive:0x3e2911
})
