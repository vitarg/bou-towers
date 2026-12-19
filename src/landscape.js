import * as T from 'three'
import { dist } from './battle.js'
import { createVillage } from './village.js'
import { Layer,terrain,trackDistance,animateStream,blend,ramp,tint,clamp } from './terrain.js'
import { valley } from './argun/valley.js'

const { sin, cos, abs, sqrt, min, max, floor, PI } = Math
const tau = PI * 2

// Follow the bend at the eastern end of the ridge. Adjacent stones share
// cross sections, so the outside of the turn never opens up between them.
function stoneBridge(layer,paving,path,start,end) {
  const at=(u,w,y)=>{
    const {x,z}=path.at(blend(start,end,(u+1)/2),w)
    return [x,y,z]
  }
  const mortar=tint('#696866')
  const limestone=tint('#c6bcaa')
  const block=(a,b,left,right,y,hue)=>{
    const ring=(inset,h)=>[
      at(a+inset,left+inset,h),at(b-inset,left+inset,h),
      at(b-inset,right-inset,h),at(a+inset,right-inset,h),
    ]
    const base=ring(0,.134), top=ring(.012,y)
    const shade=hue.clone().multiplyScalar(.8)
    paving.tri(top[0],top[1],top[2],shade,hue,hue)
    paving.tri(top[0],top[2],top[3],shade,hue,shade)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      layer.quad(base[i],base[j],top[j],top[i],hue)
    }
  }
  for(let i=0;i<10;i++) {
    const a=i/5-1, b=(i+1)/5-1
    const joints=i%2 ? [-.91,-.36,.27,.91] : [-.91,-.65,-.04,.59,.91]
    for(let j=1;j<joints.length;j++) {
      block(a,b,joints[j-1],joints[j],.15,tint('#dfdacd',.94+.16*sin(i*7+j*4)))
    }
    for(const side of [-1,1]) {
      const cap=i===0 || i===9
      block(a,b,side-.09,side+.09,cap?.41:.31,cap?limestone:tint('#bfb7a8',.94+.12*cos(i*4)))
    }
  }

  // The vault rises under the level paving. The outer ends of the wedges
  // fan out towards the banks, with a projecting keystone at the crown.
  const inner=(u,w)=>at(u*.82,w,-.16-1.08*u*u)
  const outer=(u,w)=>at(u,w,.1-.94*u*u)
  for(let i=0;i<11;i++) {
    const a=2*i/11-1, b=2*(i+1)/11-1
    layer.quad(inner(a,-1.04),inner(b,-1.04),inner(b,1.04),inner(a,1.04),mortar)
    for(const side of [-1,1]) {
      const w=side*1.04
      layer.quad(inner(a,w),inner(b,w),at(b,w,.136),at(a,w,.136),mortar)
      const face=(a,b,w)=>[inner(a,w),inner(b,w),outer(b,w),outer(a,w)]
      const base=face(a,b,w)
      const front=face(a+.009,b-.009,side*(i===5?1.18:1.13))
      const hue=i===5?tint('#f1d395'):tint('#cfc4af',.84+.23*sin(i*4))
      layer.quad(...front,hue)
      for(let j=0;j<4;j++) {
        const k=(j+1)%4
        layer.quad(base[j],base[k],front[k],front[j],hue)
      }
    }
  }
}

