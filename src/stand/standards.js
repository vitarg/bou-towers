import {DoubleSide,DynamicDrawUsage,Matrix4,MeshLambertMaterial,Vector3} from 'three'
import {Layer,tint} from '../terrain.js'
import {model} from '../models.js'
import {gust} from '../argun/wind.js'

const {sin,cos}=Math

// A free pennon draws out in the valley wind. A standard hangs from a
// horizontal rod, so only its hem lifts. Keep both in one double-sided mesh.
export function standards(){
  const cloth=new Layer(),panels=[]
  function panel(x,y,z,theta,w,h,free=false){
    const c=cos(theta),s=sin(theta)
    const start=cloth.offset
    const fabric=model(free?'watch-pennon':'watch-banner')
    const frame=new Matrix4().makeRotationY(theta).scale(new Vector3(w,h,w)).setPosition(x,y,z)
    cloth.stamp(fabric,frame,tint('#ffffff',.98+.09*cos(x)))
    // Both meshes have a unit span from the rod. Vertices on both sides
    // of each colour seam must move together, exactly zero at the rod.
    const {position}=fabric.attributes
    const folds=new Map()
    for(let i=0;i<position.count;i++){
      const u=free?position.getX(i):-position.getY(i)
      if(!folds.has(u))folds.set(u,[])
      folds.get(u).push(start+3*i)
    }
    panels.push({folds,phase:x*.7+z*.45,c,s,free,x,z})
  }
  function finish(scene){
    const flags=cloth.mesh(scene,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}))
    flags.name='standards'
    const p=flags.geometry.getAttribute('position').setUsage(DynamicDrawUsage)
    const rest=p.array.slice()
    let last
    return time=>{
      if(last===time)return
      last=time
      for(const {folds,phase,c,s,free,x,z} of panels){
        const scale=free?.141:.039
        const wave=gust(time-.32,x,z)
        const wind=.62+.2*sin(time*1.72+phase)+.78*wave
        for(const [u,indices] of folds){
          const pulse=sin(time*5.45+phase-u*7)
          const swell=scale*wind*u*(pulse+.38*sin(time*7.9+phase-u*9)+(free?.62*wave:1.55))
          for(const i of indices){
            p.array[i]=rest[i]+s*swell
            p.array[i+1]=rest[i+1]+(free?.25*swell:swell*.18)
            p.array[i+2]=rest[i+2]+c*swell
          }
        }
      }
      p.needsUpdate=true
    }
  }
  return {banner:panel,pennon:(x,y,z,w,h)=>panel(x,y,z,-.19,w,h,true),finish}
}
