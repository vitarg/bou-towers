import {Color} from 'three'

// Exposed slate is grouped along a handful of leaning seams. Larger forms
// anchor the backdrop and the smaller scales follow the line of erosion
// towards the river. Each rock's base reaches below the local ground.
export function outcrops(layer,land,index,profile) {
  const {height,bank,roadDistance,padDist,vd,ao,rx}=land
  const {min,max,sin,cos,abs,PI}=Math
  let seed=9037287+index*81881
  const rand=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const baseColor=new Color(0x5b676e)
  const iron=new Color(0x827870), dry=new Color(0xa6a086), shale=new Color(0x485960)
  const lichen=new Color(0x677442)
  function slab(x,y,z,w,h,d,az,lean,tone,buried,scale,shelf=false) {
    // The base and shoulder share the same fractures. The next strata
    // change direction slightly, giving each face an asymmetric outline.
    const C=cos(az),S=sin(az)
    const ring=[[-1,-.38],[-.65,-1],[.41,-1],[1,-.12],[.85,.75],[.23,1],[-.83,.77]]
    const high=rand(.53,.83),rake=rand(-.19,.25)*(shelf?.25:1),cut=rand(-.30,.3)
    const cap=shelf?rand(.5,.53):rand(.13,.5),off=rand(-.34,.34)*(shelf?.2:1)
    const bands=ring.map(([a,b])=>{
      const dx=a*rand(.79,1.2),dz=b*rand(.84,1.25)
      const point=(k,r)=>{
        // The buried foot can be many strata below the visible cap on a
        // steep bank. Continue straight down there, never across the water.
        const tilt=max(k,0),local=(dx*r+tilt*tilt*off)*w,l=dz*d*r
        return [x+local*C-l*S+lean*tilt*h,y+k*h,z+local*S+l*C+rake*tilt*h]
      }
      const top=shelf?rand(.976,1):min(1.0,1.03+cut*dx+rand(-.17,.04))
      const face=high*.85+rand(-.165,.18)
      return [point(-buried,1.03),point(rand(.055,.21),1.0),point(face,shelf?rand(.65,1.04):rand(.6,.91)),point(max(face+.04,top),cap)]
    })
    const corner=[x+w*off*C+lean*h,y+h*(shelf?1:1.04),z+w*off*S+rake*h]
    const cool=tone.clone().lerp(shale,.48).multiplyScalar(.49)
    const sun=tone.clone().lerp(dry,rand(.1,.32))
    // Break the brightest rim into chips on the large exposed blocks. The
    // cuts lie on the cap itself, including on the walkable chalk ledge.
    const bevel=bands.map(([,,,p])=>{
      const t=.14+.095*sin(p[0]*2.7+p[2]*1.3)
      return p.map((v,k)=>v+(corner[k]-v)*t)
    })
    for(let i=0;i<bands.length;i++){
      const next=(i+1)%bands.length
      const a=bands[i],b=bands[next]
      const f=rand(.8,1.19)
      const color=tone.clone().multiplyScalar(f*f)
      const edge=sun.clone().multiplyScalar(f)
      if(rand(0,1)<.27)color.lerp(iron,.34)
      if(scale<.7&&rand(0,1)<.2) edge.lerp(lichen,.48)
      const split=color.clone().lerp(shale,.24).multiplyScalar(.66)
      for(let j=scale>.47?0:1;j<3;j++){
        const bottom=j===1 && scale<=.47?0:j
        const base=j<2?cool:color,top=j===0?cool:j===1?color:edge
        const seam=j===1?split:top
        layer.tri(a[bottom],a[j+1],b[bottom],base,seam,base)
        layer.tri(a[j+1],b[j+1],b[bottom],seam,top,base)
      }
      if(scale>.76&&f>.91){
        const lip=edge.clone().lerp(dry,.37).multiplyScalar(1.59)
        layer.tri(a[3],bevel[i],b[3],lip,edge,lip)
        layer.tri(bevel[i],bevel[next],b[3],edge,sun,lip)
        layer.tri(bevel[i],corner,bevel[next],edge,sun,sun)
      }else{
        layer.tri(a[3],corner,b[3],edge,sun,edge)
      }
    }
  }

  function space(x,z){
    return min(roadDistance(x,z)-1.19,padDist(x,z)-1.21,vd(x,z)-.1,bank(x,z)+.47)
  }
  function place(x,z,w,h,depth,angle,lean,back=false){
    if(profile)h=profile.height(x,z,h)
    const limit=space(x,z)
    const extent=max(w,depth)+h*abs(lean)*.5
    if(limit<extent*.42||limit<.08)return
    const scale=min(1,limit/extent)
    w*=scale;h*=scale;depth*=scale
    const y=height(x,z)
    const tone=baseColor.clone().lerp(iron,rand(.03,.54)).multiplyScalar(rand(.71,1.1))
    if(z>8)tone.lerp(shale,.31)
    const low=min(y,height(x-w,z),height(x+w,z),height(x,z+depth),height(x,z-depth))
    const buried=max(.38,(y-low+.15)/max(.15,h))
    slab(x,y-h*(back?.15:.19),z,w,h,depth,angle,lean,tone,buried,w)
    if(y<1.6)ao(x,z,w*1.62,.45)
  }
  // The river carves the gap between the two spurs. Stepped sets of
  // exposed blocks keep the shape from reading as a single upright wall.
  const ledge=profile?.ledge(layer,slab,land)
  const spurs=profile?.shoulders??(index===1?[
    [-20.86,-14.5,4.35,6.41],[-16.65,-13.1,2.38,4.5],
    [-8.85,-15.1,3.54,3.51],[6.72,-15.2,4.4,6.9],
    [11.77,-15.38,3.22,3.26],[19.4,-12.56,4.9,5.32],
  ]:[
    [-19.9,-13.6,4.7,4.1],[-14.8,-13.1,2.21,3.32],
    [-3.9,-15.1,3.02,2.51],[1.2,-13.8,4.1,3.79],[6.6,-14.9,3.4,2.6],
    [11.8,-14.2,3.1,2.26],[18.7,-13.5,2.63,3.11],
  ])
  for(const [x,z,r,h] of spurs) {
    const dir=rx(z)>x?-1:1
    for(let j=0;j<12;j++){
      const a=j/12*PI*2
      const k=j===0?0:rand(.46,1.18)
      const px=x+r*cos(a)*k,pz=z+r*sin(a)*k*.72
      const size=rand(.31,.63)*r*(1.12-.43*k)
      const clearing=x>-6&&x<8 ? .67 : 1
      const rise=h*rand(.79,1.31)*(1.12-.58*k)*clearing
      place(px,pz,size,rise,size*rand(.5,1.16),rand(-.8,.46),dir*rand(.12,.42),true)
    }
  }
  for(const side of [-1,1]){
    for(let z=-10;z<13;z+=rand(.85,1.6)){
      const x=side*rand(16.42,19.05)
      const s=rand(.65,1.74)*(side<0&&z<-1&&z>-8 ? .46 : 1)
      place(x,z,s,s*rand(1.04,1.62),s*rand(.6,1.25),rand(-.6,.6),side*.27)
    }
    for(let z=-13;z<14;z+=rand(1.5,2.83)){
      const x=rx(z)+side*rand(1.94,2.76)
      const s=rand(.31,.91)
      place(x,z,s,s*rand(.72,1.38),s*rand(.81,1.26),rand(-.8,.8),side*.17)
    }
  }
  // Narrow flakes follow the rake of the large escarpments. Repeated
  // changes of scale soften their skyline without smoothing the rock.
  const resume=seed
  seed=8540672+index*715
  for(const [x,z,r,h] of spurs) {
    const dir=rx(z)>x?-1:1
    for(let k=0;k<17;k++) {
      const px=x+r*rand(-1.19,1.19),pz=z+r*rand(.21,.89)
      const size=rand(.059,.234)*r, rise=rand(.085,.51)*h
      place(px,pz,size,rise,size*rand(.69,1.16),rand(-.43,.41),dir*rand(.24,.57),true)
    }
  }
  seed=resume
  // Near rocks frame the playfield but never cover a road or a foundation.
  for(let x=-15.9;x<17.5;x+=rand(.66,1.55)){
    const z=13.89+rand(-.44,1.14)+cos(x*.6)*.72
    const scale=rand(.82,1.42)
    place(x,z,scale,scale*rand(.76,1.19),scale*.94,rand(-.5,.9),.23)
  }

  // A small spatial index allows a plant to find its foothold. Probe only
  // the faces in this square, including sloping caps of nearby ledges.
  const bins=new Map(), verts=layer.positions
  for(let i=0;i<layer.offset;i+=9){
    const x0=verts[i],x1=verts[i+3],x2=verts[i+6]
    const z0=verts[i+2],z1=verts[i+5],z2=verts[i+8]
    for(let x=Math.floor(min(x0,x1,x2));x<=Math.floor(max(x0,x1,x2));x++)
      for(let z=Math.floor(min(z0,z1,z2));z<=Math.floor(max(z0,z1,z2));z++){
        const key=x*128+z
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(i)
      }
  }
  function surfaceY(x,z){
    const bin=bins.get(Math.floor(x)*128+Math.floor(z))
    let foot=-100
    if(!bin) return foot
    for(const i of bin) {
      const px=verts[i],pz=verts[i+2]
      const u=verts[i+3]-px,v=verts[i+5]-pz
      const w=verts[i+6]-px,k=verts[i+8]-pz
      const det=u*k-v*w
      if(abs(det)<1e-6)continue
      const a=((x-px)*k-(z-pz)*w)/det,b=((z-pz)*u-(x-px)*v)/det
      if(a>=0&&b>=0&&a+b<=1)foot=max(foot,verts[i+1]*(1-a-b)+verts[i+4]*a+verts[i+7]*b)
    }
    return foot
  }
  return {surfaceY,ledge}
}