export function landscape(battle,classic=false) {
  if(battle.index===0 && !classic) return valley(battle)
  const {map, pads, roads, index}=battle
  const scene=new T.Group()
  const [vx,vz]=map.village
  const land=terrain(battle)
  const water=new Layer(), trees=new Layer()
  const {ground,details,surface,rx,width,bank,roadDistance,padDist,vd,height,ao,rock,range,rnd}=land

  // A rippled stream and bank stones follow an independent winding spline.
  const waterY=-.69
  const rocks=[], posts=[]
  let prev=[]
  for(let z=-26;z<22;z+=.42) {
    const row=[]
    for(let i=0;i<=10;i++) {
      const t=i/5-1
      const p=[rx(z)+t*(width(z)+.38),waterY+range(-.025,.025),z+range(-.075,.075)]
      row.push(p)
      if(i && prev.length) {
        const c=tint('#278b9e').lerp(tint('#7ce2d2'),clamp(abs(t)*.77+range(-.26,.19)))
        water.quad(prev[i-1],row[i-1],p,prev[i],c)
      }
    }
    prev=row
    for(const side of [-1,1]) {
      const x=rx(z)+side*(width(z)+range(-.24,.45))
      const r=range(.18,.67)
      let y=height(x,z)-.11
      if(index===1 && roadDistance(x,z)<1.07+r) y=min(y,.1-1.28*r)
      const h=rock(x,y,z,r,tint('#858987',range(.7,1.25)))
      if(index===0 && z>-9 && z<-3 && y+h>waterY) {
        rocks.push({x,z,r:r*blend(.64,1,ramp(0,h,y+h-waterY)),side})
      }
    }
  }
  const foamGeo=new T.PlaneGeometry(1,1)
  foamGeo.rotateX(-PI/2)
  const foam=new T.InstancedMesh(foamGeo,new T.MeshBasicMaterial({color:0xd9ffff,transparent:true,opacity:.73}),350)
  const stream=animateStream({scene,foam,rocks,posts,waterY,index},land)

  function pine(x,y,z,h) {
    const hue=tint(['#2c694c','#3d7450','#28574b','#42784c','#476e3f'][floor(rnd()*5)],range(.76,1.19))
    const r=h*range(.155,.218)
    trees.box(x,y+.22*h,z,r*.26,h*.62,r*.26,0,tint('#62422e'))
    const n=7
    for(let l=0;l<4;l++) {
      const a=l*1.25, start=y+(.19+l*.168)*h
      const width=r*(1-.175*l)
      const ring=[]
      for(let j=0;j<n;j++){
        const angle=a+j*tau/n,w=width*range(.84,1.14)
        ring.push([x+sin(angle)*w,start+h*range(-.045,.04),z+cos(angle)*w])
      }
      const top=[x+.06*r,min(y+h,start+.39*h),z]
      const lit=hue.clone().lerp(tint('#83a747'),l*.052)
      for(let j=0;j<n;j++) {
        const left=ring[j],right=ring[(j+1)%n]
        trees.tri(left,right,top,hue,hue,lit)
        trees.tri(right,left,[x,start+.035*h,z],hue)
      }
    }
  }

  function tree(x,y,z,h) {
    trees.box(x,y+h*.24,z,h*.09,h*.66,h*.085,.25,tint('#61432b'))
    const leaf=tint(index===2 ? '#cf822d':'#92ab3e').lerp(tint('#ecb542'),rnd()*.85)
    for(let i=0;i<5;i++){
      const a=i*2.4
      rock(x+cos(a)*h*.165,y+h*(.38+i*.066),z+sin(a)*h*.17,h*.235,leaf.clone().multiplyScalar(range(.7,1.2)),trees)
    }
  }

  const points=[]
  for(let i=0;i<8500;i++){
    const x=range(-25,25),z=range(-16,16), b=bank(x,z)
    const road=roadDistance(x,z)
    if(road<1.6 || padDist(x,z)<1.9 || vd(x,z)<.34 || b<.62) continue
    const y=height(x,z,b,road)
    if(y>2.65 || z< -12) continue
    const grove=clamp((abs(x)-11)*.19+max(-z-5.3,z-6)*.3+sin(x*1.25+z*.7)*.36)
    if(rnd()>grove*grove*.92+.012) continue
    const h=range(1.48,3.55)*(1-.46*ramp(1.2,3.7,y))*(.62+.38*grove)
    if(road<1.6+h*.54 && roadDistance(x,z-h*.63)<road) continue
    if(points.some(p=>dist(p,{x,z})<.162*(p.h+h))) continue
    if(pads.some(p=>abs(p.x-x)<1.33 && z>p.z && z-p.z<1.12*h+.9)) continue
    points.push({x,z,h})
    ao(x,z,.54*h,.77)
    if(rnd()<.13) tree(x,y-.05,z,h*.84)
    else pine(x,y-.1,z,h)
  }
  for(let i=0;i<880;i++){
    const x=range(-24,24),z=range(-14,14)
    if(roadDistance(x,z)<1.25 || padDist(x,z)<1.43 || vd(x,z)<0 || bank(x,z)<.2) continue
    const y=height(x,z)
    const s=range(.09,.26)+Math.pow(rnd(),3)*min(.97,y*.45+.19)
    if(y>2.13) continue
    rock(x,y-.34*s,z,s,tint('#969582', range(.68,1.35)))
    ao(x,z,s*1.65,.61)
  }

  for(let i=0;i<5200;i++) {
    const x=range(-21,21),z=range(-12,12)
    if(roadDistance(x,z)<1.08 || padDist(x,z)<1.18 || vd(x,z)<-.1 || bank(x,z)<.3) continue
    const y=height(x,z)
    if(y>1.8) continue
    const tint1=tint(rnd()<.5?'#788e37':'#b0be50',range(.74,1.2))
    for(let j=-1;j<2;j++) {
      const a=x+j*.052,h=range(.094,.23)
      details.tri([a-.046,y-.025,z],[a+.044,y-.025,z],[a+j*.081,y+h,z-.04],tint1)
      if(rnd()<.058) details.tri([a-.04,y+h,z],[a+.04,y+h,z],[a,y+h+.09,z-.04],tint(rnd()<.6?'#fff5ce':'#f9b031'))
    }
  }

  const road=new Layer(true)
  const approaches=[]
  const distanceToMain=roads.length>1 ? trackDistance([roads[0]]) : null
  roads.forEach((path,k)=>{
    let last, bridge=false, start
    const masonry=index===1 && k===0
    const end=path.length
    const n=Math.ceil((end+8)*3.65)
    const step=(end+8)/n
    const first=path.at(0)
    for(let i=0;i<=n;i++) {
      const s=(end+8)*i/n-8
      const {x,z,yaw}=s<0?{x:first.x+s*sin(first.yaw),z:first.z+s*cos(first.yaw),yaw:first.yaw}:path.at(s)
      const deck=bank(x,z)<.67
      const sx=cos(yaw),sz=-sin(yaw)
      const u=range(-.06,.06)
      const offsets=[-1.09+u,-.82+u,-.57,-.39,.39,.57,.82-u,1.09-u]
      const p=offsets.map(w=>{
        const px=x+sx*w, pz=z+sz*w
        // Sink the branch's shoulder below the main road, but keep its centre above the other shoulder.
        const lift=k ? clamp((distanceToMain(px,pz)-abs(w))*.012,-.006,.006) : 0
        return [px,.026+lift+min(1,s/end)*.002,pz]
      })
      if(index===1 && (deck || bridge)) {
        // Close both approaches against the last strip of dirt. Dark backing
        // keeps water from showing between planks on the curved ford.
        if(deck!==bridge) {
          const at=deck?s:s-step, sign=deck?1:-1
          const wet=path.at(at), dry=path.at(at-sign*step)
          const overhang=masonry?0:.129
          wet.x-=sign*overhang*sin(wet.yaw)
          wet.z-=sign*overhang*cos(wet.yaw)
          approaches.push({wet,dry,sign})
          const row=deck?last:p
          const edge=w=>[wet.x+w*cos(wet.yaw),.15,wet.z-w*sin(wet.yaw)]
          const lip=[-1.075,-.82,-.57,-.39,.39,.57,.82,1.075].map(edge)
          for(let j=0;j<7;j++) {
            details.quad(row[j],row[j+1],lip[j+1],lip[j],tint(masonry?'#ada495':'#915d37'))
          }
          if(deck) start=s
          else if(masonry) stoneBridge(details,road,path,start,at)
        } else if(!masonry) {
          const edge=v=>[v[0],.134,v[2]]
          details.quad(edge(last[0]),edge(last[7]),edge(p[7]),edge(p[0]),tint('#55331e'))
        }
      }
      if(deck) {
        // Keep the map's seeded colour sequence identical on both routes.
        const wood=tint('#955d32',range(.75,1.22))
        if(!masonry) {
          details.box(x,.06,z,2.15,.18,.258,yaw,wood)
          for(const m of [-1,1]) {
            const ax=x+m*sx,az=z+m*sz
            details.box(ax,-.11,az,.195,.23,.38,yaw,tint('#563721'))
            details.box(ax,.42,az,.088,.091,.33,yaw,tint('#855633'))
            if(i%4===0 || !bridge) {
              const support=index===0 && bank(ax,az)<0
              if(support) posts.push({x:ax,z:az,u:(ax-rx(az))/(width(az)-.12)})
              details.box(ax,support?-.22:.06,az,.16,support?1.68:1.12,.16,yaw,tint('#59361f'))
              details.box(ax,.55,az,.173,.07,.17,yaw,tint('#b7975a'))
            }
          }
        }
      } else {
        if(last && !bridge) {
          for(let j=0;j<7;j++){
            const color=tint(['#b2a25f','#ce9e61','#cf9d60','#e0b779','#ce995a','#d5a467','#ada05d'][j],range(.94,1.05))
            road.quad(last[j],last[j+1],p[j+1],p[j],color)
          }
        }
        // Once the centre lines meet, draw the shared stretch only once.
        if(k && distanceToMain(x,z)<.16) break
        for(let j=0;j<5;j++) {
          const m=range(-1.07,1.07)
          const px=x+m*sx, pz=z+m*sz
          const verge=abs(m)>.77 && (!distanceToMain || roadDistance(px,pz)>.77)
          const r=range(.018,.075)*(verge ? 1.65 : .69)
          rock(px,.027,pz,r,tint(rnd()<.4?'#a57f4d':'#f2cd96',range(.75,1.14)))
        }
      }
      last=p
      bridge=deck
    }
  })

  // Rustic split rail fences alongside the mountain tracks.
  for(const path of roads) for(let d=3.5;d<path.length-3;d+=range(5,9)) {
    const side=rnd()<.5 ? 1.33 : -1.33
    let prev=null
    for(let i=0;i<5;i++) {
      const p=path.at(d+i*.66,side)
      const {x,z}=p
      if(bank(x,z)<.7||padDist(x,z)<1.58||vd(x,z)<0||roadDistance(x,z)<1) break
      const y=height(x,z)
      details.box(x,y+.19,z,.095,.46,.095,p.yaw,tint('#73512d'))
      if(prev) {
        const l=dist(p,prev),a=Math.atan2(x-prev.x,z-prev.z)
        for(const h of [.14,.31]) details.box((x+prev.x)/2,(y+prev.y)/2+h,(z+prev.z)/2,.072,.061,l+.02,a,tint('#91653b'))
      }
      prev={x,y,z}
    }
  }

  const texture=new T.CanvasTexture(surface)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const settings={vertexColors:true,side:T.DoubleSide}
  const landMat=new T.MeshLambertMaterial({...settings,map:texture})
  const solid=new T.MeshLambertMaterial(settings)
  ground.mesh(scene,landMat,false)
  road.mesh(scene,landMat,false)
  trees.mesh(scene,solid)
  details.mesh(scene,solid)
  water.mesh(scene,new T.MeshPhongMaterial({...settings,shininess:30,specular:0x538891}),false)
  const village=createVillage(2+index,index===0)
  village.root.scale.x=Math.sign(vx)
  village.root.position.set(vx,0,vz)
  scene.add(village.root)
  const chimneys=village.chimneys.map(p=>p.clone().multiply(village.root.scale).add(village.root.position))
  function groundY(x,z,b=bank(x,z)) {
    for(const {wet,dry,sign} of approaches) {
      const dx=x-wet.x, dz=z-wet.z
      if(dx*dx+dz*dz>1.3) continue
      const toDeck=-sign*(dx*sin(wet.yaw)+dz*cos(wet.yaw))
      const fromRoad=sign*((x-dry.x)*sin(dry.yaw)+(z-dry.z)*cos(dry.yaw))
      return blend(.04,.15,clamp(fromRoad/(fromRoad+toDeck)))
    }
    return b<.67?.15:.04
  }
  function heroY(x,z) {
    if (padDist(x,z)<1.17) return .26
    const b=bank(x,z), d=roadDistance(x,z)
    if (d<1.08) return groundY(x,z,b)
    return max(waterY+.08,height(x,z,b,d)+.04)
  }
  return {scene, stream, chimneys, heroY, groundY, yard:village.yard}
}
