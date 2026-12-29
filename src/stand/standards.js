import {DoubleSide,DynamicDrawUsage,MeshLambertMaterial} from 'three'
import {Layer,tint} from '../terrain.js'
import {gust} from '../argun/wind.js'

const {sin,cos,abs}=Math

class Fabric extends Layer {
  weight=[]
  vertex(p,color){
    super.vertex(p,color)
    this.weight.push(p[3])
  }
}

// A free pennon draws out in the valley wind. A standard hangs from a
// horizontal rod, so only its hem lifts. Keep both in one double-sided mesh.
export function standards(){
  const cloth=new Fabric(),panels=[]
  const gold=tint('#ffbc4c',1.45),light=tint('#ffdf8a',1.23)
  function panel(x,y,z,theta,w,h,free=false){
    const c=cos(theta),s=sin(theta)
    const start=cloth.offset
    const dye=tint(free?'#087788':'#096074',.9+.11*cos(x))
    const pt=(u,v,lift=0)=>{
      const r=free?w*u:w*(u-.5)
      const down=free?(v*(1-.89*u)+u*(.435+.22*u))*h:v*h
      const billow=(free?.019:.052)+h*(free?.103*u*sin(8*u):.026*sin(14*u)*v)
      return [x+c*r+s*(billow+lift),y-down,z-s*r+c*(billow+lift),free?u:v]
    }
    const rect=(u,v,a,b,col,lift=0)=>cloth.quad(pt(u,v,lift),pt(u,b,lift),pt(a,b,lift),pt(a,v,lift),col)
    for(let i=0;i<16;i++){
      const u=i/16,r=u+1/16
      const color=dye.clone().multiplyScalar(.96+.12*sin(16*u))
      for(let j=0;j<7;j++)rect(u,j/7,r,(j+1)/7,color)
      rect(u,0,r,.032,gold,.002)
      rect(u,.953,r,1,gold,.003)
    }
    if(!free){
      // A stepped lozenge, sewn into the folds of the cloth.
      for(let i=0;i<20;i++){
        const u=.18+i*.032
        const stripe=a=>.21*(1-abs(a-.5)/.32)
        for(const sign of [-1,1]){
          const stitch=(a,t)=>pt(a,.52+sign*(stripe(a)+t),.007)
          cloth.quad(stitch(u,0),stitch(u+.032,0),stitch(u+.032,.031),stitch(u,.031),gold)
        }
      }
      cloth.quad(pt(.5,.457,.01),pt(.571,.52,.01),pt(.5,.583,.01),pt(.429,.52,.01),light)
    }
    // Every vertex on a given fold moves together. Compute the wind
    // once for that fold, including both sides of the gold stitching.
    const folds=new Map()
    for(let i=start;i<cloth.offset;i+=3){
      const u=cloth.weight[i/3]
      if(!folds.has(u))folds.set(u,[])
      folds.get(u).push(i)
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
