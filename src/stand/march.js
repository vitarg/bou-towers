import {Vector3} from 'three'
import {units} from '../campaign.js'

const {min,max,sin,cos,hypot,floor,atan2}=Math

// When entering from the arrows, prefer a rider on either bridge. Tapping
// a specific soldier on the field always overrides the default subject.
export function onMarch(v){
  let best=Infinity,subject
  for(const p of v.b.enemies){
    const span=v.land.bridges[p.path]
    const score=Math.abs((span.from+span.to)*.5-p.progress)+(units[p.kind].horse?0:4)
    if(score<best){
      best=score
      subject=p
    }
  }
  return subject
}

export function pickSoldier(v,x,y){
  let best=Infinity,subject
  for(const p of v.b.enemies){
    const {x:u,y:h,z:w}=v.position(p)
    const horse=units[p.kind].horse
    const base=h??v.land.groundY(u,w)
    const scale=v.unit(u,base+.76,w)
    if(scale<=0)continue
    const [x0,y0]=v.screen(u,base+(horse?1.03:.58),w)
    const gap=hypot(x-x0,y-y0)
    if(gap<best&&gap<max(v.compact?21:13,scale*(horse?1.12:.72))){
      subject=p
      best=gap
    }
  }
  return subject
}

// A three-quarter view separates the rider from the neck of the horse and
// shows the cross-belts of marching infantry. Prefer a low horizon, but let
// an intervening tower, a parapet or another soldier change the composition.
export function marchAngle(heading,mounted,sweep){
  let best=Infinity,yaw=0
  for(let i=-13;i<=13;i++){
    const a=i*.098
    const facing=cos(a-heading)
    const cost=max(.083,sweep(a))+.42*Math.abs(facing-(mounted?.62:.76))+.053*Math.abs(a)
    if(cost<best){
      best=cost
      yaw=a
    }
  }
  return yaw
}

// Rasterise the large, fixed obstacles once per landscape. Each cell holds
// the highest point of a face. Moving people are added on a private copy.
const maps=new WeakMap()
const n=400
const cell=x=>min(n-1,max(0,floor(n*.5+x*8)))
function box(grid,x0,z0,x1,z1,top){
  if(x0>25||z0>25||x1< -25||z1< -25)return
  const to=cell(x1),end=cell(z1),from=cell(x0)
  for(let j=cell(z0);j<=end;j++)for(let i=from;i<=to;i++){
    const k=j*n+i
    grid[k]=max(grid[k],top)
  }
}
function terrain(land){
  if(maps.has(land))return maps.get(land)
  const grid=new Float32Array(n*n)
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const name of ['arch','crags','timber','rocks','trunks','aul','joinery']){
    const node=land.scene.getObjectByName(name)
    if(!node)continue
    node.updateWorldMatrix(true,true)
    node.traverse(obj=>{
      if(!obj.isMesh||obj.isInstancedMesh)return
      const {geometry:g,matrixWorld:m}=obj
      const pos=g.attributes.position
      for(let i=0;i<(g.index??pos).count;i+=3){
        a.fromBufferAttribute(pos,g.index?g.index.getX(i):i).applyMatrix4(m)
        b.fromBufferAttribute(pos,g.index?g.index.getX(i+1):i+1).applyMatrix4(m)
        c.fromBufferAttribute(pos,g.index?g.index.getX(i+2):i+2).applyMatrix4(m)
        const y=max(a.y,b.y,c.y)
        if(y<.09)continue
        box(grid,min(a.x,b.x,c.x),min(a.z,b.z,c.z),max(a.x,b.x,c.x),max(a.z,b.z,c.z),y)
      }
    })
  }
  for(const batch of land.scene.getObjectByName('forest').children){
    if(batch.name!=='boughs')continue
    const p=batch.instanceMatrix.array
    for(let i=0;i<p.length;i+=16){
      const x=p[i+12],z=p[i+14],height=p[i+5],r=height*(batch.castShadow?.312:.87)
      box(grid,x-r,z-r,x+r,z+r,p[i+13]+1.08*height)
    }
  }
  maps.set(land,grid)
  return grid
}

// Precompute the minimum safe elevation for the entire sweep while the
// battle is frozen. Limit the slope in both directions so the lens starts
// rising before a post reaches the edge of the frame.
export function clearance(view,subject,base,radius){
  const {b,land}=view
  const grid=terrain(land).slice()
  for(const p of b.pads)if(p.tower){
    const {x,z}=p,top={archer:4.83,rifle:5.96,cannon:3.87}[p.tower.kind]
    box(grid,x-1.26,z-1.26,x+1.26,z+1.26,top)
    box(grid,x-2.32,z-1.39,x-.79,z-.49,top)
  }
  function avoid(p){
    const {x,z}=p,horse=units[p.kind]?.horse
    const r=horse?.59:.31
    box(grid,x-r,z-r,x+r,z+r,land.groundY(x,z)+(p===b.hero?1.81:horse?2.16:1.18))
  }
  if(subject&&b.hero)avoid(b.hero)
  for(const p of b.enemies)if(p!==subject)avoid(p)
  const {x,z}=subject?view.position(subject):b.hero
  const arc=1.48,steps=176,step=2*arc/steps
  const curve=new Float32Array(steps+1)
  for(let i=0;i<=steps;i++){
    const yaw=step*i-arc,s=sin(yaw),c=cos(yaw)
    let pitch=subject?-.155:0
    for(let d=.54;d<radius+.31;d+=.1){
      const u=x+s*d,v=z+c*d
      let top=0
      for(let j=-2;j<=2;j++){
        const side=j*.115
        top=max(top,grid[cell(u+c*side)+cell(v-s*side)*n])
      }
      const gap=d<radius-1?top+.105:top+.35
      if(gap>base-.65)pitch=max(pitch,atan2(gap-base,d))
    }
    curve[i]=min(1.34,pitch)
  }
  const slope=step*2.18
  for(let i=1;i<=steps;i++)curve[i]=max(curve[i],curve[i-1]-slope)
  for(let i=steps;i>0;i--)curve[i-1]=max(curve[i-1],curve[i]-slope)
  return yaw=>{
    const f=(yaw+arc)/step,i=min(steps-1,max(0,floor(f)))
    return curve[i]+(curve[i+1]-curve[i])*(f-i)
  }
}
