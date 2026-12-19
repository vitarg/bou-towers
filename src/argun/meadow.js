import * as T from 'three'

const {PI,sin,cos,max,floor,abs,hypot}=Math

// Plant the roots on the rendered triangles. A cell can drift by up to 40%
// of its width, so check the adjacent cell on either side of a grid line.
export function footAt(ground,n,step) {
  function probe(x,z) {
    const u=(x+32)/step,v=(z+27)/step
    const ix=floor(u),iz=floor(v)
    const p=ground.positions
    for(let k=0;k<4;k++){
      const i=ix+((k&1)?(u-ix>.5?1:-1):0)
      const j=iz+((k&2)?(v-iz>.5?1:-1):0)
      if(i<0||j<0||i>=n)continue
      const cell=18*(j*n+i)
      if(cell+18>ground.offset)continue
      for(let q=cell;q<cell+18;q+=9) {
        const a=p[q],b=p[q+2]
        const dx=p[q+3]-a,dz=p[q+5]-b
        const ex=p[q+6]-a,ez=p[q+8]-b
        const det=dx*ez-ex*dz
        if(abs(det)<1e-8)continue
        const t=((x-a)*ez-(z-b)*ex)/det,l=((z-b)*dx-(x-a)*dz)/det
        if(t<0||l<0||l+t>1)continue
        const dy=p[q+4]-p[q+1],ey=p[q+7]-p[q+1]
        return {y:p[q+1]+t*dy+l*ey,x:(dy*ez-ey*dz)/det,z:(ey*dx-dy*ex)/det}
      }
    }
    return null
  }
  return probe
}

// Sample the rendered facets, not the smoother hills used to generate them.
// On the road follow the deck, including the moving suspension bridge.
export function markerHeight(mesh,{columns,stride,roadDistance},groundY,waterY,ledge) {
  const positions=mesh.geometry.attributes.position.array
  const foot=footAt({positions,offset:positions.length},columns,stride)
  return (x,z)=>{
    if(roadDistance(x,z)<1.08)return groundY(x,z)
    return max(waterY,foot(x,z)?.y??waterY,ledge?.height(x,z)??-Infinity)
  }
}

