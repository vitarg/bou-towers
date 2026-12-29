import * as T from 'three'
import {Velocity} from './velocity.js'

const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
// Eight stratified subpixel offsets. The mean is exactly zero in both axes.
const samples=[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[-7,-1],[3,7],[7,-7]]

const reproject=/*glsl*/`
  uniform mat4 reprojection;
  uniform sampler2D velocities;
  uniform bool hasMotion,stationary;
  // xy points back to the previous pixel in normalized screen space.
  // z is its expected distance along the previous optical axis.
  vec3 velocity(float z){
    if(hasMotion){
      vec3 moving=texture2D(velocities,uv0).xyz;
      if(moving.z>0.)return moving;
    }
    if(stationary)return vec3(0.,0.,z);
    vec4 clip=reprojection*vec4(uv0*2.-1.,texture2D(depth,uv0).r*2.-1.,1.);
    #ifdef ORTHO_FIELD
      float previousZ=cameraDepth(clip.z*.5+.5);
    #else
      float previousZ=z*clip.w;
    #endif
    return vec3(.5+.5*clip.xy/max(.0001,clip.w)-uv0+jitter,previousZ);
  }`

export const resolve=/*glsl*/`
  uniform sampler2D history;
  uniform bool useHistory;
  ${reproject}
  vec3 channels(vec3 c){
    // Separate luminance from chroma before clipping the old sample.
    return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),.5*c.g-.25*(c.r+c.b));
  }
  vec3 rgb(vec3 c){
    return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);
  }
  // Reconstruct the present sample at the display pixel centre. Even a
  // freshly uncovered surface must not inherit the changing jitter offset.
  // Combine the two positive Catmull-Rom weights in one linear lookup.
  vec3 present(){
    if(!useHistory||economy!=0)return texture2D(beauty,uv0+jitter).rgb;
    vec2 shift=jitter/texel;
    vec2 base=uv0+floor(shift)*texel;
    vec2 f=fract(shift);
    vec2 left=-.5*f*(1.-f)*(1.-f),right=-.5*f*f*(1.-f);
    vec2 center=1.-left-right;
    vec2 mid=base+texel*(center-(1.-2.5*f*f+1.5*f*f*f))/center;
    vec3 sum=texture2D(beauty,mid).rgb*center.x*center.y;
    sum+=texture2D(beauty,vec2(base.x-texel.x,mid.y)).rgb*left.x*center.y;
    sum+=texture2D(beauty,vec2(base.x+2.*texel.x,mid.y)).rgb*right.x*center.y;
    sum+=texture2D(beauty,vec2(mid.x,base.y-texel.y)).rgb*center.x*left.y;
    sum+=texture2D(beauty,vec2(mid.x,base.y+2.*texel.y)).rgb*center.x*right.y;
    return max(vec3(0.),sum/(center.x+center.y-center.x*center.y));
  }
  // Bilinear sampling can average a rider with a mountain several metres
  // behind it. At a discontinuity rebuild the footprint on one surface.
  vec4 surfaceHistory(vec2 uv,float z,float tolerance){
    vec4 old=texture2D(history,uv);
    if(abs(old.a-z)<.28*tolerance)return old;
    vec2 p=uv/texel-.5;
    ivec2 origin=ivec2(floor(p)),edge=textureSize(history,0)-1;
    vec2 f=fract(p);
    vec4 sum=vec4(0.);
    float total=0.;
    for(int y=0;y<2;y++)for(int x=0;x<2;x++){
      vec4 tap=texelFetch(history,clamp(origin+ivec2(x,y),ivec2(0),edge),0);
      float weight=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
      weight*=1.-smoothstep(.5,2.,abs(tap.a-z)/tolerance);
      total+=weight;
      sum+=tap*weight;
    }
    return total>.075?sum/total:vec4(0.,0.,0.,-1.);
  }
  void main(){
    float d=texture2D(depth,uv0).r;
    float z=cameraDepth(d);
    vec3 now=grounded(present(),z);
    gl_FragColor=vec4(now,z);
    if(!useHistory)return;
    vec3 stepBack=velocity(z);
    vec2 uv=uv0+stepBack.xy;
    if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return;
    float tolerance=max(.027,.005*stepBack.z);
    vec4 old=all(equal(stepBack.xy,vec2(0.)))?texelFetch(history,ivec2(gl_FragCoord.xy),0):
      surfaceHistory(uv,stepBack.z,tolerance);
    float error=abs(old.a-stepBack.z);
    if(error>tolerance*2.)return;
    vec3 center=channels(now),past=channels(old.rgb);
    // Suppress trails from foam, bright sparks and other transparent
    // motion that never wrote a depth or a velocity sample.
    float change=abs(center.x-past.x)/(.055+max(center.x,past.x));
    if(change>=.87)return;
    float trust=(1.-smoothstep(tolerance*.35,tolerance*2.,error))*(1.-smoothstep(.26,.87,change));
    float speed=length(stepBack.xy/texel);
    float blend=mix(.82,.43,smoothstep(.15,8.,speed))*trust;
    // The clipping bounds always include the current colour and this
    // margin. No need to fetch four neighbours inside that interval.
    const vec3 margin=vec3(.003,.002,.002);
    if(all(lessThanEqual(abs(past-center),margin))){
      gl_FragColor.rgb=mix(now,old.rgb,blend);
      return;
    }
    vec2 at=uv0+jitter;
    vec3 a=channels(texture2D(beauty,at+vec2(texel.x,0.)).rgb);
    vec3 b=channels(texture2D(beauty,at-vec2(texel.x,0.)).rgb);
    vec3 c=channels(texture2D(beauty,at+vec2(0.,texel.y)).rgb);
    vec3 e=channels(texture2D(beauty,at-vec2(0.,texel.y)).rgb);
    vec3 lo=min(center,min(min(a,b),min(c,e)));
    vec3 hi=max(center,max(max(a,b),max(c,e)));
    vec3 middle=.5*(lo+hi),halfSpan=.5*(hi-lo)+margin;
    vec3 offset=past-middle;
    vec3 dist=abs(offset)/halfSpan;
    vec3 safe=middle+offset/max(1.,max(dist.x,max(dist.y,dist.z)));
    gl_FragColor.rgb=max(vec3(0.),mix(now,rgb(safe),blend));
  }`

