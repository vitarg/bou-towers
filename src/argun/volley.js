import * as T from 'three'
import {paint} from './surfaces.js'

const {min,max,sin,cos,PI}=Math
const TAU=2*PI
const mix=T.MathUtils.lerp
const axis=new T.Vector3(0,0,1)
const matrix=new T.Matrix4(),rotation=new T.Quaternion(),direction=new T.Vector3()
const a=new T.Vector3(),b=new T.Vector3()

// The tower and its target provide the same endpoints used by the battle.
// A quadratic arc gives the shaft a tangent even at the very top of its flight.
export function flight(out,start,target,height,t,rise){
  return out.set(mix(start.x,target.x,t),mix(start.y,height,t)+4*rise*t*(1-t),mix(start.z,target.z,t))
}

function arrow(){
  const pos=[],rgb=[]
  function face(p,q,r,colour){
    pos.push(...p,...q,...r)
    const c=new T.Color(colour)
    for(let i=0;i<3;i++)rgb.push(c.r,c.g,c.b)
  }
  for(let i=0;i<6;i++) {
    const at=(k,r,d)=>[cos(k*TAU/6)*r,sin(k*TAU/6)*r,d]
    const p=at(i,.022,-.84),q=at(i+1,.022,-.84)
    const r=at(i,.022,-.12),s=at(i+1,.022,-.12)
    face(p,q,r,0x966233)
    face(q,s,r,0xba8144)
    face(at(i,.061,-.16),at(i+1,.061,-.16),[0,0,0],0xaca89c)
    if(i%2===0){
      face(at(i,.018,-.63),at(i,.085,-.79),at(i,.024,-.84),0xffe6b5)
      face(at(i,.018,-.72),at(i,.085,-.79),at(i,.068,-.86),0xd79336)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  return geo
}

function projectiles(geometry,material){
  const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(material),32)
  mesh.frustumCulled=false
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

// A single transparent batch holds both smoke puffs and streaks. Origin and
// tip are in world space, so masonry, branches and units can obscure them.
const vertexShader=/*glsl*/`
  attribute vec4 origin,tip,params;
  varying vec2 coord;
  varying vec4 style;
  varying float kind;
  void main(){
    style=params;
    kind=tip.w;
    coord=2.*position.xy;
    vec4 base=modelViewMatrix*vec4(origin.xyz,1.);
    if(kind>1.5){
      vec4 end=modelViewMatrix*vec4(tip.xyz,1.);
      vec2 axis=end.xy-base.xy;
      vec2 crosswise=vec2(-axis.y,axis.x)/max(.0001,length(axis));
      base=mix(base,end,uv.y);
      base.xy+=crosswise*coord.x*origin.w*(.22+.78*uv.y);
    }else{
      base.xy+=coord*origin.w;
    }
    gl_Position=projectionMatrix*base;
  }
`
const fragmentShader=/*glsl*/`
  uniform sampler2D flecks;
  uniform float dusk;
  varying vec4 style;
  varying vec2 coord;
  varying float kind;
  void main(){
    float age=style.x, opacity=style.y, fire=style.z, seed=style.w;
    float alpha=.0;
    vec3 light;
    if(kind>1.5){
      float strand=1.-abs(coord.x);
      float head=smoothstep(-1.,.32,coord.y);
      light=mix(vec3(1.,.299,.014),vec3(1.,.91,.54),fire)*head*opacity*strand;
    }else{
      float d=length(coord);
      if(d>1.)discard;
      vec2 p=coord*vec2(.135,.115)+vec2(seed,-age*.134);
      vec3 drift=texture2D(flecks,p).rgb-.5;
      float detail=texture2D(flecks,p*2.7+.13*drift.rg).g-.5;
      float s=1.-d+drift.g*.39+drift.r*.43+detail*.27;
      if(kind<.5){
        float body=smoothstep(.00,.67,s);
        float shine=clamp(.541+.28*coord.y-.21*coord.x+.76*drift.r+.26*detail,0.,1.);
        vec3 soot=mix(vec3(.108,.076,.059),vec3(.633,.541,.415),shine);
        vec3 chalk=mix(vec3(.367,.306,.242),vec3(.952,.877,.688),shine);
        vec3 pigment=mix(soot,chalk,fire);
        pigment*=mix(vec3(1.),vec3(.45,.525,.76),dusk);
        alpha=opacity*body*(1.-smoothstep(.76,1.,d));
        light=pigment*alpha;
      }else{
        float radiance=pow(max(0.,1.-d),3.);
        float core=smoothstep(.41,.829,s-.085*age);
        float flame=smoothstep(.26,.819,s);
        vec3 ember=vec3(1.,.234,.011)*1.32;
        light=(ember*(flame+.68*radiance)+vec3(1.,.879,.46)*core*1.98)*opacity;
      }
    }
    gl_FragColor=vec4(max(vec3(.0),light),alpha);
    #include <colorspace_fragment>
  }
`

function particles(){
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.instanceCount=0
  for(const name of ['origin','tip','params']){
    const attr=new T.InstancedBufferAttribute(new Float32Array(512*4),4)
    geo.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
  }
  const material=new T.ShaderMaterial({
    uniforms:{flecks:paint.field,dusk:paint.sunHeight},vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  })
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  mesh.renderOrder=2
  return mesh
}

export class Volley extends T.Group {
  constructor(){
    super()
    this.darts=projectiles(arrow(),{vertexColors:true,side:T.DoubleSide,emissive:0x49321d})
    this.iron=projectiles(new T.IcosahedronGeometry(.131,1),{color:0x4a4541})
    this.haze=particles()
    this.add(this.darts,this.iron,this.haze)
  }
  put(kind,x,y,z,r,life,power,warm,salt,u=0,v=0,w=0){
    const g=this.haze.geometry,i=g.instanceCount
    const {origin,tip,params}=g.attributes
    if(i>=origin.count||power<=0)return
    origin.setXYZW(i,x,y,z,r)
    tip.setXYZW(i,u,v,w,kind)
    params.setXYZW(i,life,power,warm,salt)
    g.instanceCount++
  }
  shoot(view,shot,time){
    if(shot.tower.kind==='rifle')return
    const {from,target}=shot
    const t=min(1,max(0,(time-shot.time)/shot.flight))
    const land=view.position(target),height=view.targetY(target)
    const cannon=!!shot.splash,rise=cannon?1:.45
    const batch=cannon?this.iron:this.darts
    flight(a,from,land,height,t,rise)
    flight(b,from,land,height,max(0,t-(cannon?.19:.36)),rise)
    direction.set(land.x-from.x,height-from.y+4*rise*(1-2*t),land.z-from.z).normalize()
    matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(axis,direction))
    matrix.setPosition(a)
    if(batch.count<batch.instanceMatrix.count)batch.setMatrixAt(batch.count++,matrix)
    this.put(2,b.x,b.y,b.z,cannon?.105:.068,t,cannon?.77:1.04,.81,0,a.x,a.y,a.z)
  }

  spark(f,age,blast){
    const scale=blast?min(1.34,f.range/1.49):.37
    const life=age/(blast?.24:.134)
    const pulse=max(.0,1-life)
    const r=scale*(.29+1.01*Math.sqrt(max(0,life)))
    this.put(1,f.x,f.y,f.z,r,life,pulse*1.52,1,f.t)
    const n=blast?23:6
    for(let i=0;i<n;i++){
      const angle=i*2.39996+f.t
      const roll=.5+.5*cos(i*1.14+f.t*.75)
      const duration=blast?.177+.161*roll:.096+.086*roll
      if(age>=duration)continue
      const speed=(.55+.33*sin(i*8.6+f.t)+.3)*scale
      const dy=speed*(i%3===0?1.47:.49+.41*sin(i*34))
      const x=cos(angle)*speed,z=sin(angle)*speed
      const t=age/duration, power=1.-t
      const distance=u=>.23+1.02*(1.-(1.-u)**2)
      const length=distance(t),k=distance(max(0,t-.11-.14*roll))
      const g=age*age*10
      const size=scale*(.016+.015*roll)
      this.put(2,f.x+x*k,f.y+dy*k-g*.81,f.z+z*k,size,life,power*2.8,.26+.36*roll,i,
        f.x+x*length,f.y+dy*length-g,f.z+z*length)
    }
  }

  plume(f,age){
    const dust=f.type==='dust',blast=f.type==='blast'
    const life=age/(dust?.743:blast?1.04:.795)
    if(life>=1)return
    const cannon=f.kind==='cannon'
    const scale=blast?f.range*.58:dust?1.07:cannon?.548:.312
    const power=(1.-life)*(1.-life)*min(1,life*9)
    const n=dust?13:blast?12:7
    const fall=f.action==='upgrade'?min(f.y-.32,3.8*age*age):0
    for(let i=0;i<n;i++){
      const angle=i*2.39996+f.t
      const roll=.5+.5*sin(f.t*21.49+i*1.83)
      const spread=scale*(dust?.73+life*.86:(.18+Math.sqrt(life)*.98)*(.6+roll*.62))
      const radius=scale*(.26+life*.73+roll*.33)
      const lift=(dust?.34:.53+roll*.89)*scale*life
      const x=f.x+cos(angle)*spread+.289*age, z=f.z+sin(angle)*spread
      const y=f.y+lift+scale*(roll-.5)*.51-fall
      this.put(0,x,y,z,radius,life,power*(dust?.59:blast?.369:.63),blast?.013:dust?.39:.89,f.t+i*.16)
    }
  }

  update(view,time){
    const g=this.haze.geometry
    this.darts.count=this.iron.count=g.instanceCount=0
    for(const shot of view.b.shots)this.shoot(view,shot,time)
    let count=0
    for(const f of view.fx){
      const age=max(0,(time-f.t)*(f.action==='sell'?2:1))
      const blast=f.type==='blast'
      const life=blast?1.04:f.type==='impact'||f.type==='assist'?.22:1
      if(age>=life)continue
      view.fx[count++]=f
      if(f.type==='text'||f.type==='assist')continue
      if(blast||f.type==='impact'){
        if(age<.39)this.spark(f,age,blast)
        if(!blast)continue
      }
      if(f.type==='fire'){
        if(f.kind==='archer')continue
        const power=1.-age/.16
        const r=f.kind==='cannon'?.77:.43
        if(power>0){
          this.put(1,f.x,f.y,f.z,r*(1.12-.33*power),age,power*1.23,1,f.t)
          if(f.kind==='rifle'){
            const {x,z}=view.position(f.to)
            this.put(2,f.x,f.y,f.z,.052,age,power*1.82,.74,0,x,view.targetY(f.to),z)
          }
        }
      }
      this.plume(f,age)
    }
    view.fx.length=count
    for(const batch of [this.darts,this.iron]){
      batch.visible=batch.count>0
      if(batch.visible)batch.instanceMatrix.needsUpdate=true
    }
    this.haze.visible=g.instanceCount>0
    if(this.haze.visible){
      for(const key of ['origin','tip','params']){
        const attr=g.attributes[key]
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,4*g.instanceCount)
        attr.needsUpdate=true
      }
    }
  }
}
