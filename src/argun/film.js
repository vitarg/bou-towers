import * as T from 'three'
import {etching,Silhouettes} from '../stand/silhouettes.js'
import {lamps,afterglow} from '../stand/salvo.js'
import {snowline,riverMist} from '../stand/air.js'
import {gorgeAir,clearing} from '../passes/weather.js'
import {paint} from './surfaces.js'
import {illustration} from './illustration.js'

// Only the world enters these passes. Hit testing, markers and text stay
// at native resolution in the HUD. All intermediate colour is scene-linear.
const vertexShader=/*glsl*/`
  varying vec2 uv0;
  void main(){
    gl_Position=vec4(position.xy,0.,1.);
    uv0=.5*position.xy+.5;
  }`
const common=/*glsl*/`
  varying vec2 uv0;
  uniform sampler2D beauty,depth,field;
  uniform mat4 unproject;
  uniform vec3 eye;
  uniform vec2 texel,smallTexel,planes;
  uniform float seconds,phase,airPulse;
  uniform int economy;
  uniform vec2 climate;
  vec3 worldPosition(vec2 uv) {
    vec4 h=unproject*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
    return h.xyz/h.w;
  }
  float noise(vec2 p){
    return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
  }
`

// Integrate only the part of a ray inside the valley, ending at the nearest
// opaque surface. A stable offset hides bands without flicker on a still shot.
const radiance=common+/*glsl*/`
  uniform highp sampler2DShadow shadowDepth;
  uniform mat4 fromSun;
  uniform vec3 sunDirection;
  const float drift=1.55;
  // Trace the cold pool above the source of the river together with the
  // sunlight. Stop at the visible surface so the near pines stay in focus.
  vec2 air(vec3 surface){
    vec3 ray=surface-eye;
    float len=length(ray);
    ray/=max(.001,len);
    float slope=abs(ray.y)>.0001?ray.y:.0001;
    float low=(-.91-eye.y)/slope, high=(9.53-eye.y)/slope;
    float start=max(.0,min(low,high));
    float stop=min(min(len,max(low,high)),start+35.);
    if(start>=stop)return vec2(0.);
    float amount=0.,pool=0.;
    int steps=economy==0?18:economy==1?12:8;
    float dt=(stop-start)/float(steps);
    vec3 offset=dt*ray;
    vec3 point=eye+ray*(start+dt*noise(gl_FragCoord.xy));
    vec3 projected=(fromSun*vec4(point,1.)).xyz;
    vec3 stepSun=(fromSun*vec4(offset,0.)).xyz;
    for(int i=0;i<steps;i++){
      float bounds=max(max(abs(projected.x-.5),abs(projected.y-.5)),abs(projected.z-.5));
      float illumination=mix(texture(shadowDepth,projected),.58,smoothstep(.462,.499,bounds));
      float mountain=smoothstep(4.,14.,-point.z);
      #ifdef LAST_STAND
        float side=smoothstep(6.,16.,point.x)*smoothstep(1.,13.,-point.z);
      #else
        float side=smoothstep(6.,16.,-point.x)*smoothstep(1.,13.,-point.z);
      #endif
      float body=.43+mountain*1.52+side*1.31;
      float height=1.-smoothstep(1.,9.35,point.y);
      float local=textureLod(field,point.xz*.023-vec2(seconds*.001,0.),0.).r;
      float mist=height*body*(.14+local*1.52);
      amount+=(.051+.949*illumination)*mist*dt;
      #ifdef LAST_STAND
        ${riverMist}
      #else
      if(point.z < -7.4 && point.y<5.4 && point.x < -.5){
        float channel=point.x+10.+(point.z+12.)*.51;
        vec2 taper=vec2(channel*.154,(point.z+13.8)*.16);
        float extent=1.-smoothstep(.06,1.,dot(taper,taper));
        vec2 curl=vec2(point.x-point.z*.44,point.z+point.y*1.24);
        vec2 breeze=vec2(.093*seconds,.022*seconds);
        vec3 eddies=textureLod(field,(curl-breeze)*vec2(.037,.067),0.).rgb-.5;
        float bank=1.58+.74*local+1.86*eddies.r+.52*eddies.g-.17*(point.z+12.);
        float layer=1.-smoothstep(.32,1.96,abs(point.y-bank));
        float steam=smoothstep(-.35,.27,eddies.r+.51*eddies.g+.3*eddies.b);
        pool+=extent*layer*(.16+.84*steam)*(.66+.34*illumination)*dt;
      }
      #endif
      #ifdef TWIN_PASSES
        ${gorgeAir}
      #endif
      point+=offset;
      projected+=stepSun;
    }
    #ifdef LAST_STAND
      // The layer at the river's head lies beyond the bridge. Do not mix
      // its full thickness into a rider only a few paces from the camera.
      pool*=.09+.91*smoothstep(3.,12.,len);
      amount*=.48+.52*smoothstep(3.,11.,len);
    #endif
    float forward=pow(max(0.,dot(ray,sunDirection)),4.);
    return 1.-exp(-vec2((1.+1.63*forward)*amount*.049,pool*.44));
  }
  vec3 glow(vec2 p){
    vec3 c=texture2D(beauty,p).rgb;
    float br=max(luminance(c),max(c.r,max(c.g,c.b))*.73);
    return min(c,vec3(3.))*smoothstep(.41,1.32,br);
  }
  void main(){
    vec2 d=smallTexel*.34;
    vec3 bloom=glow(uv0)*.24;
    bloom+=(glow(uv0+d)+glow(uv0-d)+glow(uv0+vec2(d.x,-d.y))+glow(uv0+vec2(-d.x,d.y)))*.19;
    vec2 airLight=air(worldPosition(uv0));
    vec3 mist=mix(vec3(.32,.68,.94),vec3(.204,.216,.396),smoothstep(.46,1.,phase));
    float dawn=1.-smoothstep(.1,.41,phase);
    bloom+=mist*airLight.y*drift*(.35+.65*dawn+.37*climate.x);
    gl_FragColor=vec4(bloom,airLight.x);
  }`

