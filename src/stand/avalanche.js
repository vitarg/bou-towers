import {CatmullRomCurve3,MathUtils,Sphere,Vector3} from 'three'
import {particles,powder} from '../argun/powder.js'

const {sin,cos,min}=Math
const {smoothstep}=MathUtils
const descent=5.8,rollers=36,plumes=48
const progress=t=>t*(.16+.84*t)

// The rumble and the snow share the scene clock, including replay seeks.
export function avalancheAge(time){
  return time<5?time-5:(time-5)%89
}

export function avalanche(scene,chute){
  const path=new CatmullRomCurve3(chute)
  const cloud=particles(rollers+plumes)
  const g=cloud.geometry,{origin,tip,params}=g.attributes
  const p=new Vector3()
  cloud.name='avalanche'
  cloud.visible=false
  cloud.renderOrder=0
  cloud.frustumCulled=true
  g.boundingSphere=new Sphere().setFromPoints(path.points)
  g.boundingSphere.radius+=5
  scene.add(cloud)

  function puff(distance,side,rise,r,life,opacity,seed){
    path.getPointAt(distance,p)
    // Let the inversion layer swallow the front as it reaches the valley.
    opacity*=smoothstep(p.y,7.5,12)
    if(opacity<.001)return
    const i=g.instanceCount++
    origin.setXYZW(i,p.x+side,p.y+rise,p.z+.56*r,r)
    tip.setXYZW(i,p.y-r,.86,0,powder)
    params.setXYZW(i,life,opacity,0,seed)
  }

  let previous
  return time=>{
    if(previous===time)return
    previous=time
    const age=avalancheAge(time)
    cloud.visible=false
    g.instanceCount=0
    if(age<=0||age>=descent+4.5)return
    // Powder left by the advancing front drifts out and settles slowly.
    for(let i=0;i<plumes;i++){
      const seed=i*2.4,t=(i+1)/plumes
      const life=(age-t*descent)/(3.6+.9*sin(seed*1.7))
      if(life<=0||life>=1)continue
      const width=.48+1.6*t*t
      const r=width*(.63+.94*life+.16*cos(seed))
      const drift=width*sin(seed)*(.47+life)+.73*life*t
      puff(min(1,progress(t)+.12*t*life),drift,r*life*.62,r,life,(.28+.3*t)*sin(Math.PI*life),seed)
    }
    // A dense rolling front accelerates and fans out below the narrow chute.
    for(let i=0;i<rollers;i++){
      const seed=i*2.4,t=(age-i*.049)/(descent+.24*sin(seed))
      if(t<=0||t>=1)continue
      const width=.44+1.7*t*t
      const r=width*(.59+.2*cos(seed*1.4)+.09*sin(seed+age*4))
      const side=width*(.66*sin(seed)+.14*cos(age*3+seed))
      puff(progress(t),side,r*.24,r,age*.47,.88*smoothstep(t,0,.1),seed)
    }
    cloud.visible=g.instanceCount>0
    if(cloud.visible)origin.needsUpdate=tip.needsUpdate=params.needsUpdate=true
  }
}
