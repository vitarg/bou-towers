import * as T from 'three'
import {etching,Silhouettes} from '../stand/silhouettes.js'
import {lamps,afterglow} from '../stand/salvo.js'
import {snowline,riverMist} from '../stand/air.js'
import {gorgeAir,clearing} from '../passes/weather.js'
import {paint} from './surfaces.js'
import {illustration} from './illustration.js'
import {Reflections} from './reflections.js'
import {Temporal,resolve,motionBlur} from './temporal.js'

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
  uniform vec2 texel,smallTexel,planes,jitter;
  uniform float seconds,phase,airPulse;
  uniform int economy;
  uniform vec2 climate;
  float cameraDepth(float z){
    #ifdef ORTHO_FIELD
      return mix(planes.x,planes.y,z);
    #else
      return planes.x*planes.y/(planes.y+(planes.x-planes.y)*z);
    #endif
  }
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
  #ifdef ORTHO_FIELD
  float terrace(vec3 p){
    float landing=1.45*clamp((p.x-7.)/2.8,0.,1.);
    return 1.05-sign(p.z)*1.05*smoothstep(landing,4.3,abs(p.z));
  }
  #endif
  // Trace the cold pool above the source of the river together with the
  // sunlight. Stop at the visible surface so the near pines stay in focus.
  vec2 air(vec3 surface){
    #ifdef ORTHO_FIELD
      vec3 startPoint=(unproject*vec4(uv0*2.-1.,-1.,1.)).xyz;
    #else
      vec3 startPoint=eye;
    #endif
    vec3 ray=surface-startPoint;
    float len=length(ray);
    ray/=max(.001,len);
    float slope=abs(ray.y)>.0001?ray.y:.0001;
    float low=(-.91-startPoint.y)/slope, high=(9.53-startPoint.y)/slope;
    float start=max(.0,min(low,high));
    float stop=min(min(len,max(low,high)),start+35.);
    if(start>=stop)return vec2(0.);
    float amount=0.,pool=0.;
    int steps=economy==0?18:economy==1?12:8;
    float dt=(stop-start)/float(steps);
    vec3 offset=dt*ray;
    vec3 point=startPoint+ray*(start+dt*noise(gl_FragCoord.xy));
    vec3 projected=(fromSun*vec4(point,1.)).xyz;
    vec3 stepSun=(fromSun*vec4(offset,0.)).xyz;
    for(int i=0;i<steps;i++){
      float bounds=max(max(abs(projected.x-.5),abs(projected.y-.5)),abs(projected.z-.5));
      float illumination=mix(texture(shadowDepth,projected),.58,smoothstep(.462,.499,bounds));
      float local=textureLod(field,point.xz*.023-vec2(seconds*.001,0.),0.).r;
      #ifdef ORTHO_FIELD
      // The aul is built on a slope. The last cup of cold air hangs
      // over the millrace and the high terraces catch the rising light.
      float altitude=point.y-terrace(point);
      float fringe=smoothstep(5.1,10.6,-point.z);
      float height=1.-smoothstep(.72,5.3,altitude);
      float mist=height*(.18+1.12*fringe)*(.23+local*1.39);
      if(point.z>1.3&&altitude<2.8){
        float bank=point.x< -3.7?abs(length(vec2(point.x+3.7,max(.0,point.z-5.)))-3.3):abs(point.z-8.3);
        float edge=(1.-smoothstep(.4,2.1,bank))*smoothstep(1.3,2.8,point.z);
        float stream=textureLod(field,point.xz*.087-vec2(.015,.006)*seconds,0.).g;
        float curls=1.-smoothstep(.08,.58,abs(altitude-.15-.52*stream));
        pool+=edge*curls*smoothstep(.22,.74,stream)*(.26+.74*illumination)*dt;
      }
      #else
      float mountain=smoothstep(4.,14.,-point.z);
      #ifdef LAST_STAND
        float side=smoothstep(6.,16.,point.x)*smoothstep(1.,13.,-point.z);
      #else
        float side=smoothstep(6.,16.,-point.x)*smoothstep(1.,13.,-point.z);
      #endif
      float body=.43+mountain*1.52+side*1.31;
      float height=1.-smoothstep(1.,9.35,point.y);
      float mist=height*body*(.14+local*1.52);
      #endif
      amount+=(.051+.949*illumination)*mist*dt;
      #ifdef LAST_STAND
        ${riverMist}
      #elif !defined(ORTHO_FIELD)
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
    #elif defined(ORTHO_FIELD)
      // Stop the low-lying mist at the water's edge and at the first
      // visible surface, especially the saddle and mill in front of it.
      pool*=.66*(1.-smoothstep(.04,.44,surface.y-terrace(surface)));
    #endif
    float forward=pow(max(0.,dot(ray,sunDirection)),4.);
    return 1.-exp(-vec2((1.+1.63*forward)*amount*.049,pool*.44));
  }
  vec3 glow(vec2 p){
    vec3 c=max(vec3(0.),texture2D(beauty,p).rgb);
    float br=max(luminance(c),max(c.r,max(c.g,c.b))*.69);
    // Soft threshold in scene light. Preserve the colour of the brightest
    // texels and limit the contribution of a single specular glint.
    float ramp=clamp(br-.41,0.,.66);
    float excess=max(br-.74,ramp*ramp/1.32);
    return c*(min(2.15,excess)/max(.001,br));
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

// Near-field occlusion uses distances in metres. Work before temporal
// accumulation so subpixel samples also stabilise the feet, reins and rails.
const contact=/*glsl*/`
  uniform float pixels,focus;
  uniform vec3 keyInView;
  uniform vec2 opticalCenter;
  float linearZ(vec2 uv) {
    return cameraDepth(texture2D(depth,uv).r);
  }
  vec3 grounded(vec3 light,float z){
    #ifdef ORTHO_FIELD
      float px=1./pixels;
    #else
      float px=z/pixels;
    #endif
    float reach=max(8.,focus+2.6);
    if(px>=.093||z>reach+6.5)return light;
    // Opposite samples cancel on a sloping plane. Reject steps larger
    // than a local contact so distant ridges cannot outline the subject.
    // Rotate the kernel with the sampling sequence. A fixed interleaved
    // pattern leaves a fine crosshatch underneath a stationary object.
    float turn=fract(noise(gl_FragCoord.xy)+jitter.x/texel.x);
    float angle=turn*3.14159265;
    vec2 v=vec2(cos(angle),sin(angle));
    mat2 stepAngle=mat2(.36236,.93204,-.93204,.36236);
    float obscured=0.;
    int pairs=economy==0?6:4-economy;
    for(int k=0;k<pairs;k++){
      float ring=float(k)*float(5-economy)/float(pairs-1);
      float r=.021+.0073*ring*ring;
      #ifdef ORTHO_FIELD
        r*=1.53;
      #endif
      float span=clamp(r/px,1.22,26.);
      vec2 delta=v*texel*span;
      vec2 d=z-vec2(linearZ(uv0+delta),linearZ(uv0-delta));
      vec2 slope=d*inversesqrt(d*d+vec2(px*px*span*span));
      vec2 fall=1.-smoothstep(.15,.64,abs(d));
      float shade=(slope.x+slope.y)*min(fall.x,fall.y)-.052;
      obscured+=max(.0,shade);
      v=stepAngle*v;
    }
    float ambient=min(.76,obscured/float(pairs));
    #ifdef ORTHO_FIELD
      ambient*=1.46;
    #endif
    // Trace a short ray towards the key. Its perspective projection
    // includes off-centre menu and portrait lenses. A thickness test
    // rejects foreground silhouettes in front of unrelated receivers.
    float shadow=0.;
    if(economy==0&&px<.055){
      #ifdef ORTHO_FIELD
        vec2 stepUV=keyInView.xy*texel*pixels;
      #else
        vec2 ray=(uv0-opticalCenter)/(texel*pixels);
        vec2 stepUV=(keyInView.xy+ray*keyInView.z)*texel*pixels;
      #endif
      float bias=.008+px*.57;
      for(int k=0;k<5;k++){
        float s=(float(k)+.53+.42*turn)*.2;
        float t=.014+.22*s*s;
        float distanceZ=z-t*keyInView.z;
        #ifdef ORTHO_FIELD
          vec2 uv=uv0+stepUV*t;
        #else
          vec2 uv=uv0+stepUV*t/max(distanceZ,.01);
        #endif
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
        float gap=distanceZ-linearZ(uv);
        float hit=smoothstep(bias,bias+.026,gap)*(1.-smoothstep(.064,.19,gap));
        shadow=max(shadow,hit*(1.-s*s));
      }
      shadow*=(1.-smoothstep(.027,.055,px))*(1.-.72*climate.x-.49*climate.y);
    }
    float strength=(1.-smoothstep(.039,.093,px))*(1.-smoothstep(reach,reach+6.5,z));
    return light*exp(-strength*(ambient*vec3(.74,.67,.59)+shadow*vec3(.16,.132,.11)));
  }`

const printing=common+contact+/*glsl*/`
  uniform sampler2D haze,halo;
  uniform bool resolved;
  uniform vec3 airTint;
  const float edgeLight=.51;
  uniform float pigment,portrait;
  vec3 detail(vec3 c,float z){
    if(!resolved||economy!=0||pigment!=0.||z>focus+8.)return c;
    vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
    vec3 ring=texture2D(beauty,uv0+dx).rgb+texture2D(beauty,uv0-dx).rgb+
              texture2D(beauty,uv0+dy).rgb+texture2D(beauty,uv0-dy).rgb;
    float y=luminance(c);
    float contrast=(y-.25*luminance(ring))/(y+.049);
    return c*(1.+clamp(.34*contrast,-.088,.12));
  }
  // Soft toe, linear middle grey and a smooth shoulder. Roll off each
  // channel only after a slight compression towards neutral in highlights.
  vec3 filmic(vec3 c){
    c=max(c-vec3(.0013),vec3(0.))*1.09;
    float y=luminance(c);
    c=mix(c,vec3(y),.1*smoothstep(.72,2.4,y));
    c*=.81+.19*smoothstep(0.,.147,y);
    const float knee=.438;
    vec3 high=max(c-knee,vec3(0.));
    return min(c,knee)+(1.-knee)*(1.-exp(-high/(1.-knee)));
  }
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

  ${motionBlur}
  ${afterglow}
  #ifdef LAST_STAND
    ${etching}
  #endif
  ${illustration}
  void main(){
    vec3 color=texture2D(beauty,uv0).rgb;
    vec3 world=worldPosition(uv0);
    vec4 fog=texture2D(haze,uv0);
    float z=linearZ(uv0);
    if(!resolved)color=grounded(color,z);
    color=detail(expose(color,z),z);
    color=focusNear(color,z);
    if(portrait>0.)color=focusFar(color,z);
    if(pigment>.01)color=brushwork(color);
    #ifdef ORTHO_FIELD
    float sunset=4.*phase*(1.-phase);
    float farSlope=smoothstep(focus-.45,focus+7.25,z);
    // The trees mark the end of the upper road. Only the rock shelf
    // behind them recedes into the cooler air along the ridge.
    float ridge=smoothstep(7.5,12.4,-world.z);
    // At the front of the millpond the ray has passed through very
    // little valley air. Keep the sky veil off the near water and bank.
    float airColumn=smoothstep(focus-7.5,focus-.8,z);
    float extent=.06*farSlope+.32*ridge+fog.a*(.13+.14*farSlope)*airColumn;
    vec3 veil=mix(airTint,vec3(.69,.33,.15),sunset*.52);
    color=mix(color,veil,extent);
    color+=.27*fog.rgb+.097*texture2D(halo,uv0).rgb;
    #else
    float floorMask=1.-smoothstep(9.,14.,abs(world.z));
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
    // A longer low ray crosses more cool valley air. Keep the focus
    // plane and the playable road clear from every camera height.
    float travel=max(0.,length(world-eye)-max(5.2,.89*focus));
    float density=(.006+.008*climate.x+.005*climate.y)*exp(-.108*max(0.,world.y));
    float veil=(1.-exp(-travel*density))*(1.-smoothstep(46.,98.,z));
    color=mix(color,mix(airTint,warmth,.21),.55*veil);
    vec3 diffusion=.18*fog.rgb+.084*texture2D(halo,uv0).rgb;
    color+=diffusion*(.91+.58*dusk)*(1.-.67*smoothstep(31.,69.,z));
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
    #else
    float lightwell=smoothstep(1.43,8.35,-world.z)*smoothstep(6.6,14.4,-world.x);
    float amber=dawn*clearing*lightwell*(1.-smoothstep(12.,18.,-world.z))*(.5+.5*fringe);
    color*=1.+vec3(.51,.37,.163)*amber;
    color+=vec3(.22,.122,.021)*amber*smoothstep(.22,2.38,world.y);
    float hollow=smoothstep(7.,15.,-world.z)*smoothstep(6.,13.,world.y-world.z*.58);
    float blue=(1.-smoothstep(2.2,7.3,abs(world.x+9.)))*hollow;
    color=mix(color,vec3(.17,.359,.458),clearing*blue*(1.-dusk)*.214);
    #endif
    if(shotCount>0)color=reflectedFire(world,color,dusk);
    #endif
    vec2 q=uv0-.5;
    float v=smoothstep(.123,.512,dot(q,q));
    color*=1.-.4*v;
    vec3 c=linearToOutputTexel(vec4(filmic(color),1.)).rgb;
    float lum=luminance(c);
    if(pigment>.01){
      c=mix(c,smoothstep(vec3(-.052),vec3(.997),c),.236);
      float wash=1.-smoothstep(.07,.46,lum);
      c+=vec3(.0,.017,.007)+vec3(.008,.025,.073)*wash;
      c*=vec3(1.0,.993,.988);
      c+=vec3(.012,.006,-.006)*smoothstep(.3,.66,lum);
    }
    c=mix(vec3(lum),c,1.+.117*(1.-smoothstep(.66,.99,lum)));
    c+=.33*(lum-.41)*lum*(1.-lum);
    c+=vec3(.005,.021,.036)*(1.-smoothstep(.0,.43,lum));
    if(pigment<-.01)c=engraving(c,z);
    #ifdef LAST_STAND
      c=traceFigures(c);
    #endif
    c+=(noise(gl_FragCoord.xy)-.5)*.0039;
    gl_FragColor=vec4(c,1.);
  }`

export class Film {
  constructor(view,sunDirection){
    this.view=view
    if(view.land?.wake)this.reflections=new Reflections(view)
    this.size=new T.Vector2()
    const {renderer}=view
    const gl=renderer.getContext()
    const hdr=renderer.extensions.has('EXT_color_buffer_float')
    this.hdr=hdr
    const formats=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES)
    const stencilBuffer=!!view.camera.isOrthographicCamera
    const depthFormat=stencilBuffer?gl.DEPTH24_STENCIL8:gl.DEPTH_COMPONENT24
    const depthFormats=gl.getInternalformatParameter(gl.RENDERBUFFER,depthFormat,gl.SAMPLES)
    this.samples=formats?.includes(4)&&depthFormats?.includes(4)?4:0
    const type=hdr?T.HalfFloatType:T.UnsignedByteType
    const depthTexture=new T.DepthTexture(1,1,stencilBuffer?T.UnsignedInt248Type:T.UnsignedIntType)
    if(stencilBuffer)depthTexture.format=T.DepthStencilFormat
    this.beauty=new T.WebGLRenderTarget(1,1,{type,samples:this.samples,depthTexture,stencilBuffer})
    this.haze=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.scratch=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.halo=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.wide=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    const uniforms=this.uniforms={
      climate:paint.climate,beauty:{value:this.beauty.texture},depth:{value:this.beauty.depthTexture},
      haze:{value:this.haze.texture},halo:{value:null},source:{value:null},resolved:{value:false},
      keyInView:{value:new T.Vector3()},opticalCenter:{value:new T.Vector2()},airTint:{value:view.scene.fog.color},
      shadowDepth:{value:null},fromSun:{value:view.sun.shadow.matrix},
      sunDirection,seconds:paint.breeze,field:paint.field,
      unproject:{value:new T.Matrix4()},eye:{value:new T.Vector3()},
      texel:{value:new T.Vector2()},smallTexel:{value:new T.Vector2()},
      axis:{value:new T.Vector2()},planes:{value:new T.Vector2()},
      economy:{value:0},pigment:{value:0},portrait:{value:0},focus:{value:40},
      pixels:{value:1},phase:{value:0},airPulse:{value:0},
      shots:{value:Array.from({length:lamps},()=>new T.Vector4())},shotCount:{value:0},
    }
    if(view.land?.signals){
      this.outline=new Silhouettes(uniforms,view.b.pads)
    }
    const defines=view.camera.isOrthographicCamera?{ORTHO_FIELD:1}:
      view.b.index===1?{TWIN_PASSES:1}:view.b.index===2?{LAST_STAND:1}:{}
    const program=fragmentShader=>new T.ShaderMaterial({defines,uniforms,vertexShader,fragmentShader,
      depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false})
    this.temporal=new Temporal(uniforms)
    this.resolve=program(common+contact+resolve)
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
    this.temporal.dispose()
    this.reflections?.dispose()
    for(const target of [this.beauty,this.haze,this.scratch,this.halo,this.wide]) target.dispose()
    for(const pass of [this.scatter,this.blur,this.grade,this.resolve]) pass.dispose()
    this.outline?.dispose()
    this.surface.geometry.dispose()
  }

  setLook(index){
    if(index!==this.look)this.temporal.reset()
    this.look=index===1||index===2?index:0
    this.uniforms.pigment.value=[0,1.13,-1][this.look]
  }

  release(){
    this.resize(1,1)
    this.reflections?.release()
    this.outline?.mask.setSize(1,1)
  }

  resize(w,h){
    const u=this.uniforms
    const level=this.view.renderLevel
    if(this.beauty.width===w && this.beauty.height===h && u.economy.value===level)return
    u.economy.value=level
    this.temporal.reset()
    if(w===1||level===2)this.temporal.dispose()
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
    const down=level?1:Math.ceil(width/4),across=level?1:Math.ceil(height/4)
    this.halo.setSize(down,across)
    this.wide.setSize(down,across)
    u.texel.value.set(1/w,1/h)
    u.smallTexel.value.set(1/width,1/height)
  }

  pass(program,dest){
    const r=this.view.renderer
    this.surface.material=program
    r.setRenderTarget(dest)
    r.render(this.surface,this.ortho)
  }

  render(camera,still=false){
    const {view}=this, {renderer:r}=view,u=this.uniforms
    const enabled=!view.lowDetail
    view.canvas.classList.toggle('film',enabled)
    if(!enabled){
      // Release the multisampled and half-float targets on a small device.
      this.release()
      return r.render(view.scene,camera)
    }
    const {x,y}=r.getDrawingBufferSize(this.size)
    this.resize(x,y)
    this.reflections?.render(camera,x,y)
    const temporal=this.hdr&&view.renderLevel!==2
    u.beauty.value=this.beauty.texture
    u.focus.value=camera===view.camera?view.distance/view.zoom:view.director.focus
    u.resolved.value=temporal
    if(temporal)this.temporal.begin(view,camera,x,y,still)
    try{
      r.setRenderTarget(this.beauty)
      r.render(view.scene,camera)
      u.planes.value.set(camera.near,camera.far)
      const projection=camera.projectionMatrix.elements
      u.pixels.value=projection[5]*y*.5
      if(!camera.isOrthographicCamera)u.opticalCenter.value.set(.5-.5*projection[8],.5-.5*projection[9])
      u.keyInView.value.copy(view.sun.position).transformDirection(camera.matrixWorldInverse)
      u.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
      this.outline?.render(view,x,y,camera)
      if(temporal)this.temporal.accumulate(this,camera)
    }finally{
      if(temporal)this.temporal.end(camera)
    }
    u.phase.value=view.director?.phase??view.phase
    u.portrait.value=Number(camera===view.director?.lens&&view.director.closeup)
    u.eye.value.copy(camera.position)
    const shadow=view.sun.shadow
    u.shadowDepth.value=shadow.map?.depthTexture
    u.fromSun.value=shadow.matrix
    this.pass(this.scatter,this.haze)
    u.axis.value.set(u.smallTexel.value.x,0)
    u.source.value=this.haze.texture
    this.pass(this.blur,this.scratch)
    u.axis.value.set(0,u.smallTexel.value.y)
    u.source.value=this.scratch.texture
    this.pass(this.blur,this.haze)
    // Larger halo at a twelfth of the display resolution. Lower quality
    // tiers fold both scales into the existing small blur.
    if(!view.renderLevel){
      u.axis.value.set(1/this.halo.width,0)
      u.source.value=this.haze.texture
      this.pass(this.blur,this.wide)
      u.axis.value.set(0,1/this.halo.height)
      u.source.value=this.wide.texture
      this.pass(this.blur,this.halo)
    }
    u.halo.value=view.renderLevel?this.haze.texture:this.halo.texture
    this.pass(this.grade,null)
  }
}
