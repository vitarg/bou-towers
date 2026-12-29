import * as T from 'three'
import { sprays } from './botany.js'

const {PI,sin,cos,floor,hypot}=Math
const TAU=2*PI
const radial=(p,a,r,h)=>[p[0]+cos(a)*r,p[1]+h,p[2]+sin(a)*r]
const bark=new T.Color('#68462e'),birch=new T.Color('#bda17b')

// Build a few complete trees in local space, with folded sprays arranged
// around a trunk and normals following the shape of the crown. Each tree
// gets a different scale, rotation and dye through hardware instancing.
function specimen(variant) {
  const gold=variant>=5
  let seed=variant*853991+16494
  const pos=[],norm=[],uv=[],rgb=[],idx=[],extra=[],wood=[]
  const rnd=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function branch(root,a,length,rise,width,fall,index,level,detail=false) {
    const sx=cos(a),sz=sin(a)
    const start=pos.length/3, lean=rnd(-.19,.19)
    // The ridge catches light. Both flanks droop off it, letting a sliver of
    // sunlight through to the next tier as the view rotates around the tree.
    for(const k of [0,1]) for(const q of [-1,0,1]) {
      // The outside twigs bow below the spine. Pull the corners of the
      // cutout inwards to turn a flat rectangular spray into a curved fan.
      const flank=q!==0
      const reach=flank?.15+.72*k:k
      const along=length*reach
      const across=width*(q*(.91+.2*k)+lean*k)
      const tilt=flank?fall*(.67+.52*k+.61*lean*q):0
      const dx=sx*along-sz*across,dz=sz*along+sx*across
      const y=root[1]+rise*reach-tilt
      pos.push(root[0]+dx,y,root[2]+dz)
      const x=sx-sz*(q*.61),z=sz+sx*(q*.61)
      const lift=.56+level*.38+(q===0?.37:0)+(k-.53)*.41
      const l=hypot(x,lift,z)
      norm.push(x/l,lift/l,z/l)
      uv.push((gold?.5:0)+.25+.245*q,.004+.491*k)
      const tone=index*(.69+.51*k+(flank?-.3*lean*q:.26))
      if(gold)rgb.push(tone,tone*(.55+level*.48+.32*k),tone*(.68+.21*k))
      else rgb.push(tone*(.62+level*.52+.21*k),tone,tone*(1.24-.32*level-.24*k))
    }
    const triangles=detail?extra:idx
    for(let i=start;i<start+2;i++)triangles.push(i,i+1,i+3,i+3,i+1,i+4)
  }
  if(!gold) {
    const radius=rnd(.201,.254),whorls=floor(rnd(8,11))
    const lean=rnd(-.05,.05)
    // Narrow upright firs, open skirts, and trees with a longer lee side.
    const taper=[.8,1.27,1,.92,1.15][variant]
    const sweep=variant===3||variant===4?.23:.07
    wood.push([[0,-.085,0],[lean,.977,.01],.021,.0032])
    for(let j=0;j<whorls;j++){
      const level=j/(whorls-1)
      const limbs=floor(rnd(7,9)-level*2.7)
      const lift=.292+level*.677
      const r=radius*(1-level**taper*.81)*rnd(.79,1.04)
      for(let i=0;i<limbs;i++){
        const a=i/limbs*TAU+j*2.39996+rnd(-.32,.32)
        const root=[lean*lift,lift+rnd(-.031,.016),.01*lift]
        const length=r*rnd(.79,1.21)*(1+sweep*cos(a))
        const drop=rnd(-.141,-.041)*(1-level)+level*rnd(-.049,.011)+.041*(taper-1)
        const gust=rnd(.68,1.24)*(.82+.6*level)
        branch(root,a,length,drop,r*rnd(.51,.76),r*rnd(.24,.57),gust,level,(i+j)%2===1)
      }
    }
    for(let j=0;j<4;j++)branch([lean,.885,.01],j*1.57,.026,rnd(.101,.15),.049,.014,1.44,.95)
  } else {
    const trunk=[rnd(-.061,.061),.278,rnd(-.047,.047)]
    wood.push([[0,-.075,0],trunk,.023,.014])
    const crown=[-.025,.738,.025]
    wood.push([trunk,crown,.014,.006])
    for(let j=0;j<16;j++){
      const level=j/15
      const a=j*2.39996+rnd(-.28,.28)
      const spread=rnd(.122,.246)*(1-.84*level**3)*(1+(variant-6)*.17*cos(a))
      const joint=radial(trunk,a,spread*.62,.099+.33*level)
      const end=radial([0,.52,0],a,spread,.352*level+rnd(-.052,.052))
      const base=level<.59?trunk:[trunk[0]*.5-.0125,.526,trunk[2]*.5+.0125]
      wood.push([base,joint,.009,.006],[joint,end,.006,.003])
      const r=rnd(.081,.129)*(1.-level*.14)
      for(let f=0;f<5;f++){
        const dir=a+TAU*f/5+rnd(-.25,.25)
        const bright=rnd(.74,1.11)*(.74+.29*level)
        const start=radial(end,dir,-r*.32,-r*.68)
        branch(start,dir,r*rnd(.91,1.83),r*rnd(.76,2.13),r*.85,r*rnd(.16,.86),bright,level,f%2===1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  // Keep the leader and every tier in the shorter draw range. The full
  // canopy uses the same vertices, with interleaved branches drawn last.
  geo.userData.lightCount=idx.length
  geo.setIndex(idx.concat(extra))
  return {geo,wood,gold,trees:[]}
}

// Taper the trunk, main forks and exposed twigs. Small branchlets are part
// of their spray. Trunk coordinates agree with the instanced crown models.
function bough(layer,matrix,gold,start,end,r,s) {
  const transform=p=>{
    const point=new T.Vector3(...p).applyMatrix4(matrix).toArray()
    if(layer.strata){
      const m=matrix.elements
      point.push(m[12],m[14],p[1]**2*m[5])
    }
    return point
  }
  const a=[],b=[],n=r>.012?5:3
  const trunk=start[1]<0
  const wood=gold&&r>.012?birch:bark
  const shade=wood.clone().multiplyScalar(.52),tip=wood.clone().multiplyScalar(1.24)
  // Spread the base into uneven buttresses on the exposed foreground trees.
  const foot=trunk&&matrix.elements[5]>2.4?[]:null
  const joint=foot&&start.map((x,j)=>x+(end[j]-x)*(.1-start[1])/(end[1]-start[1]))
  for(let i=0;i<n;i++){
    const angle=i*TAU/n
    if(foot){
      foot.push(transform(radial(start,angle,r*(i%2?1.46:2.33),0)))
      a.push(transform(radial(joint,angle,r*(i%2?.83:1),0)))
    }else a.push(transform(radial(start,angle,r,0)))
    b.push(transform(radial(end,angle,s,0)))
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    const base=i%2?wood:shade
    const high=i%2?tip:wood
    if(foot){
      layer.tri(foot[i],a[i],foot[j],bark,base,bark)
      layer.tri(foot[j],a[i],a[j],bark,base,wood)
    }
    layer.tri(a[i],b[i],a[j],base,high,wood)
    layer.tri(a[j],b[i],b[j],wood,high,tip)
  }
}

export function grove(parent,wood,points,index,map=sprays()){
  const forest=new T.Group()
  forest.name='forest'
  const material=new T.MeshLambertMaterial({
    map,vertexColors:true,side:T.DoubleSide,alphaTest:.32,alphaToCoverage:true,
  })
  const shapes=Array.from({length:8},(_,i)=>specimen(i))
  let seed=54765+index
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const p of points) {
    const variant=p.gold?5+floor(rand()*3):floor(rand()*5)
    shapes[variant].trees.push(p)
  }
  for(const {geo,gold,trees,wood:limbs} of shapes){
    if(!trees.length)continue
    const inst=new T.InstancedMesh(geo,material,trees.length)
    inst.name='boughs'
    const pale=new T.Color(gold?'#ffbd21':'#688149')
    const dark=new T.Color(gold?'#df6d0f':'#163e32')
    for(let i=0;i<trees.length;i++) {
      const {x,y,z,h}=trees[i]
      const mat=new T.Matrix4().makeRotationY(rand()*TAU)
      const size=h*(.84+rand()*.28)
      mat.scale(new T.Vector3(size,h,size)).setPosition(x,y,z)
      inst.setMatrixAt(i,mat)
      const tint=dark.clone().lerp(pale,gold?.34+.66*rand():.04+rand()**2*.46)
      if(trees[i].dye)tint.setHex(trees[i].dye)
      inst.setColorAt(i,tint.multiplyScalar(.79+.49*rand()))
      for(const limb of limbs)bough(wood,mat,gold,...limb)
    }
    inst.castShadow=inst.receiveShadow=true
    forest.add(inst)
  }
  parent.add(forest)
  return forest
}
