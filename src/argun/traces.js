import * as T from 'three'
import {units} from '../campaign.js'

const {max,min,hypot,floor}=Math
const width=1024, height=576, density=26
const lifetime=17

// A small top-down impression mask follows the terrain itself. No decals
// float above the slope or span the gap between a bridge and its banks.
export class Snowprints {
  constructor(){
    const pixels=this.pixels=new Uint8Array(width*height)
    this.map=new T.DataTexture(pixels,width,height,T.RedFormat)
    this.map.magFilter=this.map.minFilter=T.LinearFilter
    this.map.needsUpdate=true
    this.marks=[]
    this.walkers=new WeakMap()
  }
  clear(){
    this.game=null
    this.reviewAt=undefined
    this.walkers=new WeakMap()
    this.marks.length=0
    this.pixels.fill(0)
    this.map.needsUpdate=true
  }
  track(person,position,time,hero=false){
    const {x,z}=position
    const hoof=!hero && units[person.kind]?.horse
    const prior=this.walkers.get(person)
    if(!prior||hypot(prior.x-x,prior.z-z)>4){
      this.walkers.set(person,{x,z,side:1})
      return
    }
    const distance=hypot(x-prior.x,z-prior.z)
    const stride=hero ? .42 : hoof ? .38 : .28
    if(distance<stride)return
    const dx=(x-prior.x)/distance,dz=(z-prior.z)/distance
    for(let d=stride;d<=distance;d+=stride){
      prior.x+=dx*stride
      prior.z+=dz*stride
      const w=(hoof ? .15 : hero ? .103 : .077)*prior.side
      prior.side*=-1
      this.marks.push({
        x:prior.x+dz*w,z:prior.z-dx*w,
        dx,dz,time,hoof,size:hero?1:.76,
      })
    }
  }
  stamp({x,z,dx,dz,time,hoof,size},now) {
    const cx=x*density+width*.5,cy=z*density+height*.5
    const weight=min(1,max(0,(lifetime-(now-time))/9))*size
    const u=floor(cx),v=floor(cy)
    if(u<6||u>=width-6||v<6||v>=height-6)return
    for(let j=v-5;j<=v+5;j++)for(let i=u-5;i<=u+5;i++) {
      const along=((i-cx)*dx+(j-cy)*dz)/size
      const across=((i-cx)*dz-(j-cy)*dx)/size
      const side=across*across
      const sole=side*.334+(along-1.11)**2*.171
      const heel=side*.42+(along+2.01)**2*.62
      const tip=hypot(across,along)
      const curve=hoof?(tip-1.57)**2+.61*max(0,-along-1.):min(sole,heel)
      const index=i+j*width
      const depth=min(1,max(0,(1.54-curve)*1.16))
      this.pixels[index]=max(this.pixels[index],255*depth*weight)
    }
  }
  paint(now){
    this.pixels.fill(0)
    for(const mark of this.marks)if(mark.time<=now)this.stamp(mark,now)
    this.map.needsUpdate=true
  }
  // Seeking must never reset the live stride accumulators, or draw
  // footprints before a soldier has walked over that patch of snow.
  review(now){
    if(!this.game||now===this.reviewAt)return
    this.reviewAt=now
    this.paint(now)
  }
  update(view,now){
    if(this.game!==view.b||now<this.last) {
      this.clear()
      this.game=view.b
      this.lastPaint=-1
      this.last=undefined
    }
    if(this.reviewAt!==undefined){
      this.reviewAt=undefined
      this.paint(this.lastPaint)
    }
    const previous=this.last
    if(previous===now)return
    this.last=now
    const old=this.marks.length
    if(view.b.hero)this.track(view.b.hero,view.allies[0].root.position,now,true)
    for(const [person,model] of view.models){
      if(model.fell!==undefined||view.fx&&units[person.kind]?.horse)continue
      this.track(person,model.root.position,now)
    }
    // One hoof contact drives the sound, snow spray and the print.
    if(view.fx)for(const f of view.fx)if(f.type==='hoof'&&f.t>previous&&f.t<=now){
      this.marks.push({x:f.x,z:f.z,time:f.t,dx:Math.sin(f.yaw),dz:Math.cos(f.yaw),hoof:true,size:.86})
    }
    if(!this.marks.length || now-this.lastPaint<.08 || (now-this.lastPaint<.2 && this.marks.length===old))return
    const remove=max(0,this.marks.length-384)
    if(remove)this.marks.splice(0,remove)
    while(this.marks.length&&now-this.marks[0].time>lifetime)this.marks.shift()
    this.paint(now)
    this.lastPaint=now
  }
}

export const printMask=/*glsl*/`
  uniform sampler2D powder;
  vec3 imprint(vec3 light,vec3 p){
    vec2 uv=.5+p.xz*26./vec2(1024.,576.);
    vec2 step0=vec2(.81,.68)/vec2(1024.,576.);
    float centre=texture2D(powder,uv).r;
    float rim=texture2D(powder,uv+step0).r-texture2D(powder,uv-step0).r;
    float depth=centre*smoothstep(-.19,.028,p.y+.065);
    return light*(vec3(1.)-depth*vec3(.62,.54,.39))*(1.+.281*rim);
  }
`

// Soot belongs to the road material. It follows the sag of a rope bridge
// without hovering above the boards, covering boots or crossing the river.
const burnTime=5.8
export class Scorches {
  marks={value:Array.from({length:8},()=>new T.Vector4())}
  count={value:0}
  history=[]
  add({x,z,range,t}){
    const slot=this.history.length<24?new T.Vector4():this.history.pop()
    this.history.unshift(slot.set(x,z,1/(.61*range),t))
  }
  clear(){
    this.count.value=this.history.length=0
  }
  update(time){
    // Retain a little extra history for a rewind through a full battery.
    const marks=this.marks.value
    let n=0
    for(const mark of this.history){
      if(mark.w>time)continue
      if(time-mark.w>=burnTime||n===marks.length)break
      marks[n++].copy(mark)
    }
    this.count.value=n
  }
  shade(shader,name){
    if(name!=='track'&&name!=='timber'&&name!=='arch')return
    shader.uniforms.burns=this.marks
    shader.uniforms.burnCount=this.count
    shader.fragmentShader=`uniform int burnCount;uniform vec4 burns[${this.marks.value.length}];\n`+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(burnCount>0){
          float imprintStrength=0.;
          vec3 grain0=texture2D(flecks,place.xz*.37).rgb-.5;
          for(int i=0;i<burnCount;i++){
            float age=seconds-burns[i].w;
            vec2 d=(place.xz-burns[i].xy)*burns[i].z;
            float radius=dot(d,d)+.47*grain0.r+.283*grain0.g+.113*grain0.b;
            float edge=1.-smoothstep(.064,.75,radius);
            float strength=smoothstep(.0,.13,age)*(1.-smoothstep(1.42,${burnTime},age));
            imprintStrength=max(imprintStrength,edge*strength);
          }
          if(place.y<.24&&place.y>-.025)outgoingLight*=vec3(1.)-vec3(.69,.748,.746)*imprintStrength;
        }
        #include <opaque_fragment>`)
  }
}
