import {CatmullRomCurve3,MathUtils,PerspectiveCamera,Vector3} from 'three'
import {frameValley} from '../argun/framing.js'

// Follow the line of beacons from the river to the village. The timing of
// the turn is set by the look-ahead curve, independent of the camera path.
const spline=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p)),false,'catmullrom',.46)
const route=spline([
  [.28,10.78,26.4],[2.12,9.6,23.35],[5.48,7.87,19.27],[9.28,4.91,14.67],
  [11.84,2.95,9.86],[12.68,3.8,5.39],[13.62,5.43,1.52],
  [13.35,6.54,-1.85],[11.36,6.38,-4.24],[8.18,5.62,-5.54],
  [4.23,4.96,-5.78],[.74,4.71,-5.62],[-3.13,5.41,-5.87],
  [-6.43,7.23,-5.49],[-8.26,7.92,-3.69],[-9.65,7.02,-.31],
  [-10.77,4.86,1.48],
])
const gaze=spline([
  [.36,3.63,-3.55],[4.42,3.36,-2.91],[9.3,3.13,-2.32],[13.62,3.17,-2.16],
  [16.12,3.98,-1.74],[16.65,4.46,-1.35],[16.1,4.04,-3.66],
  [13.01,3.76,-9.41],[6.81,3.49,-9.47],[2.83,3.23,-9.33],
  [-1.25,3.13,-9.44],[-4.92,3.48,-9.03],[-8.04,3.61,-8.51],
  [-11.92,4.13,-6.12],[-15.67,3.72,-2.63],[-16.82,3.61,-2.34],
  [-16.97,3.38,-1.56],
])
const aim=new Vector3(),end=new PerspectiveCamera()
export const tourLength=28

// Accelerate gently out of the first frame and come to rest above the aul.
function ease(t){
  const k=.09
  if(t<k)return t*t/(2*k*(1-k))
  if(t>1-k)return 1-ease(1-t)
  return (t-k*.5)/(1-k)
}

export function flyover(v,cam,time,motion=0){
  const t=ease(MathUtils.clamp(time/tourLength,0,1))
  const narrow=MathUtils.clamp((1.4-v.w/v.h)*1.3,0,1)
  route.getPoint(t,cam.position)
  gaze.getPoint(t,aim)
  const home=MathUtils.smoothstep(t,.837,1)
  cam.aspect=v.w/v.h
  cam.near=.12
  cam.fov=52+22*narrow
  cam.lookAt(aim)
  let focus=cam.position.distanceTo(aim)
  if(home>0){
    const finalFocus=frameValley(v,end,0,true,0,motion)
    cam.position.lerp(end.position,home)
    cam.quaternion.slerp(end.quaternion,home)
    cam.fov=MathUtils.lerp(cam.fov,end.fov,home)
    focus=MathUtils.lerp(focus,finalFocus,home)
  }
  cam.updateProjectionMatrix()
  v.scene.fog.near=11
  v.scene.fog.far=89
  return focus
}
