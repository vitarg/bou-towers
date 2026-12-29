import {Matrix4} from 'three'
import {model} from '../models.js'

export function gatehouses(path,from,to){
  return [from-.87,to+.56].map(at=>({at,...path.at(at,-1.59)}))
}

export function gate(stone,cloth,path,from,to){
  for(const {x,z,yaw} of gatehouses(path,from,to)){
    stone.stamp(model('bridge-gatehouse'),new Matrix4().makeRotationY(yaw).setPosition(x,0,z))
    cloth.pennon(x,2.14,z,.861,.362)
  }
}

// Stretch the Blender rig between the two piles. A change of approach
// angle skews both cables and their cross-beams together. The stay and pin
// on each bank follow that bank's direction, retaining their true length.
export function ropeBridge(detail,mill,boards,posts,{bank,rx,width}){
  const first=boards[0],last=boards.at(-1)
  mill.deck(boards)
  const start=detail.offset
  detail.stamp(model('bridge-suspension'),new Matrix4())
  const p=detail.positions
  for(let k=start;k<detail.offset;k+=3){
    const u=p[k],v=p[k+2]
    const t=Math.max(0,Math.min(1,.5+v/3.556))
    const end=v<0?first:last,extra=v-(t-.5)*3.556
    p[k]=(first.x+first.sx*u)*(1-t)+(last.x+last.sx*u)*t-end.sz*extra
    p[k+2]=(first.z+first.sz*u)*(1-t)+(last.z+last.sz*u)*t+end.sx*extra
  }
  for(const side of [-1,1]){
    for(const row of [first,last]){
      const x=row.x+row.sx*side*1.04,z=row.z+row.sz*side*1.04
      if(bank(x,z)<0)posts.push({x,z,u:(x-rx(z))/(width(z)-.12)})
      if(side<0)mill.fixtures.push([x,1.463,z])
    }
  }
}
