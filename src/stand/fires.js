import * as T from 'three'
import {paint} from '../argun/surfaces.js'
import {watch} from './lookouts.js'

const {min,sqrt}=Math
const n=watch.length

const sources=/*glsl*/`
  uniform vec4 hearth[${n}];
  uniform float power[${n}],fireTime;
  float flare(int i){
    float t=fireTime+13.19*float(i);
    return power[i]*(1.+.117*sin(t*9.24)+.071*sin(t*23.32)+.054*sin(t*4.65));
  }
`

const particles=/*glsl*/`
  ${sources}
  uniform float burning[${n}];
  attribute vec2 slot;
  varying float age,strength,seed;
  vec3 startFire(out float w){
    int i=int(slot.x);
    w=hearth[i].w;
    seed=slot.y;
    age=burning[i];
    strength=flare(i);
    return hearth[i].xyz;
  }
`
const color=/*glsl*/`
  varying float age,strength,seed;
  uniform sampler2D field;
  uniform float fireTime,sunHeight;
`
const finish=/*glsl*/`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// March through a local box so tongues part and rejoin as the camera
// passes around the hearth. The narrow, bright core sits inside the flame.
const flames={
  vertexShader:particles+/*glsl*/`
  varying vec3 local,eye;
  void main(){
    float w;
    vec3 base=startFire(w);
    local=vec3(.11,.635,0.)+position*vec3(1.34,1.52,1.18);
    eye=(cameraPosition-base)/w;
    gl_Position=projectionMatrix*viewMatrix*vec4(base+local*w,1.);
    if(strength<=0.)gl_Position=vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:color+/*glsl*/`
  varying vec3 local,eye;
  void main(){
    vec3 ray=normalize(local-eye);
    float t=fireTime+seed*3.35;
    vec3 farSide=(vec3(.11,.635,0.)+sign(ray)*vec3(.67,.76,.59)-local)/(ray+1.e-6);
    float dist=min(farSide.x,min(farSide.y,farSide.z));
    float stepSize=min(1.42,dist)/18.;
    vec3 p=local+.5*ray*stepSize;
    float height=min(1.,age*1.78)*(.92+.047*sin(t*7.56)+.067*sin(t*12.49));
    float fire=0.,hot=0.;
    for(int i=0;i<18;i++){
      float y=max(.0,p.y)/max(.04,height);
      vec2 center=p.xz-vec2(.121+.075*sin(t*4.2-y*5.7),.023*sin(t*3.4-y*6.4))*y;
      vec2 xy=vec2(1.27*center.x+.57*center.y,p.y*.72-t*.79);
      vec2 zy=vec2(center.y*1.3-.43*center.x,p.y*.63-t*.61);
      vec3 a=textureLod(field,xy*.315+seed,0.).rgb-.5;
      vec3 b=textureLod(field,zy*.413+.133*a.xy,0.).rgb-.5;
      float wisp=(a.r+b.r)*.339+(a.g+b.g)*.143;
      float tongue=.047*sin(center.x*38.-2.4*y+t*1.14)+.054*sin(center.y*29.+y*4.-3.73*t);
      center+=(vec2(a.r,b.r)+.22*vec2(a.g,b.g))*(.083+.414*y);
      float r=length(center);
      float shape=.267-r-y*.338+wisp*(.78+.48*y)+tongue;
      float density=smoothstep(-.037,.048,shape)*smoothstep(-.113,.016,p.y);
      fire+=density*stepSize;
      hot+=density*stepSize*max(.0,.48-r-.47*y+.22*wisp);
      p+=ray*stepSize;
    }
    if(fire<.001)discard;
    vec3 c=mix(vec3(1.46,.069,.004),vec3(2.52,.497,.019),smoothstep(.023,.38,fire));
    c=mix(c,vec3(3.67,2.1,.505),smoothstep(.073,.22,hot));
    gl_FragColor=vec4(c*(.89+.21*strength),min(1.,(1.-exp(-fire*11.))*strength));
    ${finish}`,
}

