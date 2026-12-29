import * as T from 'three'
import {model} from '../models.js'

const {sin,cos,PI,atan2,hypot}=Math
const {lerp,smoothstep}=T.MathUtils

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

export function createFlock(land,painted){
  const routes=(painted?paths:classicPaths).map((points,i)=>{
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
    return {curve,length:curve.getLength(),size:[1,.94,.77,1.04,.89][i],rest:[1.21,-1.31,-1.96,.79,2.1][i]}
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
  const origin=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4()
  const point=new T.Vector3(),forward=new T.Vector3(),foot=new T.Vector3()
  function place(mesh,i,x,y,z,pitch,length=1){
    part.position.set(x,y,z)
    part.rotation.x=pitch
    part.scale.y=length
    part.updateMatrix()
    mesh.setMatrixAt(i,matrix.multiplyMatrices(origin.matrix,part.matrix))
  }
  function link(mesh,i,x,y,z,toY,toZ){
    place(mesh,i,x,y,z,atan2(z-toZ,y-toY),hypot(y-toY,z-toZ))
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
      const {curve,length,size,rest}=routes[i]
      const phase=i*2.39
      const age=time-scareAt-(painted?routes.length-1-i:i)*.044
      const alert=smoothstep(age,0,.22)
      const run=smoothstep(age,.41,3.98)
      const pace=4*run*(1-run)
      curve.getPointAt(run,point)
      curve.getTangentAt(run,forward)
      const turn=atan2(forward.x,forward.z)-rest
      origin.position.set(point.x,land.markerY(point.x,point.z),point.z)
      origin.rotation.y=rest+atan2(sin(turn),cos(turn))*smoothstep(age,.14,.59)
      origin.scale.setScalar(size)
      origin.updateMatrix()

      const stride=length*run/(size*.87)
      const graze=1-smoothstep(sin(time*1.14+phase),.51,.94)
      const down=graze*(1-alert+.39*smoothstep(age,4.52,5.45))
      const rise=floor(0,.21),rear=floor(0,-.21)
      const tilt=atan2(rear-rise,.42)
      const y=.462+(rise+rear)*.5+.009*sin(time*2.7+phase)+.031*pace*sin(4*PI*stride+phase)
      place(body,i,0,y,0,tilt)
      const nod=lerp(-.46,.622,down)+.048*sin(time*4.3+phase)
      place(neck,i,0,y+.87*rise,.244,tilt+nod)

      // Opposite pairs trot together. During contact the foot travels back
      // by the distance the body covers, then folds and swings forward.
      for(let leg=0;leg<4;leg++){
        const side=leg&1?1:-1,end=leg<2?1:-1
        const x=side*.128,z=end*.212
        const cycle=(stride+i*.19+(side===end?.5:0))%1
        const swing=Math.max(0,(cycle-.38)/.62)
        const reach=.87*(.19-cycle+smoothstep(swing,0,1))*pace
        const lift=.118*sin(PI*swing)**2*pace
        const top=y+(end>0?rise:rear)-.036
        const sole=floor(x,z+reach)+lift
        const kneeY=(top+sole)*.5,kneeZ=z+.5*reach+end*(.028+.48*lift)
        link(upper,4*i+leg,x,top,z,kneeY,kneeZ)
        link(lower,4*i+leg,x,kneeY,kneeZ,sole,z+reach)
      }
    }
    for(const mesh of root.children)mesh.instanceMatrix.needsUpdate=true
    return true
  }
  update(0)
  return {root,update}
}
