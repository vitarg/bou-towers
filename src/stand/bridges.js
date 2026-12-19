import {tint} from '../terrain.js'

const {sin,cos,PI}=Math

export function gatehouses(path,from,to){
  return [from-.87,to+.56].map(at=>({at,...path.at(at,-1.59)}))
}

// Two narrow gatehouses on the upstream side. Keep the low parapet on the
// side facing the player, so the riders remain visible against the arch.
export function gate(stone,mill,cloth,path,from,to){
  for(const {x,z,yaw,at} of gatehouses(path,from,to)){
    for(let i=0;i<10;i++){
      const side=.742-i*.018
      const color=tint('#b09872',.89+.19*cos(2*i+6*at))
      stone.box(x,-.366+i*.187,z,side,.189,side,yaw,color)
      if(i===2||i===8)stone.box(x,-.294+i*.187,z,side+.077,.069,side+.077,yaw,tint('#84735d'))
    }
    const nx=x-.301*sin(yaw),nz=z-.301*cos(yaw)
    stone.box(nx,1.034,nz,.077,.29,.03,yaw,tint('#3a2f21'))
    stone.box(x,1.457,z,.711,.098,.711,yaw,tint('#84735d'))
    stone.box(x,1.537,z,.767,.086,.767,yaw,tint('#dfc493'))
    for(const a of [-.26,.26])for(const b of [-.26,.26]){
      const px=x+a*cos(yaw)+b*sin(yaw),pz=z+b*cos(yaw)-a*sin(yaw)
      stone.box(px,1.67,pz,.197,.193,.197,yaw,tint('#bea583'))
      stone.box(px,1.78,pz,.211,.045,.211,yaw,tint('#f3d9b4'))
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
  const fibers=[tint('#f0c07e'),tint('#a46a37'),tint('#e0b278')]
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
    for(let j=0;j<3;j++){
      const fiber=t=>cable(t,(t*7+j/3)*PI*2,.021)
      for(let i=0;i<40;i++)mill.beam(fiber(i/40),fiber((i+1)/40),.043,.038,fibers[j])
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