const diffuse=/*glsl*/`
  varying vec2 uv0;
  uniform sampler2D source;
  uniform vec2 axis;
  void main(){
    vec4 c=texture2D(source,uv0)*.227027;
    c+=.316216*(texture2D(source,uv0+axis*1.384615)+texture2D(source,uv0-axis*1.384615));
    c+=.070270*(texture2D(source,uv0+axis*3.230769)+texture2D(source,uv0-axis*3.230769));
    gl_FragColor=c;
  }`

const printing=common+/*glsl*/`
  uniform sampler2D haze;
  uniform float pixels;
  const float glowGain=.193, edgeLight=.58, occlusion=.78;
  float linearZ(vec2 uv) {
    float z=texture2D(depth,uv).r;
    return (planes.x*planes.y)/(planes.y+(planes.x-planes.y)*z);
  }
  // Opposite samples cancel on a sloped plane. Only nearby objects can
  // darken the foot of a wall. Very distant steps are silhouettes.
  float shelter(float z){
    float px=z/pixels;
    float angle=(noise(gl_FragCoord.xy)-.5)*.84;
    vec2 v=vec2(cos(angle),sin(angle));
    mat2 stepAngle=mat2(.36236,.93204,-.93204,.36236);
    float obscured=0.;
    int pairs=6-economy;
    for(int k=0;k<pairs;k++){
      float r=.041+.0082*float(k*k);
      float span=clamp(r/px,1.22,21.);
      vec2 delta=v*texel*span;
      vec2 d=z-vec2(linearZ(uv0+delta),linearZ(uv0-delta));
      vec2 slope=d*inversesqrt(d*d+vec2(px*px*span*span));
      vec2 fall=1.-smoothstep(.17,.79,abs(d));
      float shade=(slope.x+slope.y)*min(fall.x,fall.y)-.049;
      obscured+=max(.0,shade);
      v=stepAngle*v;
    }
    return min(.78,obscured/float(pairs))*(1.-smoothstep(.036,.103,px));
  }
  uniform float focus,pigment,portrait;
  const float iris=1.04;
  // A small disc of confusion behind the hero. Reject closer samples
  // so a dark cloak or hat cannot leak into a sunlit mountain.
  vec3 focusFar(vec3 c,float z){
    float coc=smoothstep(5.23,12.35,z)*portrait*clamp(.0044/texel.y,1.35,6.1);
    if(coc<.2)return c;
    vec2 d=vec2(1.,.04);
    vec3 acc=c;
    float total=1.;
    for(int i=1;i<=16;i++){
      vec2 coord=uv0+texel*d*sqrt(float(i)*.0625)*coc;
      float w=smoothstep(5.09,6.53,linearZ(coord));
      acc+=texture2D(beauty,coord).rgb*w;
      total+=w;
      d=mat2(-.73737,.67549,-.67549,-.73737)*d;
    }
    return acc/total;
  }
  vec3 focusNear(vec3 c,float z){
    float coc=(1.-smoothstep(.59,.82,z/focus))*iris;
    #ifdef LAST_STAND
      if(portrait>0.)coc*=1.-smoothstep(.45,.63,z/focus);
    #endif
    if(coc<.027)return c;
    vec2 d=vec2(1.,.04);
    vec3 acc=c*1.52;
    float total=1.52;
    for(int i=1;i<=9;i++){
      vec2 coord=uv0+texel*d*sqrt(float(i))*coc;
      float w=1.-smoothstep(z+.24,z+1.23,linearZ(coord));
      acc+=texture2D(beauty,coord).rgb*w;
      total+=w;
      d=mat2(-.73737,.67549,-.67549,-.73737)*d;
    }
    return acc/total;
  }

  #ifdef LAST_STAND
    ${afterglow}
    ${etching}
  #endif
  ${illustration}
  void main(){
    vec3 color=texture2D(beauty,uv0).rgb;
    vec3 world=worldPosition(uv0);
    vec4 fog=texture2D(haze,uv0);
    float z=linearZ(uv0);
    color=focusNear(color,z);
    if(portrait>0.)color=focusFar(color,z);
    if(pigment>.01)color=brushwork(color);
    float contact=1.-smoothstep(1.19,3.8,world.y);
    float floorMask=1.-smoothstep(9.,14.,abs(world.z));
    float ambient=contact*floorMask;
    if(ambient>0.)ambient*=shelter(z);
    color*=vec3(1.)-ambient*occlusion*vec3(.76,.71,.62);
    float sunset=smoothstep(.49,.87,phase), dusk=smoothstep(.7,1.,phase);
    #ifdef TWIN_PASSES
      float dawn=(1.-smoothstep(.026,.42,phase))*(1.-climate.x*.19-climate.y*.44);
    #else
      float dawn=(1.-smoothstep(.026,.37,phase))*(1.-climate.x*.94-climate.y*.42);
    #endif
    #ifdef LAST_STAND
      vec2 farSide=vec2(world.x,-world.z);
      float fringe=smoothstep(.699,1.026,uv0.y-(1.-uv0.x)*.65);
    #else
      vec2 farSide=vec2(-world.x,-world.z);
      float fringe=smoothstep(.699,1.026,uv0.y-uv0.x*.65);
    #endif
    float side=smoothstep(6.,19.,farSide.x)*smoothstep(3.,16.,farSide.y);
    float mountains=smoothstep(6.,16.,farSide.y);
    float warm=dawn*smoothstep(-.35,1.21,side*1.46+.33*(1.-mountains)+fringe*.72);
    vec3 warmth=mix(vec3(.146,.315,.446),vec3(1.,.58,.22),warm);
    warmth=mix(warmth,vec3(.89,.358,.173),sunset);
    warmth=mix(warmth,vec3(.379,.231,.408),dusk);
    float exposure=(.066+.038*dawn+.036*sunset)*(1.-.56*dusk);
    float beams=fog.a*exposure*mix(.575,1.04,side);
    beams*=.79+.21*smoothstep(-1.,1.,world.y);
    beams*=1.+climate.x*.92;
    color=color*(1.-beams*.47)+beams*warmth;
    color+=fog.rgb*glowGain*(.79+.72*dusk)*(1.-.72*smoothstep(31.,69.,z));
    color+=vec3(.99,.431,.167)*fringe*max(.03,side)*dawn*edgeLight;
    // Ambient colour under the trees and on the sun-facing side of the
    // gorge. Anchor these broad strokes to the terrain while the lens moves.
    float clearing=smoothstep(6.,16.,eye.y)*(1.-smoothstep(25.,51.,abs(world.z)));
    float verge=smoothstep(5.3,12.82,world.z+1.6*sin(.53*world.x-.3*world.z));
    float woods=smoothstep(13.45,17.92,abs(world.x))*smoothstep(-2.87,5.9,world.z);
    float canopy=max(woods,verge);
    color*=mix(vec3(1.),vec3(.397,.525,.69),clearing*canopy);
    // Keep detail along the route in the last wave, especially in rain.
    color*=1.+vec3(.86,1.,1.16)*dusk*(.235+.22*climate.x-.14*climate.y)*clearing*floorMask;
    #ifdef TWIN_PASSES
      ${clearing}
    #elif defined(LAST_STAND)
      ${snowline}
      color=reflectedFire(world,color,dusk);
    #else
    float lightwell=smoothstep(1.43,8.35,-world.z)*smoothstep(6.6,14.4,-world.x);
    float amber=dawn*clearing*lightwell*(1.-smoothstep(12.,18.,-world.z))*(.5+.5*fringe);
    color*=1.+vec3(.51,.37,.163)*amber;
    color+=vec3(.22,.122,.021)*amber*smoothstep(.22,2.38,world.y);
    float hollow=smoothstep(7.,15.,-world.z)*smoothstep(6.,13.,world.y-world.z*.58);
    float blue=(1.-smoothstep(2.2,7.3,abs(world.x+9.)))*hollow;
    color=mix(color,vec3(.17,.359,.458),clearing*blue*(1.-dusk)*.214);
    #endif
    vec2 q=uv0-.5;
    float v=smoothstep(.123,.512,dot(q,q));
    color*=1.-.47*v;
    // Compress only the shoulder. Keep the warm highlights in the stone
    // and retain a little cool colour at the bottom of the scale.
    float knee=.714;
    vec3 hi=max(color-knee,vec3(0.));
    color=min(color,knee)+hi/(1.+hi/(1.-knee));
    vec3 c=linearToOutputTexel(vec4(max(color,vec3(.0)),1.)).rgb;
    float lum=luminance(c);
    if(pigment>.01){
      c=mix(c,smoothstep(vec3(-.052),vec3(.997),c),.236);
      float wash=1.-smoothstep(.07,.46,lum);
      c+=vec3(.0,.017,.007)+vec3(.008,.025,.073)*wash;
      c*=vec3(1.0,.993,.988);
      c+=vec3(.012,.006,-.006)*smoothstep(.3,.66,lum);
    }
    c=mix(vec3(lum),c,1.139);
    c=(c-.41)*1.121+.427;
    c+=vec3(.007,.032,.048)*(1.-smoothstep(.0,.47,lum));
    if(pigment<-.01)c=engraving(c,z);
    #ifdef LAST_STAND
      c=traceFigures(c);
    #endif
    c+=(noise(gl_FragCoord.xy)-.5)*.0039;
    gl_FragColor=vec4(c,1.);
  }`

