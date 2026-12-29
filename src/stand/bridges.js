import {tint} from '../terrain.js'

const {sin,cos,PI}=Math

export function gatehouses(path,from,to){
  return [from-.87,to+.56].map(at=>({at,...path.at(at,-1.59)}))
}

// Two narrow gatehouses on the upstream side. Keep the low parapet on the
// side facing the player, so the riders remain visible against the arch.
export function gate(stone,mill,cloth,path,from,to){
  for(const {x,z,yaw,at} of gatehouses(path,from,to)){
    const mortar=tint('#69523d'),slate=tint('#76624d')
    const point=(u,y,v)=>[x+u*cos(yaw)+v*sin(yaw),y,z+v*cos(yaw)-u*sin(yaw)]
    for(let i=0;i<10;i++){
      const side=.742-i*.018,h=-.366+i*.187
      stone.box(x,h,z,side-.023,.187,side-.023,yaw,mortar)
      const count=2+i%2
      for(const sign of [-1,1])for(let j=0;j<count;j++){
        const u=side*((j+.5)/count-.5),v=sign*(side*.25+.002)
        const centre=i%2?point(u,h,v):point(v,h,u)
        const color=tint('#c6a579',.84+.19*cos(2*i+6*at+4*j+sign))
        stone.box(...centre,side/count-.008,.179,side*.5-.004,yaw+(i%2?0:PI/2),color)
      }
      if(i===2||i===8)stone.box(x,h+.072,z,side+.077,.069,side+.077,yaw,slate)
    }
    stone.box(...point(0,1.034,-.31),.077,.29,.03,yaw,tint('#3a2f21'))
    stone.box(...point(0,.881,-.32),.157,.036,.053,yaw,tint('#e0c599'))
    stone.box(x,1.457,z,.711,.098,.711,yaw,slate)
    stone.box(x,1.537,z,.767,.086,.767,yaw,tint('#dfc493'))
    for(const a of [-.26,.26])for(const b of [-.26,.26]){
      stone.box(...point(a,1.356,b),.117,.149,.117,yaw,tint('#c4a372'))
      stone.box(...point(a,1.67,b),.197,.193,.197,yaw,tint('#bea583'))
      stone.box(...point(a,1.78,b),.211,.045,.211,yaw,tint('#f3d9b4'))
    }
    mill.post(x,z,1.53,2.185,.052,tint('#85522d'))
    cloth.pennon(x,2.14,z,.861,.362)
  }
}

// Short, taut hangers tie the oak cross-beams to the two sagging hawsers.
// Three strands wrap around each other between the anchor posts.
export function ropeBridge(detail,mill,boards,posts,land){
  const first=boards[0],last=boards.at(-1)
  const {bank,rx,width}=land
  mill.span(boards,{bank,posts,rx,width},true)
  const oak=tint('#8d5630'),nut=tint('#693b21'),jute=tint('#c69855')
  // One continuous three-lobed cross-section. The narrow dark valleys
  // between the strands wind along the span with no internal end caps.
  const fibers=[tint('#e0a55c'),tint('#be8246'),tint('#f2c37f')]
  const strands=fibers.flatMap(dye=>[.66,1.02,1.12,.77].map(k=>dye.clone().multiplyScalar(k)))
  const seat=(row,w,h,d=0)=>[row.x+row.sx*w-row.sz*d,h,row.z+row.sz*w+row.sx*d]
  for(const side of [-1,1]){
    for(const row of [first,last]){
      const [x,,z]=seat(row,side*1.04,0)
      const dir=row===first?-1:1
      if(bank(x,z)<0)posts.push({x,z,u:(x-rx(z))/(width(z)-.12)})
      mill.post(x,z,-1.33,1.454,.173,oak)
      mill.bind(x,z,1.253,.175,6)
      mill.bind(x,z,.337,.175,3)
      const anchor=seat(row,side*1.19,.23,dir*.866)
      mill.post(anchor[0],anchor[2],-.64,.3,.162,nut)
      mill.beam([x,.92,z],anchor,.097,.083,oak)
      mill.beam([x,1.322,z],anchor,.046,.048,jute)
      mill.bind(anchor[0],anchor[2],.158,.164,4)
      if(side<0)mill.fixtures.push([x,1.464,z])
    }
    const cable=(t,a,r)=>{
      const w=side*1.04+r*cos(a)
      const h=1.314-2.53*t*(1-t)+r*sin(a)
      const start=seat(first,w,h),end=seat(last,w,h)
      return [start[0]*(1-t)+end[0]*t,h,start[2]*(1-t)+end[2]*t]
    }
    let previous
    for(let i=0;i<=56;i++){
      const t=i/56
      const ring=strands.map((_,j)=>cable(t,(t*7+j/12)*2*PI,j%4===0?.029:.045))
      if(previous)for(let j=0;j<12;j++){
        const k=(j+1)%12
        detail.quad(previous[j],previous[k],ring[k],ring[j],strands[j])
      }
      previous=ring
    }
    for(let i=1;i<8;i++){
      const top=cable(i/8,0,0)
      const [x,,z]=top
      mill.beam([x,-.096,z],top,.03,.032,jute)
      detail.box(x,top[1],z,.115,.117,.113,-.13,nut)
      mill.bind(x,z,top[1]-.069,.114,4)
      if(side<0){
        const offset=(1-i/8)*first.sx+i/8*last.sx
        const rise=(1-i/8)*first.sz+i/8*last.sz
        mill.beam([x-.099*offset,-.057,z-.099*rise],
                  [x+2.18*offset,-.057,z+2.18*rise],.123,.125,nut)
      }
    }
  }
}
