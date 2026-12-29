import {Matrix4} from 'three'
import {model} from '../models.js'

// Fit the 3.82 m vault to the bend. Interpolate between the same cross
// sections for every stone, including the thin bevels at mortar joints.
export function stoneBridge(layer,path,start,end,lanterns) {
  const sections=Array.from({length:15},(_,i)=>{
    const {x,z,yaw}=path.at(start+(end-start)*i/14)
    return {x,z,sx:Math.cos(yaw),sz:-Math.sin(yaw)}
  })
  const first=layer.offset
  layer.stamp(model('bridge-vault'),new Matrix4())
  const p=layer.positions
  for(let k=first;k<layer.offset;k+=3){
    const u=p[k],f=(p[k+2]/3.82+.5)*14
    const i=Math.max(0,Math.min(13,Math.floor(f))),t=f-i
    const a=sections[i],b=sections[i+1]
    p[k]=(a.x+u*a.sx)*(1-t)+(b.x+u*b.sx)*t
    p[k+2]=(a.z+u*a.sz)*(1-t)+(b.z+u*b.sz)*t
  }
  for(const side of [1,-1]){
    const {x,z}=path.at(side>0?start+(end-start)/24:end-(end-start)/24,side*1.003)
    lanterns.push([x,.6,z])
  }
}
