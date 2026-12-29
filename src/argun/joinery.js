import {Color,Matrix4,Vector3} from 'three'
import {model} from '../models.js'

// Keep the grain on the same piece of wood when a sloping rail is fitted,
// or when a board flexes with the suspension bridge. End grain is radial.
export function joinery(layer,seed) {
  const rand=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const fixtures=[]
  function timber(key,matrix,axis,gain=1) {
    const shape=model(key),start=layer.offset
    layer.stamp(shape,matrix,new Color().setScalar(gain))
    if(!layer.strata)return
    const {position,normal}=shape.attributes,uv=layer.strata
    const across=(axis+1)%3,other=(axis+2)%3
    const size=new Vector3().setFromMatrixScale(matrix).toArray()
    const salt=rand(.41,5.75)
    for(let i=0,k=start;i<position.count;i++,k+=3){
      const end=Math.abs(normal.getComponent(i,axis))>.9
      const side=end||Math.abs(normal.getComponent(i,across))<.7?across:other
      const along=end?other:axis
      uv[k]=position.getComponent(i,side)*size[side]
      uv[k+1]=position.getComponent(i,along)*size[along]+(end?0:.5*size[axis])
      uv[k+2]=end?-salt:salt
    }
  }
  function beam(a,b,w,h,gain=1){
    const from=new Vector3(...a),to=new Vector3(...b)
    const dir=to.clone().sub(from)
    const side=new Vector3(dir.z,0,-dir.x).normalize()
    const up=dir.clone().cross(side).normalize()
    const matrix=new Matrix4().makeBasis(side.multiplyScalar(w),up.multiplyScalar(h),dir)
    timber('bridge-rail',matrix.setPosition(from.lerp(to,.5)),2,gain)
  }
  function post(x,y,z,fence,angle){
    const top=fence?rand(.449,.545):rand(.565,.605)
    const matrix=new Matrix4().makeRotationY(angle).setPosition(x,y,z)
    matrix.scale(new Vector3(1,top/(fence?.502:.584),1))
    timber(fence?'bridge-stake':'bridge-pier',matrix,1,rand(.87,1.08))
    return y+top
  }
  function deck(boards) {
    // At a bend each plank widens on the outer edge. Fit each half to
    // its actual neighbour, preserving the .129 overhang at both banks.
    for(const [j,row] of boards.entries()){
      const {x,z,sx,sz}=row
      const start=layer.offset
      timber('bridge-board-'+(j%3),new Matrix4(),0,rand(.88,1.13))
      const p=layer.positions
      for(let k=start;k<layer.offset;k+=3){
        const u=p[k],v=p[k+2]
        const next=boards[j+Math.sign(v)]
        let along=v
        if(next){
          const dx=next.x-x+u*(next.sx-sx)
          const dz=next.z-z+u*(next.sz-sz)
          along=Math.abs(v)/.129*.482*(dz*sx-dx*sz)
        }
        p[k]=x+sx*u-sz*along
        p[k+2]=z+sz*u+sx*along
      }
    }
  }
  function span(boards,{bank,posts,rx,width}){
    deck(boards)
    const here=(row,side,y)=>[row.x+row.sx*side,y,row.z+row.sz*side]
    const stations=[]
    for(const [j,row] of boards.entries()){
      const last=j===boards.length-1
      if(j&&row.i%4&&!last)continue
      if(j-stations.at(-1)<2){
        if(last)stations[stations.length-1]=j
      }else stations.push(j)
    }
    for(const side of [-1,1]) {
      for(const [i,index] of stations.entries()){
        const row=boards[index],prev=boards[stations[i-1]]
        const [x,,z]=here(row,side,0)
        const wet=bank(x,z)<0
        if(wet)posts.push({x,z,u:(x-rx(z))/(width(z)-.12)})
        const h=post(x,0,z,false,Math.atan2(row.sx,row.sz))
        if(side<0?i===stations.length-1:i===0)fixtures.push([x,h,z])
        if(!prev)continue
        const way=(k,l,t)=>here(k,side*l,t)
        beam(way(prev,1.007,.443),way(row,1.007,.443),.095,.084,1.08)
        beam(way(prev,.913,-.082),way(row,.913,-.082),.203,.193,.67)
        beam(way(prev,.865,.16),way(row,.865,.16),.087,.058,.69)
        const prevWet=bank(prev.x+prev.sx*side,prev.z+prev.sz*side)<0
        if(wet||prevWet){
          beam(way(prev,.962,wet?-.083:-.562),way(row,.962,wet?-.562:-.083),.094,.108)
          if(wet&&prevWet)
            beam(way(prev,1.055,-.562),way(row,1.055,-.083),.079,.091,.95)
        }
      }
    }
  }
  function fence({x,y,z,yaw},previous) {
    const top=post(x,y,z,true,yaw+Math.PI/2)
    if(!previous)fixtures.push([x,top,z])
    else for(const h of [.145,.339]){
      beam([previous.x,previous.y+h,previous.z],[x,y+h+rand(-.022,.022),z],.058,.064,rand(.81,1.08))
    }
  }
  return {span,deck,fence,fixtures}
}
