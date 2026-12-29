import {Group,MeshLambertMaterial,DoubleSide,MathUtils} from 'three'
import {Layer,tint} from '../terrain.js'

const {sin,cos,PI,atan2,hypot}=Math

// Each flight feather has a raised shaft, a broad vane and a narrow tip.
function feather(layer,x,y,z,u,v,width,color){
  const dx=u-x,dz=v-z,k=width/hypot(dx,dz)
  const point=(t,w,h)=>[x+dx*t-dz*k*w,y+h,z+dz*t+dx*k*w]
  const a=point(0,0,.014),b=point(.72,0,.006),c=point(1,0,-.013)
  for(const side of [-1,1]){
    const edge=point(.64,side,-.009),ink=tint(color,side<0?.85:1)
    layer.quad(a,point(.05,side*.66,0),edge,b,ink)
    layer.quad(b,edge,point(.93,side*.56,-.012),c,ink)
  }
}

function plumage(){
  const body=new Layer(),arm=new Layer(),tip=new Layer()
  // Rounded crown and nape, all one colour. The chest tapers into the fan.
  let back
  for(const [z,y,w,h,coat] of [
    [-.4,0,.03,.025],[-.21,0,.12,.092,0x513728],[.05,0,.152,.134,0x65402a],
    [.206,.016,.105,.106,0x855536],[.32,.04,.087,.089,0xb87d42],
    [.38,.041,.063,.065,0xb87d42],[.408,.04,0,0,0xb87d42],
  ]){
    const ring=Array.from({length:10},(_,i)=>[w*cos(i*PI/5),y+h*sin(i*PI/5),z])
    if(back)for(let i=0;i<10;i++){
      const j=(i+1)%10
      if(w)body.quad(back[i],back[j],ring[j],ring[i],tint(coat))
      else body.tri(back[i],back[j],ring[i],tint(coat))
    }
    back=ring
  }
  for(let i=-3;i<=3;i++){
    feather(body,i*.021,.003,-.215,i*.069,-.686+.006*i*i,.047,0x392c28)
    feather(body,i*.018,.022,-.218,i*.052,-.535+.004*i*i,.041,0x957151)
  }
  for(let i=0;i<8;i++){
    const x=.1+i*.083
    feather(arm,x,.017,.041,x+.075,-.344-.04*sin(i*.5),.058,0x49352c)
    feather(arm,x,.036,-.1,x+.054,-.252-.036*sin(i*.47),.055,i%2?0x835437:0x905e3d)
  }
  // Separated outer primaries keep their outline in the shadow on the road.
  for(const [i,[x,z]] of [
    [.235,-.36],[.416,-.352],[.548,-.3],[.634,-.206],[.682,-.086],[.679,.055],[.59,.188],
  ].entries())feather(tip,.012+i*.024,.012,-.149+.054*i,x,z,.066,0x362b29)
  const cover=(layer,rows)=>{
    let prev
    for(const [x,front,rear,h] of rows){
      const edge=[[x,0,front],[x,h,front*.51],[x,h*.72,-.083],[x,.026,rear],[x,-h*.48,.02]]
      if(prev)for(const [i,color] of [0x895834,0x69432b,0x936743,0x574033,0x77533b].entries()){
        const j=(i+1)%5
        layer.quad(prev[i],edge[i],edge[j],prev[j],tint(color))
      }
      prev=edge
    }
  }
  cover(arm,[[.045,.18,-.204,.083],[.36,.129,-.237,.07],[.704,.207,-.21,.046]])
  cover(tip,[[-.02,.207,-.21,.046],[.2,.216,-.157,.041],[.383,.162,-.061,.026]])
  return {body,arm,tip}
}

export function createEagle(fieldCamera){
  const root=new Group()
  root.name='eagle'
  const coat=new MeshLambertMaterial({vertexColors:true,side:DoubleSide,alphaHash:true})
  // Keep the wings clear of the player's aim when zoomed into a tower.
  // Only the camera pass fades. The sun still sees the entire silhouette.
  coat.onBeforeRender=(_,scene,camera)=>{
    coat.opacity=camera===fieldCamera?MathUtils.smoothstep(root.position.distanceTo(camera.position),10,16):1
  }
  const {body,arm,tip}=plumage()
  body.mesh(root,coat)
  const wing=arm.mesh(root,coat),wrist=tip.mesh(wing,coat)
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
    const lift=beat<1.6?sin(PI*beat/1.6)**2:0
    const angle=beat*PI*2.5
    wing.rotation.z=.116+.034*sin(3*a)+.53*lift*sin(angle)
    other.rotation.z=-wing.rotation.z
    wrist.rotation.z=other.children[0].rotation.z=-.106+.29*lift*sin(angle-1.23)
  }
  update(0)
  return {root,update}
}
