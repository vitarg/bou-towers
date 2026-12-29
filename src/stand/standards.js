import {DoubleSide,DynamicDrawUsage,MeshLambertMaterial} from 'three'
import {Layer,tint} from '../terrain.js'
import {gust} from '../argun/wind.js'

const {sin,cos,abs,max}=Math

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
  const gold=tint('#ffb949',1.34),light=tint('#ffe2a2',1.23),hem=tint('#073d4a')
  function panel(x,y,z,theta,w,h,free=false){
    const c=cos(theta),s=sin(theta)
    const start=cloth.offset
    const dye=tint(free?'#087d8d':'#096878',.9+.11*cos(x))
    const pt=(u,v)=>{
      const r=free?w*u:w*(u-.5)
      const down=free?v*(1-.89*u)+u*(.435+.22*u):v-.35*abs(2*u-1)*max(0,v-.72)
      const billow=.019+h*(free?.103*u*sin(8*u):(.031+.027*sin(14*u))*v)
      return [x+c*r+s*billow,y-down*h,z-s*r+c*billow,free?u:v]
    }
    // Cut the lozenge and braid into the fabric itself. At a diamond's
    // points a strip ends in a single triangle shared with the next colour.
    const cuts=i=>{
      if(free)return [0,.064,.49,.93,1]
      const half=size=>.047*max(0,size-abs(i-6))
      const a=half(4),b=half(3),d=half(1)
      return [0,.055,.22,.46-a,.46-b,.46-d,.46+d,.46+b,.46+a,.72,.859,.89,.954,1]
    }
    const bands=free?[gold,dye,dye,gold]:[gold,dye,dye,gold,dye,light,dye,gold,dye,dye,hem,gold,hem]
    let left=cuts(0)
    for(let i=0;i<12;i++){
      const right=cuts(i+1)
      const a=left.map(v=>pt(i/12,v)),b=right.map(v=>pt((i+1)/12,v))
      const fold=.94+.17*sin(14*(i+.5)/12)
      for(const [j,color] of bands.entries()){
        const tone=color.clone().multiplyScalar(fold)
        if(left[j]<left[j+1])cloth.tri(a[j],a[j+1],b[j],tone)
        if(right[j]<right[j+1])cloth.tri(a[j+1],b[j+1],b[j],tone)
      }
      left=right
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
