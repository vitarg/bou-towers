import {Color,Vector3} from 'three'

const {min,sin,cos,hypot,PI}=Math
const TAU=2*PI
const oak=new Color('#965c32'),honey=new Color('#c99157'),pine=new Color('#d79152')
const shadow=new Color('#563c27'),twine=new Color('#ceb276'),iron=new Color('#42352c')
const tone=(c,k)=>c.clone().multiplyScalar(k)
const vec=point=>new Vector3(...point)

// Hand-hewn timber in a local grain frame. A shallow bevel keeps a thin
// sunlit edge even on a beam that spans several metres. The two end caps
// have their own coordinates so growth rings face out of the timber.
export function joinery(layer,detail,seed) {
  const rand=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function beam(a,b,w,h,color,round=.113,fit){
    const from=vec(a),to=vec(b)
    const dir=to.clone().sub(from)
    const len=dir.length()
    if(len<.002)return
    dir.normalize()
    const radial=new Vector3(-dir.z,0,dir.x)
    if(radial.lengthSq()<.001)radial.set(1,0,0)
    radial.normalize()
    const up=radial.clone().cross(dir)
    const r=min(w,h)*round, salt=rand(.41,5.75)
    const end=rand(.963,1.018)
    const ring=[[-w/2+r,-h/2],[w/2-r,-h/2],[w/2,-h/2+r],[w/2,h/2-r],
                [w/2-r,h/2],[-w/2+r,h/2],[-w/2,h/2-r],[-w/2,-h/2+r]]
    const position=(p,x,y)=>p.clone().addScaledVector(radial,x).addScaledVector(up,y).toArray()
    const list=ring.map(([x,y])=>fit
      ? [position(from,fit(0,x),y),position(to,fit(1,x),y)]
      : [position(from,x,y),position(to,x*end,y*end)])
    const cap=tone(color,dir.y>.99?1.55:.93)
    let cross=0
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const next=cross+hypot(ring[j][0]-ring[i][0],ring[j][1]-ring[i][1])
      const [a0,a1]=list[i],[b0,b1]=list[j]
      const tint=[.51,.67,.87,1.32,1,1.41,.84,.69][i]
      const face=tone(color,tint)
      const shade=tone(face,from.y<-.3?.47:.82)
      const p=[...a0,cross,0,salt],q=[...a1,cross,len,salt]
      const u=[...b1,next,len,salt],v=[...b0,next,0,salt]
      layer.tri(p,q,v,shade,face,shade)
      layer.tri(q,u,v,face,face,shade)
      cross=next
    }
    for(const k of [0,1]){
      const v=idx=>[...list[idx][k],...ring[idx],-salt]
      for(let i=1;i<7;i++)layer.tri(v(0),v(k?i+1:i),v(k?i:i+1),cap)
    }
  }

  function post(x,z,base,top,size,dye){
    beam([x,base,z],[x,top+.018,z],size,size*1.03,dye,.215)
  }
  function bind(x,z,y,size,turns){
    // Wound rope follows the cross section, with a tucked knot at the end.
    const d=size*.526
    for(let i=0;i<turns;i++){
      const h=y+i*.022
      const dye=tone(twine,rand(.71,1.02))
      const p=a=>[x+Math.sign(cos(a))*Math.abs(cos(a))**.61*d,h+.008*sin(a+i*.59),z+Math.sign(sin(a))*Math.abs(sin(a))**.61*d]
      for(let j=0;j<10;j++){
        const a=p(j*TAU/10),b=p((j+1)*TAU/10)
        const above=([x,h,z])=>[x,h+.019,z]
        detail.quad(a,b,above(b),above(a),dye)
      }
    }
    detail.box(x+d,y+.028,z+d*.19,.027,.063,.045,.36,twine)
  }
  function nail(x,z,y,r){
    const point=(i,d,k)=>[x+r*d*cos(i*TAU/6),y+k,z+r*d*sin(i*TAU/6)]
    for(let i=0;i<6;i++) {
      const a=point(i,1,.003),b=point(i+1,1,.003)
      detail.tri(a,b,[x,y+.01,z],iron)
      detail.quad(a,b,point(i+1,1.35,.001),point(i,1.35,.001),shadow)
    }
  }
  const fixtures=[]
  function span(boards,{bank,posts,rx,width},deckOnly=false){
    if(boards.length<2)return
    const here=(board,side,y)=>[board.x+board.sx*side,y,board.z+board.sz*side]
    const last=boards.length-1
    const stations=[]
    for(let j=0;j<=last;j++){
      const row=boards[j]
      const toneMap=oak.clone().lerp(pine,rand(.41,.89)).multiplyScalar(rand(.92,1.2))
      const lip=.15+rand(-.004,.003)
      const ends=[rand(-1.116,-1.058),rand(1.054,1.116)]
      // On bends, fit each end of the plank halfway towards its neighbours.
      // Rectangles overlapped inside the turn and left wedges of daylight outside.
      const cut=rand(.944,.974)
      const fit=(end,x)=>{
        const next=boards[j+Math.sign(x)]
        if(!next)return x*.258/row.step
        const dx=next.x-row.x+ends[end]*(next.sx-row.sx)
        const dz=next.z-row.z+ends[end]*(next.sz-row.sz)
        return Math.abs(x)*(dz*row.sx-dx*row.sz)*cut/row.step
      }
      beam(here(row,ends[0],lip-.078),here(row,ends[1],lip-.078),row.step,.156,toneMap,.095,fit)
      for(const side of [-1,1]){
        const [x,,z]=here(row,side*rand(.75,.833),0)
        nail(x,z,lip,.021)
      }
      if(!j||row.i%4===0||j===last){
        const prev=stations.at(-1)
        if(prev&&j-prev<2){
          if(j===last)stations[stations.length-1]=j
        }else stations.push(j)
      }
    }
    if(deckOnly)return
    for(const side of [-1,1]) {
      for(let i=0;i<stations.length;i++){
        const row=boards[stations[i]],prev=i?boards[stations[i-1]]:null
        const [x,,z]=here(row,side,0)
        const wet=bank(x,z)<0
        if(wet)posts.push({x,z,u:(x-rx(z))/(width(z)-.12)})
        const h=rand(.548,.612)
        post(x,z,wet?-1.31:-.86,h,.159,tone(oak,rand(.86,1.01)))
        if(side<0?i===stations.length-1:i===0)fixtures.push([x,h+.01,z])
        bind(x,z,.372,.16,3)
        if(wet)bind(x,z,-.275,.16,2)
        if(!prev)continue
        const way=(k,l,t)=>here(k,side*l,t)
        beam(way(prev,1.007,.443),way(row,1.007,.443),.095,.084,tone(honey,.89),.18)
        beam(way(prev,.913,-.082),way(row,.913,-.082),.203,.193,oak,.16)
        beam(way(prev,.865,.16),way(row,.865,.16),.087,.058,tone(oak,.92))
        const prevWet=bank(prev.x+prev.sx*side,prev.z+prev.sz*side)<0
        if(wet||prevWet){
          const a=way(prev,.962,wet?-.083:-.562),b=way(row,.962,wet?-.562:-.083)
          beam(a,b,.094,.108,pine)
          if(wet&&prevWet)
            beam(way(prev,1.055,-.562),way(row,1.055,-.083),.079,.091,honey)
        }
      }
    }
  }
  function fence(current,previous) {
    const {x,y,z}=current
    const h=rand(.414,.54)
    post(x,z,y-.113,y+h,.092,tone(oak,rand(.78,1.18)))
    if(!previous)fixtures.push([x,y+h+.01,z])
    if(previous){
      for(const k of [.145,.339]){
        const rough=rand(-.022,.022)
        beam([previous.x,previous.y+k,previous.z],[x,y+k+rough,z],.058,.064,tone(pine,rand(.73,.98)),.17)
      }
      if(rand(0,1)<.39)bind(x,z,y+.297,.094,2)
    }
  }
  return {span,fence,beam,fixtures,post,bind}
}
