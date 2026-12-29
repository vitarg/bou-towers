import {standLenses,standView,homecoming} from '../stand/views.js'
import {MathUtils,Vector3} from 'three'

const {sin,cos,min,max}=Math
const mix=MathUtils.lerp
const point=new Vector3()
const argun=['tower','bridge','water','valley','yard','field']
const twin=['crossings','stone','water','ford','falls','tower','passes','yard','field','portrait']
export const lenses=index=>index===2?standLenses:index===1?twin:argun

// Keep the tower upright and move its image clear of the title. The offset
// fades out as we rise to the field, including the phone's safe area.
export function frameTitle(v,cam,time,p){
  const [x,z]=v.b.map.village
  const portrait=v.w<=v.h
  const q=time*.085
  cam.position.set(x-7*Math.sign(x)+sin(q)*.65,4.2+sin(q*1.35)*.12,z+11.6+cos(q)*.38)
  point.set(x,2.52,z)
  const focus=cam.position.distanceTo(point)
  orbit(v,cam,p,focus,p)
  cam.aspect=v.w/v.h
  cam.near=mix(.12,v.camera.near,p)
  cam.fov=mix(portrait?65:max(41,52/cam.aspect),v.camera.fov,p)
  cam.updateProjectionMatrix()
  const field=v.camera.projectionMatrix.elements
  cam.projectionMatrix.elements[8]=mix(portrait?0:-.39,field[8],p)
  cam.projectionMatrix.elements[9]=mix(portrait?-.11:0,field[9],p)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  v.scene.fog.near=mix(13,v.distance+(v.vertical?6:1),p)
  v.scene.fog.far=mix(v.painted?89:46,v.distance+(v.vertical?26:21),p)
  return mix(focus,v.distance,p)
}

function shotAt(view,shot,won,byWater){
  const [vx,vz]=view.b.map.village
  const side=Math.sign(vx)
  if(byWater)return [[-12.05,1.56,.08],[-12.4,.74,-5.7],44]
  if(shot==='bridge')return [[-10.1,2.15,1.3],[-13.65,.85,-6],44]
  if(shot==='valley'||shot==='passes')return [[-1.6*side,10.6,23.5],[.6*side,2.1,-3.6],39]
  const close=won||view.b.pads.some(p=>p.tower&&Math.abs(p.x-vx)<5.4)
  if(close)return [[vx-6.5*side,4.7,vz+8.8],[vx-2.83*side,2.38,vz],50]
  return [[vx-8.3*side,4.35,vz+14.1],[vx-4*side,2.52,vz],38]
}