export class Film {
  constructor(view){
    this.view=view
    this.size=new T.Vector2()
    const {renderer}=view
    const gl=renderer.getContext()
    const hdr=renderer.extensions.has('EXT_color_buffer_float')
    const formats=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES)
    const depthFormats=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES)
    this.samples=formats?.includes(4)&&depthFormats?.includes(4)?4:0
    const type=hdr?T.HalfFloatType:T.UnsignedByteType
    this.beauty=new T.WebGLRenderTarget(1,1,{type,samples:this.samples,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
    this.haze=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.scratch=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    const uniforms=this.uniforms={
      climate:paint.climate,beauty:{value:this.beauty.texture},depth:{value:this.beauty.depthTexture},
      haze:{value:this.haze.texture},source:{value:null},
      shadowDepth:{value:null},fromSun:{value:view.sun.shadow.matrix},
      sunDirection:paint.mountainKey,seconds:paint.breeze,field:paint.field,
      unproject:{value:new T.Matrix4()},eye:{value:new T.Vector3()},
      texel:{value:new T.Vector2()},smallTexel:{value:new T.Vector2()},
      axis:{value:new T.Vector2()},planes:{value:new T.Vector2()},
      economy:{value:0},pigment:{value:0},portrait:{value:0},focus:{value:40},
      pixels:{value:1},phase:{value:0},airPulse:{value:0},
    }
    if(view.land.signals){
      uniforms.shots={value:Array.from({length:lamps},()=>new T.Vector4())}
      uniforms.shotCount={value:0}
      this.outline=new Silhouettes(uniforms,view.b.pads)
    }
    const defines=view.b.index===1?{TWIN_PASSES:1}:view.b.index===2?{LAST_STAND:1}:{}
    const program=fragmentShader=>new T.ShaderMaterial({defines,uniforms,vertexShader,fragmentShader,
      depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false})
    this.scatter=program(radiance)
    this.blur=program(diffuse)
    this.grade=program(printing)
    const triangle=new T.BufferGeometry()
    triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    this.setLook(0)
    this.surface=new T.Mesh(triangle,this.grade)
    this.surface.frustumCulled=false
    this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  }

  dispose(){
    for(const target of [this.beauty,this.haze,this.scratch]) target.dispose()
    for(const pass of [this.scatter,this.blur,this.grade]) pass.dispose()
    this.outline?.dispose()
    this.surface.geometry.dispose()
  }

  setLook(index){
    this.look=index===1||index===2?index:0
    this.uniforms.pigment.value=[0,1.13,-1][this.look]
  }

  resize(w,h){
    const u=this.uniforms
    const level=this.view.renderLevel
    if(this.beauty.width===w && this.beauty.height===h && u.economy.value===level)return
    u.economy.value=level
    const samples=w*h>2300000 || level>0 ? 0 : this.samples
    if(samples!==this.beauty.samples) {
      this.beauty.dispose()
      this.beauty.samples=samples
    }
    this.beauty.setSize(w,h)
    const divisor=level?4:3
    const width=Math.ceil(w/divisor),height=Math.ceil(h/divisor)
    this.haze.setSize(width,height)
    this.scratch.setSize(width,height)
    u.texel.value.set(1/w,1/h)
    u.smallTexel.value.set(1/width,1/height)
  }

  pass(program,dest){
    const r=this.view.renderer
    this.surface.material=program
    r.setRenderTarget(dest)
    r.render(this.surface,this.ortho)
  }

  render(camera){
    const {view}=this, {renderer:r}=view,u=this.uniforms
    const enabled=!view.lowDetail
    view.canvas.classList.toggle('film',enabled)
    if(!enabled){
      // Release the multisampled and half-float targets on a small device.
      this.resize(1,1)
      this.outline?.mask.setSize(1,1)
      return r.render(view.scene,camera)
    }
    const {x,y}=r.getDrawingBufferSize(this.size)
    this.resize(x,y)
    r.setRenderTarget(this.beauty)
    r.render(view.scene,camera)
    u.phase.value=view.director.phase
    u.pixels.value=camera.projectionMatrix.elements[5]*y*.5
    u.portrait.value=Number(camera===view.director.lens&&view.director.closeup)
    u.focus.value=camera===view.camera?view.distance/view.zoom:view.director.focus
    u.planes.value.set(camera.near,camera.far)
    u.eye.value.copy(camera.position)
    u.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    const shadow=view.sun.shadow
    u.shadowDepth.value=shadow.map?.depthTexture
    u.fromSun.value=shadow.matrix
    this.outline?.render(view,x,y,camera)
    this.pass(this.scatter,this.haze)
    u.axis.value.set(u.smallTexel.value.x,0)
    u.source.value=this.haze.texture
    this.pass(this.blur,this.scratch)
    u.axis.value.set(0,u.smallTexel.value.y)
    u.source.value=this.scratch.texture
    this.pass(this.blur,this.haze)
    this.pass(this.grade,null)
  }
}
