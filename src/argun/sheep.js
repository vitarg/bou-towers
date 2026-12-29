import * as T from 'three'
import {model} from '../models.js'

const {sin,cos,PI,atan2}=Math
const {lerp,smoothstep,clamp}=T.MathUtils

// Two sides of the same knoll. Leave a gap for the spruce at (7.64,10.59).
// Classic has its own rock scatter and a row of pines across the eastern run.
const paths=[
  [[5.78,7.89],[6.58,9.26],[8.29,9.48],[10.37,9.74]],
  [[5.35,9.69],[6.72,10.17],[7.32,11.3],[10.46,11.52]],
  [[3.97,7.92],[5.87,8.94],[7.54,9.27],[9.35,9.16]],
  [[2.88,9.33],[4.47,10.12],[6.93,10.68],[7.84,11.48],[9.28,11.5]],
  [[1.63,7.54],[4.13,8.56],[6.18,9.21],[8.48,9.79]],
]
const classicPaths=[
  [[2.17,9.92],[2.12,11.46],[2.19,12.86],[3.58,14.55]],
  [[.09,9.43],[-.13,10.65],[.28,12.38],[1.84,14.47]],
  [[3.06,8.09],[2.96,9.61],[2.13,10.75],[2.24,13.43]],
  [[1.33,8.24],[.24,9.39],[-.12,10.83],[.27,12.38],[.65,13.82]],
  [[4.83,8.58],[4.03,9.79],[2.46,10.06],[2.18,11.55],[2.01,12.39]],
]

export function createFlock(land,painted,trails=painted?paths:classicPaths){
  const origin=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4()
  const forward=new T.Vector3(),foot=new T.Vector3()
  const downAxis=new T.Vector3(0,-1,0),linkAxis=new T.Vector3(),inverse=new T.Matrix4()
  const legs=[[-.128,.212,0],[.128,.212,1],[-.128,-.212,1],[.128,-.212,0]]
  const turnProgress=age=>smoothstep(age,.14,.92)
  function pose(curve,rest,age){
    const run=smoothstep(age,.41,3.98)
    curve.getPointAt(run,origin.position)
    curve.getTangentAt(run,forward)
    const turn=atan2(forward.x,forward.z)-rest
    const angle=atan2(sin(turn),cos(turn))
    origin.rotation.y=rest+angle*turnProgress(age)
    return angle
  }
  const routes=trails.map((points,i)=>{
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
    const size=[1,.94,.77,1.04,.89][i],rest=[1.21,-1.31,-1.96,.79,2.1][i]
    // Sample the middle of each stance once. Anchors stay put in world
    // space even during the turn, and seeking never has to replay a step.
    const steps=Math.round(curve.getLength()/(size*.25)),period=(3.98-.12)/steps
    const contacts=Array.from({length:steps+2},(_,k)=>{
      const age=k<=1?0:k>=steps?3.98:.12+(k-.5)*period
      pose(curve,rest,age)
      return legs.map(([x,z])=>new T.Vector3(x,0,z).multiplyScalar(size)
        .applyQuaternion(origin.quaternion).add(origin.position))
    })
    return {curve,size,rest,steps,period,contacts}
  })
  const root=new T.Group()
  root.name='flock'
  const material=new T.MeshLambertMaterial({vertexColors:true})
  function batch(name,count=routes.length){
    const mesh=new T.InstancedMesh(model(name),material,count)
    mesh.name=name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.frustumCulled=false
    root.add(mesh)
    return mesh
  }
  const body=batch('sheep-body'),neck=batch('sheep-head')
  // Each leg segment extends down the local Y axis, from joint to joint.
  const upper=batch('sheep-thigh',routes.length*4)
  const lower=batch('sheep-shin',routes.length*4)
  function mount(mesh,i){
    part.updateMatrix()
    mesh.setMatrixAt(i,matrix.multiplyMatrices(origin.matrix,part.matrix))
  }
  function place(mesh,i,x,y,z,pitch,yaw=0){
    part.position.set(x,y,z)
    part.rotation.set(pitch,yaw,0,'YXZ')
    part.scale.y=1
    mount(mesh,i)
  }
  function link(mesh,i,x,y,z,toX,toY,toZ){
    part.position.set(x,y,z)
    linkAxis.set(toX-x,toY-y,toZ-z)
    part.scale.y=linkAxis.length()
    part.quaternion.setFromUnitVectors(downAxis,linkAxis.normalize())
    mount(mesh,i)
  }
  function floor(x,z){
    foot.set(x,0,z).applyMatrix4(origin.matrix)
    return (land.markerY(foot.x,foot.z)-origin.position.y)/origin.scale.x
  }

  let lastTime,lastScare
  function update(time,scareAt=Infinity){
    if(time===lastTime&&scareAt===lastScare)return false
    lastTime=time
    lastScare=scareAt
    for(let i=0;i<routes.length;i++){
      const {curve,size,rest,steps,period,contacts}=routes[i]
      const phase=i*2.39
      const age=time-scareAt-(painted?routes.length-1-i:i)*.044
      const alert=smoothstep(age,0,.22)
      const run=clamp((age-.41)/3.57,0,1)
      const pace=4*run*(1-run)
      const rotation=turnProgress(age),turn=pose(curve,rest,age)
      origin.position.y=land.markerY(origin.position.x,origin.position.z)
      origin.scale.setScalar(size)
      origin.updateMatrix()
      inverse.copy(origin.matrix).invert()

      const stride=clamp((age-.12)/period,0,steps)
      const flight=.28*Math.max(pace,sin(PI*rotation))
      const graze=1-smoothstep(sin(time*1.14+phase),.51,.94)
      const down=graze*(1-alert+.39*smoothstep(age,4.52,5.45))
      const rise=floor(0,.21),rear=floor(0,-.21)
      const tilt=atan2(rear-rise,.42)
      const lead=turn*(smoothstep(age,.08,.79)-rotation)
      const y=.462+(rise+rear)*.5+.009*sin(time*2.7+phase)+.028*pace*cos(2*PI*stride)-.04*Math.abs(lead)
      place(body,i,0,y,0,tilt)
      const nod=lerp(-.46,.622,down)+.048*sin(time*4.3+phase)+.05*pace*sin(2*PI*stride)
      place(neck,i,0,y+.87*rise,.244,tilt+nod,lead+.13*down*sin(1.7*time+phase))

      // Opposite pairs trade support. At speed both leave the ground briefly.
      for(let leg=0;leg<4;leg++){
        const [x,z,pair]=legs[leg],end=Math.sign(z)
        const step=2*Math.floor((stride+flight-pair)/2)+pair
        const swing=clamp((stride-step+flight)/(1+2*flight),0,1)
        const from=contacts[Math.max(0,step)][leg],to=contacts[Math.min(steps+1,step+2)][leg]
        foot.lerpVectors(from,to,swing)
        foot.y=land.markerY(foot.x,foot.z)
        foot.applyMatrix4(inverse)
        const lift=Math.min(.118,.24*from.distanceTo(to)/size)*sin(PI*swing)
        const top=y+(end>0?rise:rear)-.036
        const sole=foot.y+lift
        const kneeX=(x+foot.x)*.5,kneeY=(top+sole)*.5,kneeZ=(z+foot.z)*.5+end*(.028+.48*lift)
        link(upper,4*i+leg,x,top,z,kneeX,kneeY,kneeZ)
        link(lower,4*i+leg,kneeX,kneeY,kneeZ,foot.x,sole,foot.z)
      }
    }
    for(const mesh of root.children)mesh.instanceMatrix.needsUpdate=true
    return true
  }
  update(0)
  return {root,update}
}
