import {Group,Mesh,MeshLambertMaterial,DoubleSide,MathUtils} from 'three'
import {model} from '../models.js'

const {sin,cos,PI,atan2,hypot}=Math

export function createEagle(fieldCamera){
  const root=new Group()
  root.name='eagle'
  const coat=new MeshLambertMaterial({vertexColors:true,side:DoubleSide,alphaHash:true})
  // Keep the wings clear of the player's aim when zoomed into a tower.
  // Only the camera pass fades. The sun still sees the entire silhouette.
  coat.onBeforeRender=function(_,scene,camera){
    this.opacity=camera===fieldCamera?MathUtils.smoothstep(root.position.distanceTo(camera.position),10,16):1
  }
  function part(parent,name){
    const mesh=new Mesh(model(name),coat)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  part(root,'eagle-body')
  const wing=part(root,'eagle-wing'),wrist=part(wing,'eagle-hand')
  wrist.position.x=.7
  const other=wing.clone()
  other.scale.x=-1
  root.add(other)
  function update(time){
    // Bank into the tighter ends of the oval. At midday the western arc
    // puts the actual, articulated shadow across the timber bridge.
    const a=time*.246-1.145,s=sin(a),c=cos(a),rise=a+.37
    root.position.set(-5.78-9.2*c,8.24-.62*cos(rise),-1.7+6.65*s)
    const dx=9.2*s,dz=6.65*c
    root.rotation.set(atan2(-.62*sin(rise),hypot(dx,dz)),atan2(dx,dz),-.113-.236*c*c,'YXZ')
    // Two strokes to gain height, then a long glide. The wrist follows
    // the shoulder a little later on both the downstroke and the recovery.
    const beat=(time+4.8)%10.7
    const power=MathUtils.smoothstep(beat,0,.21)*(1-MathUtils.smoothstep(beat,1.39,1.6))
    const phase=beat*PI*2.5
    const angle=phase-.18*sin(phase) // Faster downstroke, slower recovery.
    const stroke=power*sin(angle)
    root.position.y-=.019*stroke
    wing.rotation.z=.116+.034*sin(3*a)+.53*stroke
    other.rotation.z=-wing.rotation.z
    wrist.rotation.z=-.106+.29*power*sin(angle-1.23)
    wrist.rotation.y=.12*power*Math.max(0,cos(angle))
    other.children[0].rotation.copy(wrist.rotation)
  }
  update(0)
  return {root,update}
}