export const motionBlur=/*glsl*/`
  uniform float shutter;
  ${reproject}
  vec3 expose(vec3 center,float z){
    if(shutter<=0.)return center;
    vec2 span=velocity(z).xy/texel*shutter;
    float pixels=length(span);
    if(pixels<.52)return center;
    #ifdef ORTHO_FIELD
      // The tracking camera can sweep the whole board past a fixed HUD.
      // Keep even the thinnest reins legible through that initial pan.
      float radius=clamp(.00135/texel.y,.86,1.8);
    #else
      float radius=clamp(.0037/texel.y,2.,5.);
    #endif
    span*=texel*min(.5,radius/pixels);
    vec3 total=center*1.35;
    float weight=1.35;
    for(int i=-3;i<=3;i++){
      if(i==0)continue;
      vec2 uv=uv0+span*(float(i)/3.);
      // The resolved HDR texture stores linear camera distance in alpha.
      // Keep distant water out of a moving rider and out of the bridge rail.
      vec4 tap=texture2D(beauty,uv);
      float gap=abs(tap.a-z)/max(.039,z*.016);
      float w=(1.-smoothstep(.4,2.,gap))*(1.-.094*abs(float(i)));
      total+=tap.rgb*w;
      weight+=w;
    }
    return mix(center,total/weight,smoothstep(.52,1.74,pixels));
  }`

