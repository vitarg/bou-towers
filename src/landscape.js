import * as T from 'three'
import { dist } from './battle.js'
import { createVillage } from './village.js'
import { Layer,terrain,animateStream,blend,ramp,tint,clamp } from './terrain.js'
import { valley,layRoads,roadHeight } from './argun/valley.js'
import { markerHeight } from './argun/meadow.js'

const { sin, cos, abs, min, max, floor, PI } = Math
const tau = PI * 2

export function landscape(battle,classic=false) {
  battle.setTerrain(!classic)
  if(!classic) return valley(battle)
  const {map, pads, roads, index}=battle
  const scene=new T.Group()
  const [vx,vz]=map.village
  const land=terrain(battle)
  const water=new Layer(), trees=new Layer()
  const {ground,details,surface,rx,width,bank,roadDistance,padDist,vd,height,ao,rock,range,rnd}=land

  // A rippled stream and bank stones follow an independent winding spline.
  const waterY=-.69
  const rocks=[], posts=[]
  let prev=[]
  for(let z=-26;z<22;z+=.42) {
    const row=[]
    for(let i=0;i<=10;i++) {
      const t=i/5-1
      const p=[rx(z)+t*(width(z)+.38),waterY+range(-.025,.025),z+range(-.075,.075)]
      row.push(p)
      if(i && prev.length) {
        const c=tint('#278b9e').lerp(tint('#7ce2d2'),clamp(abs(t)*.77+range(-.26,.19)))
        water.quad(prev[i-1],row[i-1],p,prev[i],c)
      }
    }
    prev=row
    for(const side of [-1,1]) {
      const x=rx(z)+side*(width(z)+range(-.24,.45))
      const r=range(.18,.67)
      let y=height(x,z)-.11
      if(roadDistance(x,z)<1.07+r) y=min(y,.1-1.28*r)
      const h=rock(x,y,z,r,tint('#858987',range(.7,1.25)))
      if(index===0 && z>-9 && z<-3 && y+h>waterY) {
        rocks.push({x,z,r:r*blend(.64,1,ramp(0,h,y+h-waterY)),side})
      }
    }
  }
  const foamGeo=new T.PlaneGeometry(1,1)
  foamGeo.rotateX(-PI/2)
  const foam=new T.InstancedMesh(foamGeo,new T.MeshBasicMaterial({color:0xd9ffff,transparent:true,opacity:.73}),350)
  const stream=animateStream({scene,foam,rocks,posts,waterY,index},land)

  function trunk(x,y,z,h,r) {
    const foot=tint('#483025'),bark=tint('#96643a')
    const edge=(a,t)=>[x+sin(a)*r*(1-.59*t),y+h*(t*.64-.09),z+cos(a)*r*(1-.59*t)]
    for(let i=0;i<5;i++){
      const a=i*tau/5+x,b=(i+1)*tau/5+x
      trees.tri(edge(a,0),edge(b,0),edge(a,1),foot,foot,bark)
      trees.tri(edge(b,0),edge(b,1),edge(a,1),foot,bark,bark)
    }
  }

  function pine(x,y,z,h) {
    const hue=tint(['#2c694c','#3d7450','#28574b','#42784c','#476e3f'][floor(rnd()*5)],range(.76,1.19))
    const r=h*range(.155,.218)
    trunk(x,y,z,h,r*.203)
    const n=7
    for(let l=0;l<4;l++) {
      const a=l*1.25+x*.7-z*.5, start=y+(.19+l*.168)*h
      const width=r*(1-.175*l)
      const ring=[]
      for(let j=0;j<n;j++){
        const angle=a+j*tau/n,w=width*range(.76,1.18)
        ring.push([x+sin(angle)*w,start+h*range(-.056,.044),z+cos(angle)*w])
      }
      const top=[x+r*(.04+l*.048)*sin(x+z),min(y+h,start+.39*h),z]
      const shade=hue.clone().multiplyScalar(.55+l*.09)
      const lit=hue.clone().lerp(tint('#99b84d'),.095+l*.084)
      for(let j=0;j<n;j++) {
        const left=ring[j],right=ring[(j+1)%n]
        trees.tri(left,right,top,j%2?hue:shade,j%2?shade:hue,lit)
        trees.tri(right,left,[x,start+.035*h,z],shade)
      }
    }
  }

  function tree(x,y,z,h) {
    trunk(x,y,z,h,h*.065)
    const leaf=tint(index===2 ? '#cf822d':'#92ab3e').lerp(tint('#ecb542'),rnd()*.85)
    for(let i=0;i<5;i++){
      const a=i*2.4
      rock(x+cos(a)*h*.165,y+h*(.38+i*.066),z+sin(a)*h*.17,h*.235,leaf.clone().multiplyScalar(range(.7,1.2)),trees)
    }
  }

  const points=[]
  for(let i=0;i<8500;i++){
    const x=range(-25,25),z=range(-16,16), b=bank(x,z)
    const road=roadDistance(x,z)
    if(road<1.6 || padDist(x,z)<1.9 || vd(x,z)<.34 || b<.62) continue
    const y=height(x,z,b,road)
    if(y>2.65 || z< -12) continue
    const grove=clamp((abs(x)-11)*.19+max(-z-5.3,z-6)*.3+sin(x*1.25+z*.7)*.36)
    if(rnd()>grove*grove*.92+.012) continue
    const h=range(1.48,3.55)*(1-.46*ramp(1.2,3.7,y))*(.62+.38*grove)
    if(road<1.6+h*.54 && roadDistance(x,z-h*.63)<road) continue
    if(points.some(p=>dist(p,{x,z})<.162*(p.h+h))) continue
    if(pads.some(p=>abs(p.x-x)<1.33 && z>p.z && z-p.z<1.12*h+.9)) continue
    points.push({x,z,h})
    ao(x,z,.54*h,.77)
    if(rnd()<.13) tree(x,y-.05,z,h*.84)
    else pine(x,y-.1,z,h)
  }
  for(let i=0;i<880;i++){
    const x=range(-24,24),z=range(-14,14)
    if(roadDistance(x,z)<1.25 || padDist(x,z)<1.43 || vd(x,z)<0 || bank(x,z)<.2) continue
    const y=height(x,z)
    const s=range(.09,.26)+Math.pow(rnd(),3)*min(.97,y*.45+.19)
    if(y>2.13) continue
    rock(x,y-.34*s,z,s,tint('#969582', range(.68,1.35)))
    ao(x,z,s*1.65,.61)
  }

  for(let i=0;i<5200;i++) {
    const x=range(-21,21),z=range(-12,12)
    if(roadDistance(x,z)<1.08 || padDist(x,z)<1.18 || vd(x,z)<-.1 || bank(x,z)<.3) continue
    const y=height(x,z)
    if(y>1.8) continue
    const tint1=tint(rnd()<.5?'#788e37':'#b0be50',range(.74,1.2))
    for(let j=-1;j<2;j++) {
      const a=x+j*.052,h=range(.094,.23)
      details.tri([a-.046,y-.025,z],[a+.044,y-.025,z],[a+j*.081,y+h,z-.04],tint1)
      if(rnd()<.058) details.tri([a-.04,y+h,z],[a+.04,y+h,z],[a,y+h+.09,z-.04],tint(rnd()<.6?'#fff5ce':'#f9b031'))
    }
  }

  const road=new Layer(true)
  const {bridges,approaches,fence}=layRoads(battle,land,posts,{road})
  for(const path of roads)for(let d=3.5;d<path.length-3;d+=range(5,9))
    fence(path,d,rnd()<.5?1.33:-1.33)

  const texture=new T.CanvasTexture(surface)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const settings={vertexColors:true,side:T.DoubleSide}
  const landMat=new T.MeshLambertMaterial({...settings,map:texture})
  const solid=new T.MeshLambertMaterial(settings)
  const terrainMesh=ground.mesh(scene,landMat,false)
  road.mesh(scene,landMat,false)
  trees.mesh(scene,solid)
  details.mesh(scene,solid)
  water.mesh(scene,new T.MeshPhongMaterial({...settings,shininess:30,specular:0x538891}),false)
  const village=createVillage(2+index,index===0)
  village.root.scale.x=Math.sign(vx)
  village.root.position.set(vx,0,vz)
  scene.add(village.root)
  const chimneys=village.chimneys.map(p=>p.clone().multiply(village.root.scale).add(village.root.position))
  const groundY=roadHeight(bank,approaches)
  function heroY(x,z) {
    if (padDist(x,z)<1.17) return .26
    const b=bank(x,z), d=roadDistance(x,z)
    if (d<1.08) return groundY(x,z,b)
    return max(waterY+.08,height(x,z,b,d)+.04)
  }
  const markerY=markerHeight(terrainMesh,land,groundY,waterY)
  return {scene, stream, chimneys, heroY, groundY, markerY, bridges, yard:village.yard}
}
