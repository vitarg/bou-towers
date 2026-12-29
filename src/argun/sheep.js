import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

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

function paintedShape(geometry,hex){
  const g=geometry.index?geometry.toNonIndexed():geometry
  const color=new T.Color(hex),rgb=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  return g
}

function oval(hex,x,y,z,w,h,d,pitch=0,roll=0){
  return paintedShape(new T.DodecahedronGeometry(1).scale(w,h,d)
    .rotateX(pitch).rotateZ(roll).translate(x,y,z),hex)
}

function fleece(){
  const locks=[
    oval(0xeee0bf,0,-.013,0,.273,.238,.447,0,.42),
    oval(0xfff9e8,0,.074,-.039,.26,.226,.398,.064),
    oval(0xfff7dc,0,.035,.231,.239,.237,.242),
    oval(0xfaf0d7,0,.033,-.248,.242,.23,.229),
    oval(0xfffaeb,0,.006,-.456,.09,.125,.083,.32),
  ]
  for(const s of [-1,1]){
    locks.push(oval(0xfbf0d5,.147*s,.034,-.163,.154,.191,.212,.31,-.17*s))
    locks.push(oval(0xfff7e6,.148*s,.031,.119,.152,.19,.207,-.21,.26*s))
  }
  return mergeGeometries(locks)
}

function head(){
  // One uninterrupted dark shape from crown to chin. Only ears at the sides.
  const wool=0xfff5dc,coat=0x49392f
  return mergeGeometries([
    oval(wool,0,.004,.119,.18,.186,.191),
    paintedShape(new T.SphereGeometry(1,10,6).scale(.133,.139,.199)
      .rotateX(.88).translate(0,-.034,.325),coat),
    oval(wool,0,.092,.251,.143,.092,.14),
    ...[-1,1].map(s=>paintedShape(new T.DodecahedronGeometry(1).scale(.132,.046,.054)
      .rotateZ(-.26*s).rotateY(.63*s).translate(.168*s,.05,.227),coat)),
  ])
}

export function createFlock(land,painted){
  const routes=(painted?paths:classicPaths).map((points,i)=>{
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
    return {curve,length:curve.getLength(),size:[1,.94,.77,1.04,.89][i],rest:[1.21,-1.31,-1.96,.79,2.1][i]}
  })
  const root=new T.Group()
  root.name='flock'
  const material=new T.MeshLambertMaterial({vertexColors:true})
  function batch(name,geometry,count=routes.length){
    const mesh=new T.InstancedMesh(geometry,material,count)
    mesh.name='sheep-'+name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.frustumCulled=false
    root.add(mesh)
    return mesh
  }
  const body=batch('body',fleece()),neck=batch('head',head())
  // Each leg segment extends down the local Y axis, from joint to joint.
  const upper=batch('thigh',paintedShape(new T.CylinderGeometry(.085,.044,1,7)
    .translate(0,-.5,0),0xe6d4ae),routes.length*4)
  const lower=batch('shin',mergeGeometries([
    paintedShape(new T.CylinderGeometry(.045,.031,.89,7).translate(0,-.42,0),0x554237),
    paintedShape(new T.CylinderGeometry(.037,.048,.22,7).scale(1,1,1.32)
      .translate(0,-.89,.01),0x2d2726),
  ]),routes.length*4)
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