// The camera used for picking and labels is always unjittered outside the
// beauty pass. Camera cuts, weather changes and timeline seeks start afresh.
export class Temporal {
  constructor(uniforms){
    this.u=uniforms
    Object.assign(uniforms,{
      history:{value:null},useHistory:{value:false},velocities:{value:null},hasMotion:{value:false},
      lastCamera:{value:new T.Matrix4()},reprojection:{value:new T.Matrix4()},stationary:{value:false},
      shutter:{value:0},jitter:{value:new T.Vector2()},
    })
    this.motion=new Velocity(uniforms)
    const target=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
    this.read=target()
    this.write=target()
    this.projection=new T.Matrix4()
    this.current=new T.Matrix4()
    this.origin=new T.Vector3()
    this.heading=new T.Quaternion()
    this.index=0
  }

  begin(view,camera,width,height,still){
    const u=this.u,d=view.director??view,clip=d.replay??d.flight
    const weather=view.options?.weather,fov=camera.fov??0
    const time=d.flight?.time??view.sceneryTime
    const dt=time-this.time
    const shot=d.active?d.shot:-1
    const valid=!still&&dt>0&&dt<.16&&this.battle===view.b&&this.camera===camera&&
      this.shot===shot&&this.clip===clip&&this.weather===weather&&
      this.level===view.renderLevel&&this.read.width===width&&this.read.height===height&&
      Math.abs(this.phase-d.phase)<.14&&Math.abs(camera.quaternion.dot(this.heading))>.98&&
      Math.abs(fov-this.fov)<4&&camera.position.distanceToSquared(this.origin)<6.25
    this.battle=view.b
    this.time=still?undefined:time
    this.phase=d.phase
    this.camera=camera
    this.shot=shot
    this.level=view.renderLevel
    this.clip=clip
    this.fov=fov
    this.weather=weather
    this.origin.copy(camera.position)
    this.heading.copy(camera.quaternion)
    u.useHistory.value=valid
    // Replays can run over a paused battle. The photo flag is meaningful
    // only while the gallery is actually open.
    const playing=clip?!clip.paused:!view.b.paused&&!(d.active&&d.photo)
    const blur=valid&&!reduced?.matches&&playing
    const exposure=camera.isOrthographicCamera?.004:.011
    u.shutter.value=blur?Math.min(.78,exposure/dt):0
    const offset=u.jitter.value.set(0,0)
    if(valid){
      const [x,y]=samples[this.index++%samples.length]
      offset.set(x/(16*width),y/(16*height))
    }else this.index=0
    camera.userData.stableProjection=this.projection.copy(camera.projectionMatrix)
    const projection=camera.projectionMatrix.elements
    if(camera.isOrthographicCamera){
      projection[12]+=2*offset.x
      projection[13]+=2*offset.y
    }else{
      projection[8]-=2*offset.x
      projection[9]-=2*offset.y
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    this.write.setSize(width,height)
  }

  accumulate(film,camera){
    const {view}=film,u=this.u,{width,height}=this.write
    this.current.multiplyMatrices(this.projection,camera.matrixWorldInverse)
    u.stationary.value=this.current.equals(u.lastCamera.value)
    u.reprojection.value.multiplyMatrices(u.lastCamera.value,u.unproject.value)
    const texture=this.motion.render(view,camera,width,height,u.useHistory.value)
    u.velocities.value=texture
    u.hasMotion.value=!!texture
    u.history.value=u.useHistory.value?this.read.texture:null
    film.pass(film.resolve,this.write)
    u.beauty.value=this.write.texture
    u.lastCamera.value.copy(this.current)
    const temp=this.read
    this.read=this.write
    this.write=temp
  }

  end(camera){
    camera.projectionMatrix.copy(this.projection)
    camera.projectionMatrixInverse.copy(this.projection).invert()
    delete camera.userData.stableProjection
  }

  reset(){
    this.camera=this.time=this.clip=this.battle=null
    this.u.jitter.value.set(0,0)
    this.u.shutter.value=0
    this.u.useHistory.value=this.u.hasMotion.value=false
    this.u.velocities.value=this.u.history.value=null
  }

  dispose(){
    this.reset()
    this.motion.dispose()
    this.read.dispose()
    this.write.dispose()
  }
}