// p=0 at the village, bridge or overlook. At p=1 the projected image
// must match the game camera, including the safe areas on a phone.
export function frameValley(v,cam,index,won,p,q){
  const shot=won?'tower':lenses(v.b.index)[index]
  const narrow=max(0,min(1,(1.4-v.w/v.h)*1.3))
  const wide=shot==='valley'||shot==='passes'||shot==='highlands'
  const preset=shot==='water'?waterline[v.b.index]:
    v.b.index===2?standView(v.b,shot,won):passViews[passAngle(v,shot,won)]
  const {fov,focus}=shot==='yard'?yardShot(v,cam,q):preset
    ?fixedShot(preset,cam,narrow,q)
    :valleyShot(v,cam,shot,won,narrow,q)
  // At the ford rise above the bank before drawing back through the
  // trees. The radius and the depth of field follow the same curve.
  const low=['crossings','ford','river','ropes','guard','yard','water'].includes(shot)
  const lift=low?p*(1-p)**4:0
  const travel=p-lift
  const last=won&&v.b.index===2
  if(last)homecoming(v,cam,point,p)
  else if(v.b.index>0||shot==='yard')orbit(v,cam,p,shot==='summit'?11.5:focus,travel)
  else {
    if(!v.vertical)cam.lookAt(point)
    cam.position.lerp(v.camera.position,p)
    cam.position.y+=sin(p*Math.PI)*4
    // In portrait the field is turned by 90 degrees. Track the subject
    // on the ground through the turn so the horizon doesn't roll.
    if(v.vertical)cam.lookAt(point.lerp(v.center,p*(.43+.57*p)))
    else cam.quaternion.slerp(v.camera.quaternion,p)
  }
  cam.aspect=v.w/v.h
  // Pull the narrow lens back early during the turn over the river.
  const pull=v.vertical&&v.b.index===2?p+.83*p*(1-p):p
  const zoom=last?MathUtils.smoothstep(p,.031,.883):pull
  cam.fov=mix(fov,v.camera.fov,zoom)
  cam.near=mix(.12,v.camera.near,p)
  cam.updateProjectionMatrix()
  if(p&&v.compact){
    const from=v.camera.projectionMatrix.elements
    cam.projectionMatrix.elements[8]=from[8]*p
    cam.projectionMatrix.elements[9]=from[9]*p
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
  v.scene.fog.near=mix(wide?24:11,v.distance+(v.vertical?6:1),p)
  v.scene.fog.far=mix(89,v.distance+(v.vertical?26:21),p)
  if(last&&p<1)return cam.position.distanceTo(point)
  return mix(focus,v.distance,travel)
}

// Pull back from the light on the ford in an arc. Moving in a straight line
// on a phone swung the camera through most of its turn in the first few frames.
const offset=new Vector3()
function orbit(v,cam,p,focus,travel){
  offset.subVectors(cam.position,point).normalize()
  const yaw=Math.atan2(offset.x,offset.z),pitch=Math.asin(offset.y)
  point.copy(cam.position).addScaledVector(offset,-focus).lerp(v.center,travel)
  offset.subVectors(v.camera.position,v.center).normalize()
  const heading=mix(yaw,Math.atan2(offset.x,offset.z),travel)
  const angle=mix(pitch,Math.asin(offset.y),p)+sin(p*Math.PI)*.145+1.25*(p-travel)
  offset.set(sin(heading)*cos(angle),sin(angle),cos(heading)*cos(angle))
  cam.position.copy(point).addScaledVector(offset,mix(focus,v.distance,travel))
  cam.lookAt(point)
}

// Stand inside the gate between the tree and the well. Keep both the
// clothesline and the lower awning in frame on a narrow phone.
function yardShot(v,cam,q){
  const [x,z]=v.b.map.village,side=Math.sign(x)
  cam.position.set(x-side*(1.49+.056*sin(q)),1.62+.04*cos(q),z+2.78)
  point.set(x-side*1.98,.75,z+.62)
  return {fov:max(47,2*MathUtils.radToDeg(Math.atan(.53*v.h/v.w))),focus:cam.position.distanceTo(point)}
}

function valleyShot(v,cam,shot,won,narrow,q){
  // When the river bank is occupied by a tower, stand downstream.
  const byWater=shot==='bridge' && !!v.b.pads[0].tower
  const [[x,y,z],[tx,ty,tz],fov]=shotAt(v,shot,won,byWater)
  const side=Math.sign(v.b.map.village[0])
  const porch=shot==='tower' && fov===38 ? narrow : 0
  const shift=shot==='tower'?(fov===50?2.36:3.06):shot==='bridge'?1.7:0
  if(byWater){
    const wide=max(0,min(1.38,(v.w/v.h-1.63)*2))
    point.set(tx+.17*narrow-wide,ty-.31*narrow,tz)
    cam.position.set(x+.51*narrow+sin(q)*.26,y+.68*narrow+sin(q*1.7)*.12,z+1.19*narrow+cos(q)*.4)
  }else{
    point.set(tx+shift*side*narrow,ty-narrow*.87-porch*1.43,tz)
    cam.position.set(x+porch*3.61+sin(q)*(.83-.44*porch),
      y+porch*.49+sin(q*1.7)*.14,z+porch*1.43+cos(q)*.4)
  }
  const focus=byWater?6.25+narrow:shot==='bridge'?7.36:shot==='tower'?14.9:26.8
  return {fov:fov+14*narrow+8*porch,focus}
}

// Move past the flags of the neighbouring towers on a developed field.
function passAngle(v,shot,won){
  if(v.b.index!==1)return shot
  const pads=v.b.pads
  if(shot==='tower'&&(won||pads[7].tower||pads[8].tower))return 'courtyard'
  if(shot==='falls'&&(pads[1].tower||pads[4].tower))return 'ledge'
  return shot
}

// Skim the surface from downstream. Keep the deck and its reflection
// inside the same frame and focus past the nearest ripples.
const waterline=[
  [[-12.65,-.10,-.76, -11.55,-.49,-6,68],[-12.56,-.11,-.45, -11.86,-.52,-6,78],1.6],
  [[-11.52,-.09,-.87, -12.02,-.52,-6.47,62],[-11.47,-.08,-.18, -12.04,-.55,-6.5,75],1.64],
  [[11.03,-.12,12, 10.77,-.5,6.61,64],[10.88,-.11,12.13, 10.51,-.47,6.58,77],1.6],
]

// Eye, aiming point and vertical field of view, in landscape and portrait.
// The close cameras stay on the water side of every possible building.
const passViews={
  crossings:[
    [-11.31,1.98,11.76, -10.52,1.87,5.55,41],
    [-10.81,2.77,12.58, -9.57,.02,5.55,70],11.91,
  ],
  stone:[
    [-11.26,.69,-.45, -12.02,.76,-6.47,38],
    [-11.65,1.41,1.14, -12.03,.34,-6.47,65],6.35,
  ],
  ford:[
    [-9.24,1.65,10.74, -9.93,.89,5.33,43],
    [-10.48,2.48,12.23, -9.85,.56,5.42,70],5.78,
  ],
  // Clear even the flags and the rifle tower roofs on the final approach.
  courtyard:[
    [6.04,6.32,-.28, 9.82,3.8,-4.88,73],
    [5.65,6.37,-.38, 11.35,1.77,-4.23,82],7.9,
  ],
  ledge:[
    [-1.96,4.42,-4.37, -2.25,2.58,-9.65,84],
    [-1.85,3.87,-3.93, -2.06,2.41,-9.88,82],5.62,
  ],
  falls:[
    [-1.85,3.21,-2.51, -2.15,2.58,-9.62,66],
    [-1.83,2.82,-.82, -2.06,2.46,-10,61],7.65,
  ],
}

function fixedShot([land,portrait,focus],cam,narrow,q){
  const at=i=>mix(land[i],portrait[i],narrow)
  cam.position.set(at(0)+sin(q)*.24,at(1)+sin(q*1.7)*.11,at(2)+cos(q)*.16)
  point.set(at(3),at(4),at(5))
  return {fov:at(6),focus:focus+narrow}
}
