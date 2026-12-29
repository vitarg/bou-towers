import * as T from 'three'

// Blender stores the painted foliage in its natural colours. Use its middle
// tone as white so instance colours can change with the season and the site.
export function plantMaterial(map,middle,alphaTest=.32){
  const {r,g,b}=new T.Color(middle)
  return new T.MeshLambertMaterial({
    color:new T.Color(1/r,1/g,1/b),map,vertexColors:true,side:T.DoubleSide,
    alphaTest,alphaToCoverage:true,
  })
}

const {sin,cos,hypot,floor,max,min,ceil}=Math

// A small cutout atlas grown once at startup. Coordinates run from the stem
// (bottom) to the tip (top). The four squares hold individual sprays of needles,
// leaf clusters, meadow grass and tiny wildflowers, never a whole tree.
let atlas
function growAtlas() {
  const size=256,w=size*2
  const pixels=new Uint8Array(4*w*w)
  for(let i=0;i<pixels.length;i+=4) pixels[i]=pixels[i+1]=pixels[i+2]=185
  let seed=8734482,ox=0,oy=0
  const jitter=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // Tapered brush stroke with a fuller middle for petals and single leaves.
  const stroke=(x,y,u,v,r,gain,leaf=false,ink=[1,1,1])=>{
    const dx=u-x,dy=v-y,len=hypot(dx,dy)
    if(len<.1)return
    const a=dx/len,b=dy/len
    const left=max(3,floor(min(x,u)-r)),right=min(size-4,ceil(max(x,u)+r))
    const low=max(3,floor(min(y,v)-r)),high=min(size-4,ceil(max(y,v)+r))
    for(let i=low;i<=high;i++) for(let j=left;j<=right;j++){
      const along=((j-x)*a+(i-y)*b)/len
      if(along<0||along>1)continue
      const side=(i-y)*a-(j-x)*b
      const width=r*(leaf?4*along*(1-along):1-along*.89)
      if(Math.abs(side)>width)continue
      const k=((i+oy)*w+(j+ox))*4
      const light=gain*(leaf && side>0?.81:1.)*(.92+along*.18)
      pixels[k]=min(255,light*ink[0])
      pixels[k+1]=min(255,light*ink[1])
      pixels[k+2]=min(255,light*ink[2])
      pixels[k+3]=255
    }
  }
  // Opposite rows of bent twigs, each with a paired set of shorter needles.
  stroke(128,4,126,241,5,110)
  function twig(x,y,u,v,level) {
    const a=Math.atan2(v-y,u-x)
    stroke(x,y,u,v,4.6,jitter(98,145))
    for(let k=0;k<14;k++) for(const side of [-1,1]){
      const t=k/15,angle=a+side*jitter(.39,1.3)*(1.-t*.52)
      const length=jitter(11,31)*(1-t*.54)
      const px=x+(u-x)*t,py=y+(v-y)*t
      stroke(px,py,px+length*cos(angle),py+length*sin(angle),jitter(2.6,6),jitter(120,215)+level*26+t*32)
    }
  }
  for(let j=0;j<10;j++) for(const side of [-1,1]){
    const f=j/10,y=16+f*214
    const span=jitter(87,119)*(1-f*.77)
    twig(128,y,128+span*side,y+jitter(17,63)*(1-f*.46),f)
  }
  twig(126,149,127,245,1)
  ox=size
  stroke(126,5,130,219,3,111)
  for(let j=0;j<16;j++){
    const a=j*2.39996,rad=42+65*max(.1,jitter(-.18,1))
    const x=128+cos(a)*rad,y=137+sin(a)*rad
    stroke(128,33,x,y,2,114)
    for(let k=0;k<17;k++) {
      const t=k/17,s=jitter(-1.7,1.7)+a,r=jitter(13,36)
      const px=x+(128-x)*t*.55+jitter(-16,16),py=y+(103-y)*t*.58+jitter(-23,23)
      stroke(px,py,px+cos(s)*r,py+sin(s)*r,jitter(4,11),jitter(111,245)+y*.09,true)
    }
  }
  ox=0;oy=size
  for(let j=0;j<62;j++) {
    const x=jitter(29,226),y=jitter(5,20)
    const h=jitter(67,240)*(1-.32*Math.abs((x-128)/128))
    const dx=(x-128)*.32+jitter(-35,41)
    const shade=jitter(102,218)
    stroke(x,y,x+dx*.32,y+h*.54,jitter(3.2,6.1),shade*.72)
    stroke(x+dx*.3,y+h*.49,x+dx,y+h,jitter(2.2,5.7),shade+34)
  }
  ox=size
  for(let j=0;j<13;j++){
    const x=jitter(38,221),y=jitter(90,230),dx=jitter(-32,30)
    const stem=[.41,.63,.11]
    stroke(x+dx,4,x,y,2.1,173,false,stem)
    for(let k=0;k<7;k++){
      const a=k*2.4
      const u=x+dx*(1-k/8),v=y*k/9
      stroke(u,v,u+cos(a)*34,v+jitter(17,41),6.2,jitter(140,224),true,stem)
    }
    for(let k=0;k<6;k++)stroke(x,y,x+cos(k*1.047)*14,y+sin(k*1.047)*13,5.7,jitter(161,247),true)
    stroke(x-7,y,x+7,y,5,246,true,[1,.54,.07])
  }
  return pixels
}

export function sprays(){
  atlas??=growAtlas()
  const map=new T.DataTexture(atlas,512,512)
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}