// A tuft is two bent planes intersecting at an uneven angle. The underlying
// slope determines their light and the tips lean into the prevailing breeze.
function tuft(flower) {
  const pos=[],uv=[],norm=[],idx=[]
  for(let i=0;i<2;i++){
    const a=PI*(i?.154:-.237),dx=cos(a),dz=sin(a)
    const left=i?-.221:.211
    for(const k of [0,1]) for(const q of [-1,1]){
      const root=flower?.532:.455
      pos.push(dx*q*(k?.51:root)+left+k*.093,k*(i?.91:1)-.091,dz*q*(k?.49:root)+left*.63+k*.026)
      uv.push((flower?.75:.25)+q*.246,.506+.489*k)
      const b=k*.19
      norm.push(dx*q*b,1,dz*q*b)
    }
    const b=i*4
    idx.push(b,b+2,b+1,b+1,b+2,b+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  return geo
}

export function meadow(parent,map,{index,foot,roadDistance,padDist,vd,bank,surfaceY}){
  let seed=33901+index
  const rnd=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const patches=[],flowers=[]
  const allowed=(x,z,margin)=>{
    const pad=padDist(x,z)
    if(roadDistance(x,z)<.97+margin||(pad<1.17+margin&&(margin>0||pad>.86))||vd(x,z)<margin||bank(x,z)<.19)return
    const soil=foot(x,z)
    if(!soil||soil.y>2.48||soil.y<-.12||hypot(soil.x,soil.z)>1.3||surfaceY(x,z)>soil.y+.035)return
    return soil
  }
  // Alternate broad drifts of warm dry blades with thinner areas of
  // cool grass. The short verge also grows in the middle of build sites.
  const cool=new T.Color('#586330'),gold=new T.Color('#c0b558')
  const chartreuse=new T.Color('#899a44')
  for(let i=0;i<20800;i++) {
    const x=rnd(-20,20),z=rnd(-12,13)
    const soil=allowed(x,z,0)
    if(!soil)continue
    const density=.46+.23*sin(x*1.6+z*.48)+.18*cos(z*2.35-x*.72)+.16*sin(x*4.6+z*2.61)
    const edge=roadDistance(x,z)<1.53
    if(!edge&&density<rnd(-.32,.93))continue
    const size=rnd(.149,.283)*(.88+.34*density)*(padDist(x,z)<.9?.51:edge?.74:1.)
    const green=cool.clone().lerp(chartreuse,rnd(.1,.77)).lerp(gold,rnd(.06,.68)+.17*sin(x-z))
    patches.push({x,z,soil,w:size*rnd(.85,1.52),h:size*rnd(.74,1.13),green})
  }
  const palette=['#ffe9b0','#cac1fc','#ffbe3c','#fcae21','#fff6da','#da4826','#aa87ed']
  for(let i=0;i<228;i++) {
    const x=rnd(-18,18),z=rnd(-10,11)
    const green=new T.Color(palette[floor(rnd(0,palette.length))]).multiplyScalar(1.15)
    const count=floor(rnd(2,7))
    for(let j=0;j<count;j++){
      const px=x+rnd(-.62,.62),pz=z+rnd(-.32,.32)
      const soil=allowed(px,pz,.19)
      if(!soil||soil.y>1.8)continue
      const h=rnd(.111,.244)
      flowers.push({x:px,z:pz,soil,w:h*rnd(1.1,1.73),h,green})
    }
  }
  const up=new T.Vector3(0,1,0),slope=new T.Vector3()
  const matrix=new T.Matrix4(),orient=new T.Quaternion(),twist=new T.Quaternion()
  for(const [name,batch] of [['grass',patches],['flowers',flowers]]) {
    const mat=new T.MeshLambertMaterial({
      map,side:T.DoubleSide,alphaTest:name==='grass'?.34:.237,alphaToCoverage:true,
    })
    const mesh=new T.InstancedMesh(tuft(name==='flowers'),mat,batch.length)
    mesh.name=name
    mesh.receiveShadow=true
    for(let i=0;i<batch.length;i++){
      const {x,z,soil,h,w,green}=batch[i]
      slope.set(-soil.x*.63,1.,-soil.z*.63).normalize()
      orient.setFromUnitVectors(up,slope)
      orient.multiply(twist.setFromAxisAngle(up,rnd(0,PI*2)))
      matrix.makeRotationFromQuaternion(orient)
      matrix.scale(slope.set(w,h,w)).setPosition(x,soil.y-.018,z)
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,green)
    }
    parent.add(mesh)
  }
}

// A low shrub catches some of the warm backlight that reaches the treeline.
// A fan of staggered shoots gives the red, green and ochre patches a volume.
function shrub() {
  const pos=[],uv=[],norm=[],rgb=[],idx=[]
  let seed=2178
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<14;i++){
    const a=2.4*i,r=.14+.72*rnd(),dx=cos(a),dz=sin(a)
    const w=.41+rnd()*.19,h=1.04-.67*r+.18*rnd()
    const base=pos.length/3,brightness=.86+rnd()*.36
    for(const t of [0,1]) for(const q of [-1,1]){
      const offset=q*w*(t?.96:.61),l=r*(.16+.86*t)
      pos.push(dx*l-dz*offset,h*t-.16,dz*l+dx*offset)
      uv.push(.75+.244*q,.006+.486*t)
      norm.push(dx-dz*q*.67,.51+t*.48,dz+dx*q*.67)
      const c=brightness*(t?1.39:.45)
      rgb.push(c,c,.89*c)
    }
    idx.push(base,base+2,base+1,base+1,base+2,base+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(idx)
  return geo
}

export function thickets(parent,map,land,ao,woodland) {
  const {index,foot,roadDistance,padDist,vd,bank,surfaceY}=land
  let seed=337299+index
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const bushes=[]
  function clump(x,z,size,colour,n){
    const value=new T.Color(colour)
    for(let i=0;i<n;i++){
      const a=i*2.39,r=i?(.51+rnd())*size:0
      const u=x+cos(a)*r,v=z+sin(a)*r*.69
      const h=size*(i?.46+.56*rnd():1)
      if(roadDistance(u,v)<1.07+h*.74||padDist(u,v)<1.3+h||vd(u,v)<.17||bank(u,v)<.25)continue
      const tile=foot(u,v)
      if(!tile||tile.y>3.18)continue
      const rock=surfaceY(u,v)
      if(rock>tile.y+.32)continue
      const y=max(tile.y,rock)
      const hue=value.clone().multiplyScalar(.69+rnd()*.57)
      bushes.push({x:u,y,z:v,h,hue})
      ao(u,v,h*1.29,.49)
    }
  }
  for(const [x,z,r] of [[-16.5,-8.05,.72],[-14.64,6.79,.67],[-15.76,5.86,.45],[8.62,9.34,.57],
    [7.53,10.11,.41],[7.08,-7.76,.46],[4.62,-9.6,.36],[15.85,3.54,.49]])
    clump(x,z,r,0x973423,6)
  const palette=[0x69762f,0x765620,0x708338,0x50602b,0x718638,0x82923c,0x627147,0xca7c16]
  for(const p of woodland){
    if(rnd()<.42||p.dye)continue
    clump(p.x+rnd()-.5,p.z+rnd()*.67,.33+.5*rnd(),palette[floor(rnd()*palette.length)],2)
  }
  for(let i=0;i<121;i++){
    const x=rnd()*35-17.5,z=rnd()*19.94-10.6
    const h=.14+rnd()*.36
    const id=floor(rnd()*palette.length)
    const edge=abs(x)>12||z>7.38||z< -6.2
    clump(x,z,h*(edge?1.52:1),edge&&rnd()<.105?0xa73c1a:palette[id],edge?3:2)
  }
  if(index===2){
    for(const [x,z,h] of [[15.13,4.76,.66],[9.24,2.52,.68],[8.46,8.35,.47],
                            [-11.2,6.34,.73],[-5.58,9.26,.62],[1.81,-7.76,.69],[-13.53,.1,.76]]){
      clump(x,z,h,0xc33312,5)
      clump(x+.33,z+.3,h*.78,0xe05b12,3)
    }
  }
  const mesh=new T.InstancedMesh(shrub(),new T.MeshLambertMaterial({
    map,vertexColors:true,side:T.DoubleSide,alphaTest:.32,alphaToCoverage:true,
  }),bushes.length)
  mesh.name='boughs'
  mesh.receiveShadow=true
  for(let i=0;i<bushes.length;i++){
    const {x,y,z,h,hue}=bushes[i]
    const transform=new T.Matrix4().makeRotationY(rnd()*6.28)
    transform.scale(new T.Vector3(h,h*(.78+rnd()*.42),h)).setPosition(x,y,z)
    mesh.setMatrixAt(i,transform)
    mesh.setColorAt(i,hue)
  }
  parent.add(mesh)
}
