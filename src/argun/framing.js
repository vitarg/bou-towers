import {MathUtils,Vector3} from 'three'

const {sin,cos,min,max}=Math
const mix=MathUtils.lerp
const point=new Vector3()
function shotAt(view,shot,won,byWater){
  const [vx,vz]=view.b.map.village
  const side=Math.sign(vx)
  if(byWater)return [[-12.05,1.56,.08],[-12.4,.74,-5.7],44]
  if(shot===1)return [[-10.1,2.15,1.3],[-13.65,.85,-6],44]
  if(shot===2)return [[-1.6*side,10.6,23.5],[.6*side,2.1,-3.6],39]
  const close=won||view.b.pads.some(p=>p.tower&&Math.abs(p.x-vx)<5.4)
  if(close)return [[vx-6.5*side,4.7,vz+8.8],[vx-2.83*side,2.38,vz],50]
  return [[vx-8.3*side,4.35,vz+14.1],[vx-4*side,2.52,vz],38]
}

// p=0 at the village, bridge or overlook. At p=1 the projected image
// must match the game camera, including the safe areas on a phone.
export function frameValley(v,cam,shot,won,p,q){
  // A tower on the bank cuts across the near end of the bridge. Stand
  // downstream in that case, with a higher eye for a vertical screen.
  const byWater=shot===1 && !!v.b.pads[0].tower
  const [[x,y,z],[tx,ty,tz],fov]=shotAt(v,shot,won,byWater)
  const narrow=max(0,min(1,(1.4-v.w/v.h)*1.3))
  const side=Math.sign(v.b.map.village[0])
  // A tall viewport needs its own sight line through the pass. Moving the
  // eye, not just widening the lens, keeps the sunrise beside the tower.
  const porch=shot===0 && fov===38 ? narrow : 0
  const shift=shot===0?(fov===50?2.36:3.06):shot===1?1.7:0
  if(byWater){
    const wide=max(0,min(1.38,(v.w/v.h-1.63)*2))
    point.set(tx+.17*narrow-wide,ty-.31*narrow,tz)
    cam.position.set(x+.51*narrow+sin(q)*.26,y+.68*narrow+sin(q*1.7)*.12,z+1.19*narrow+cos(q)*.4)
  }else{
    point.set(tx+shift*side*narrow,ty-narrow*.87-porch*1.43,tz)
    cam.position.set(x+porch*3.61+sin(q)*(.83-.44*porch),
      y+porch*.49+sin(q*1.7)*.14,z+porch*1.43+cos(q)*.4)
  }
  if(!v.vertical)cam.lookAt(point)
  cam.position.lerp(v.camera.position,p)
  cam.position.y+=sin(p*Math.PI)*4
  // In portrait the field is turned by 90 degrees. Track the subject
  // on the ground through the turn so the horizon doesn't roll.
  if(v.vertical)cam.lookAt(point.lerp(v.center,p*(.43+.57*p)))
  else cam.quaternion.slerp(v.camera.quaternion,p)
  cam.aspect=v.w/v.h
  cam.fov=mix(fov+14*narrow+8*porch,v.camera.fov,p)
  cam.near=mix(.12,v.camera.near,p)
  cam.updateProjectionMatrix()
  if(p&&v.compact){
    const from=v.camera.projectionMatrix.elements
    cam.projectionMatrix.elements[8]=from[8]*p
    cam.projectionMatrix.elements[9]=from[9]*p
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  v.scene.fog.near=mix(shot===2?24:11,v.distance+(v.vertical?6:1),p)
  v.scene.fog.far=mix(89,v.distance+(v.vertical?26:21),p)
  return mix(byWater?6.25+narrow:[14.9,7.36,26.8][shot],v.distance,p)
}