const halo={
  vertexShader:particles+/*glsl*/`
  varying vec2 uv0;
  void main(){
    float w;
    vec3 base=startFire(w);
    vec4 center=viewMatrix*vec4(base+w*vec3(.071,.276,0.),1.);
    uv0=position.xy;
    center.xy+=position.xy*w*vec2(2.77,3.22);
    gl_Position=projectionMatrix*center;
    if(strength<=0.)gl_Position=vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:color+/*glsl*/`
  varying vec2 uv0;
  void main(){
    float r=dot(uv0,uv0);
    float glow=exp(-19.*r)*.174+exp(-59.*r)*.32;
    gl_FragColor=vec4(1.84,.442,.052,strength*glow*(.66+.89*sunHeight));
    ${finish}`,
}

const smoke={
  vertexShader:particles+/*glsl*/`
  varying vec2 uv0;
  varying float opacity;
  void main(){
    float w;
    vec3 base=startFire(w);
    float tick=mod(slot.y*2.15+fireTime,2.15);
    float h=tick+.32;
    float swirl=sin(h*3.23-fireTime*2.08+base.x*.58);
    float gust=.43+.119*sin(fireTime*1.53+base.z)+.125*sin(h*2.4-fireTime*2.4);
    vec3 p=vec3(h*gust+.16*h*h+.14*swirl,h*1.11,h*.083*swirl);
    vec4 mv=viewMatrix*vec4(base+w*p,1.);
    mv.xy+=position.xy*w*(.64+.89*tick);
    float a=seed*39.+tick*.7;
    uv0=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
    opacity=smoothstep(.03,.46,tick)*(1.-smoothstep(.97,2.15,tick));
    opacity*=smoothstep(tick,tick+.27,age);
    gl_Position=projectionMatrix*mv;
    if(opacity<=.003)gl_Position=vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:color+/*glsl*/`
  varying vec2 uv0;
  varying float opacity;
  void main(){
    float r=dot(uv0,uv0);
    if(r>.24)discard;
    vec2 p=uv0*.39+seed+fireTime*.004;
    vec2 a=texture2D(field,p).rg-.5;
    float mist=1.-smoothstep(.016,.186,r+.102*a.r+.041*a.g);
    vec3 cloud=mix(vec3(.24,.173,.166),vec3(.569,.452,.364),.54+a.r);
    cloud=mix(cloud,vec3(.253,.165,.214),sunHeight*.62);
    gl_FragColor=vec4(cloud,opacity*mist*.108);
    ${finish}`,
}

const sparks={
  vertexShader:particles+/*glsl*/`
  varying float visibility;
  void main(){
    float w;
    vec3 base=startFire(w);
    float h=fract(fireTime*(.58+.46*fract(seed*37.11))+seed);
    float c=seed*74.01;
    float s=sin(c+h*5.13);
    vec3 rise=vec3(.598*h*h+.26*s,.15+h*(.97+fract(seed*11.5)),.208*cos(c+6.9*h));
    float size=.006+.009*fract(c);
    vec3 p=rise+position*vec3(size,2.62*size,size);
    visibility=smoothstep(.01,.146,h)*(1.-smoothstep(.594,1.,h))*smoothstep(h,h+.33,age);
    gl_Position=projectionMatrix*viewMatrix*vec4(base+w*p,1.);
    if(visibility<=.001)gl_Position=vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:color+/*glsl*/`
  varying float visibility;
  void main(){
    gl_FragColor=vec4(4.41,1.12,.071,visibility);
    ${finish}`,
}

export function beacons(scene){
  const lights=watch.map(([x,z,y,w])=>new T.Vector4(x,y,z,w))
  const burning=new Float32Array(n),power=new Float32Array(n)
  const uniforms={
    hearth:{value:lights},power:{value:power},burning:{value:burning},fireTime:{value:0},
    field:paint.field,sunHeight:paint.sunHeight,
  }
  function draw(name,shape,shader,count,order){
    const geometry=new T.InstancedBufferGeometry()
    geometry.setAttribute('position',shape.getAttribute('position'))
    if(shape.index)geometry.setIndex(shape.index)
    const slots=new Float32Array(n*count*2)
    for(let i=0;i<n*count;i++){
      slots[i*2]=Math.floor(i/count)
      slots[i*2+1]=(i*.618034+.328)%1
    }
    geometry.instanceCount=n*count
    geometry.setAttribute('slot',new T.InstancedBufferAttribute(slots,2))
    const material=new T.ShaderMaterial({...shader,uniforms,transparent:true,depthWrite:false,
      blending:order>2?T.AdditiveBlending:T.NormalBlending})
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name
    mesh.renderOrder=order
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  draw('plumes',new T.PlaneGeometry(),smoke,17,1)
  draw('signal-fire',new T.BoxGeometry(),flames,1,2)
  draw('firelight',new T.PlaneGeometry(),halo,1,3)
  draw('cinders',new T.OctahedronGeometry(),sparks,53,4)

  // The newest fire and its watchman share the same clock, including when
  // the player rewinds past the all-clear and then returns to the field.
  function update(wave,time,age){
    uniforms.fireTime.value=time
    for(let i=0;i<n;i++){
      burning[i]=i<wave?5:i===wave?min(5,age):0
      power[i]=T.MathUtils.smoothstep(burning[i],0,.91)
    }
  }
  function listen(camera){
    const m=camera.matrixWorld.elements
    let pan=0,level=0
    for(let i=0;i<n;i++){
      if(!power[i])continue
      const p=lights[i],x=p.x-m[12],y=p.y-m[13],z=p.z-m[14]
      const d2=x*x+y*y+z*z,inv=1/sqrt(d2+1)
      const facing=-(x*m[8]+y*m[9]+z*m[10])*inv
      const direct=.21+.79*T.MathUtils.smoothstep(facing,.34,.93)
      const volume=power[i]*direct/(1+d2/(16*p.w*p.w))
      level+=volume
      pan+=volume*(x*m[0]+y*m[1]+z*m[2])*inv
    }
    return {pan:level?pan/level:0,level:min(1,level)}
  }
  function illuminate(shader,skinned=false){
    Object.assign(shader.uniforms,uniforms)
    // The sentries share a world-space skeleton. Sample their moving
    // positions and normals after the hands and head have been posed.
    const hook=skinned?'#include <skinning_vertex>':'#include <begin_vertex>'
    shader.vertexShader=sources+'varying float fire;\n'+shader.vertexShader.replace(hook,/*glsl*/`
      ${hook}
      fire=0.;
      for(int i=0;i<${n};i++){
        vec3 ray=(hearth[i].xyz-${skinned?'transformed':'position'})/hearth[i].w+vec3(.08,.42,0.);
        float d=dot(ray,ray);
        float reach=max(0.,1.-d*.126);
        float face=max(0.,dot(${skinned?'normalize(objectNormal)':'normal'},ray)*inversesqrt(d+.003));
        fire+=flare(i)*reach*reach*(.187+.813*face)/(.36+d);
      }`)
    shader.fragmentShader='varying float fire;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',/*glsl*/`
      outgoingLight+=(diffuseColor.rgb+vec3(.096))*vec3(3.84,.93,.133)*fire;
      #include <opaque_fragment>`)
  }
  function reflect(shader){
    Object.assign(shader.uniforms,uniforms)
    shader.fragmentShader=sources+shader.fragmentShader.replace('#include <opaque_fragment>',/*glsl*/`
      vec3 sight=normalize(world-cameraPosition);
      vec3 reflection=reflect(sight,normalize(vec3(chop.x*.64,1.,chop.y*.89)));
      float flash=0.;
      for(int i=0;i<3;i++){
        vec3 toFire=hearth[i].xyz-world;
        float d=dot(toFire,toFire);
        float angle=clamp(dot(reflection,normalize(toFire)),0.,1.);
        float spot=pow(angle,94.)+.115*pow(angle,19.);
        flash+=flare(i)*spot*(1.-smoothstep(39.,147.,d));
      }
      outgoingLight*=vec3(.87,1.,1.097);
      outgoingLight+=vec3(.003,.051,.056)*(.36+.71*layer)*(1.-froth);
      outgoingLight+=vec3(2.56,.683,.098)*flash*(.24+.76*sunHeight)*(1.-.84*froth);
      #include <opaque_fragment>`)
  }
  return {update,listen,illuminate,reflect}
}
