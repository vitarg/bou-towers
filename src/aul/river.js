import { DataTexture, LinearFilter, Matrix4, RGFormat, Vector3, Vector4 } from 'three'
import { cells } from '../argun/rapids.js'
import { fresnelGLSL } from '../argun/reflections.js'
import { paint } from '../argun/surfaces.js'

// Bake the rocks' approximate silhouettes and wakes once, from the same
// placements as the visible bank and ford.
export function riverFlow(bank,groundY){
  const width=768,height=256
  const pixels=new Uint8Array(width*height*2)
  const shore=new DataTexture(pixels,width,height,RGFormat)
  shore.magFilter=shore.minFilter=LinearFilter
  shore.needsUpdate=true
  function rock(x,z,r,h){
    if(z+h<0||z>10||bank(x,z)>r+h)return
    const turn=Math.atan2(Math.max(0,z-5),Math.max(0,-3.7-x))
    const dx=Math.sin(turn),dz=Math.cos(turn)
    const reach=2.8*r+.09
    const reflection=h*(z>4.3?30/27:.63)
    const u=(x+10)*24,v=z*24
    const left=Math.max(0,Math.floor(u-reach*24)),right=Math.min(width,u+reach*24)
    const top=Math.max(0,Math.floor(v-reach*24)),bottom=Math.min(height,v+(reach+reflection)*24)
    for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const a=(i+.5-u)/24,b=(j+.5-v)/24,k=(j*width+i)*2
      const shade=(a/r)**2+((b-.51*reflection)/(.72*r+.55*reflection))**2
      const wake=((a*dz-b*dx)/(r+.07))**2+((a*dx+b*dz-.61*r)/(1.54*r+.08))**2
      pixels[k]=Math.max(pixels[k],255*Math.min(1,1.55-shade))
      pixels[k+1]=Math.max(pixels[k+1],255*Math.min(1,1.32-wake))
    }
  }
  const rider=new Vector4(),wheel=new Vector3(),contact=new Vector3()
  const millWall=new Vector4(),wheelLocal=new Matrix4()
  const steps=Array.from({length:5},()=>new Vector3(0,0,-10))
  const uniforms={
    seconds:paint.breeze,field:paint.field,filaments:{value:cells()},shore:{value:shore},
    rider:{value:rider},wheel:{value:wheel},contact:{value:contact},steps:{value:steps},pace:{value:0},
    millWall:{value:millWall},wheelLocal:{value:wheelLocal},wheelAngle:{value:0},
    bankImage:{value:null},bankClip:{value:new Matrix4()},bankReady:{value:false},
  }
  function hoof(distance){
    const x=rider.x+rider.z*distance,z=rider.y+rider.w*distance
    return bank(x,z)<0?groundY(x,z):-2
  }
  let last=-1,stamp=-1,index=0
  function update({hero,sites},time,rotor){
    if(time<last){
      for(const point of steps)point.z=-10
      stamp=-1
      index=0
    }
    last=time
    const mill=sites.find(s=>s.kind==='mill')
    const working=Number(mill.built&&mill.hp>0)
    if(rotor){
      // Only update the wheel and its parents. The final matrix includes
      // the easing of the paddles, the collapse tilt and the lowered axle.
      rotor.updateWorldMatrix(true,false)
      wheel.setFromMatrixPosition(rotor.matrixWorld)
      wheel.set(wheel.x,wheel.z,working)
      wheelLocal.copy(rotor.matrixWorld).invert()
      uniforms.wheelAngle.value=rotor.rotation.z
    }else{
      wheel.set(mill.x-.16,mill.z+1.13,working)
      uniforms.wheelAngle.value=working*.98*time
      wheelLocal.makeRotationZ(uniforms.wheelAngle.value).setPosition(wheel.x,.44,wheel.y).invert()
    }
    millWall.set(mill.x,rotor?.parent?.matrixWorld.elements[13]??0,mill.z,rotor?.userData.wallHeight??1.43*working)
    const {x,z,yaw,speed}=hero
    const wet=x< -4&&bank(x,z)<.52
    rider.set(x,z,Math.sin(yaw),Math.cos(yaw))
    contact.set(wet?hoof(.43):-2,wet?hoof(-.43):-2,groundY(wheel.x,wheel.y))
    uniforms.pace.value=wet?Math.min(1,speed/4):0
    if(wet&&speed>.1&&time-stamp>=(speed>4?.18:.26)){
      stamp=time
      const side=index%2?.15:-.15
      steps[index].set(x+side*rider.w,z-side*rider.z,time)
      index=(index+1)%steps.length
    }
  }
  return {rock,update,uniforms}
}

export const riverGLSL=/*glsl*/`
  ${fresnelGLSL}
  uniform float seconds,pace;
  uniform vec4 rider;
  uniform vec4 millWall;
  uniform mat4 wheelLocal;
  uniform float wheelAngle;
  uniform bool bankReady;
  uniform sampler2D bankImage;
  uniform mat4 bankClip;
  uniform vec3 wheel,steps[5];
  uniform sampler2D field,filaments,shore;
  varying vec3 channel;

  // Intersect the reflected view with three soft cross-sections of the
  // mount and rider, in saddle space. Only the small ford needs this.
  float section(vec2 q){
    return 1.-smoothstep(.59,1.36,dot(q,q));
  }
  vec3 fordReflection(vec3 water,vec2 p,vec3 reflected,float fresnel){
    mat2 local=mat2(rider.z,rider.w,rider.w,-rider.z);
    vec2 foot=local*(p-rider.xy);
    vec2 ray=local*reflected.xz/max(.32,reflected.y);
    float back=section((foot+.78*ray)/vec2(.73,.38));
    float neck=section((foot+1.12*ray-vec2(.71,0.))/vec2(.35,.22));
    float cloak=section((foot+1.36*ray+vec2(.19,0.))/vec2(.49,.44));
    float coat=max(back,neck);
    vec3 image=mix(vec3(.018,.021,.039),vec3(.48,.39,.26),coat);
    return mix(water,image,max(coat,cloak)*min(.44,.16+fresnel));
  }

  // Fold each polygonal rim into one of ten sectors in wheel space.
  // The actual boards, paddles and axle are sized in buildings.waterwheel.
  vec2 millBoards(vec2 hit){
    const float sector=${Math.PI/5};
    float a=mod(atan(hit.x,hit.y+.00001)+.5*sector,sector)-.5*sector;
    vec2 board=length(hit)*vec2(abs(sin(a)),cos(a));
    float rim=1.-smoothstep(.036,.064,abs(board.y-.54));
    float blade=(1.-smoothstep(.017,.041,board.x))*(1.-smoothstep(.674,.706,board.y));
    float hub=1.-smoothstep(.092,.13,length(hit));
    float edge=1.-smoothstep(.006,.032,abs(board.y-.56));
    return vec2(max(hub,max(rim,blade)),(.29+.46*blade+.62*edge)*(1.-.86*hub));
  }
  vec3 millReflection(vec3 water,vec3 point,vec3 ray,float fresnel){
    if(ray.z>=-.05||ray.y<=0.)return water;
    float gloss=min(.62,.31+3.*fresnel);
    // The front of the mill is .84 times the depth of the masonry
    // module. The clipping plane moves while walls rise or crumble.
    vec3 base=point-millWall.xyz;
    vec2 wall=base.xy+ray.xy*((.695-base.z)/ray.z);
    float h=min(millWall.w,1.43);
    float stone=(1.-smoothstep(.79,.85,abs(wall.x)))*(1.-smoothstep(h-.04,h+.02,wall.y));
    if(h>0.&&stone>0.){
      float door=(1.-smoothstep(.19,.27,abs(wall.x-.37)))*(1.-smoothstep(.84,.92,wall.y));
      float pane=1.-smoothstep(.15,.21,max(abs(wall.x+.37),abs(wall.y-.66)));
      float wood=max(door,pane);
      vec3 facade=mix(vec3(.107,.081,.052),vec3(.024,.014,.009),wood);
      facade+=vec3(.24,.17,.082)*smoothstep(1.19,1.24,wall.y);
      water=mix(water,mix(water*.38,facade,gloss),stone);
    }
    // Trace both sides of the wheel from the waterline. The nearest
    // intersection covers the more distant boards or the mill behind it.
    vec3 origin=(wheelLocal*vec4(point,1.)).xyz;
    vec3 dir=mat3(wheelLocal)*ray;
    if(dir.z>=-.035)return water;
    for(int i=0;i<2;i++){
      float distanceToRim=((i==0?-.16:.16)-origin.z)/dir.z;
      if(distanceToRim<0.)continue;
      vec2 hit=origin.xy+distanceToRim*dir.xy;
      if(dot(hit,hit)>.51)continue;
      vec2 boards=millBoards(hit);
      vec3 oak=vec3(.38,.132,.036)*boards.y*(i==0?.51:1.);
      water=mix(water,mix(water*.21,oak,gloss),boards.x);
    }
    return water;
  }
`

export const currentGLSL=/*glsl*/`
  float cover=channel.x;
  vec4 bankLight=vec4(0.);
  if(cover>0.){
    vec2 p=grainPoint.xz;
    float turn=clamp(channel.y/3.3,0.,.5*PI);
    vec2 along=vec2(sin(turn),cos(turn));
    vec2 across=vec2(along.y,-along.x);
    float pond=smoothstep(3.,6.,channel.y);
    float ford=1.-smoothstep(.55,1.32,abs(channel.y));
    vec2 shoreUV=(p+vec2(10.,0.))*vec2(24./768.,24./256.);
    vec2 stone=texture2D(shore,shoreUV).rg;
    float u=channel.z;
    float edge=smoothstep(.72,1.23,abs(u));
    // Advect both scales along the bend. The eddy behind the paddles
    // twists the foam out into the millpond once per passing blade.
    vec2 flow=vec2(u,channel.y-.96*seconds);
    vec3 swell=texture2D(field,flow*vec2(.24,.092)).rgb-.5;
    vec3 curl=texture2D(field,vec2(u+.16*swell.r,channel.y-.79*seconds)*vec2(.47,.25)).rgb-.5;
    vec2 eddy=vec2(.29*swell.r+.11*curl.g,.44*swell.g+.29*curl.r);
    float churn=0.;
    if(wheel.z>0.&&abs(p.x-wheel.x)<2.6){
      vec2 d=(p-wheel.xy-vec2(.54,.36))*vec2(.74,1.);
      float radius=length(d+.56*eddy);
      float angle=3.4*(1.-smoothstep(.0,.86,radius));
      float blade=.5+.5*cos(wheelAngle*10.-radius*13.);
      eddy+=mat2(cos(angle)-1.,sin(angle),-sin(angle),cos(angle)-1.)*vec2(-d.y,d.x);
      float broken=smoothstep(-.24,.19,.3*d.x-.46*d.y+swell.r+.74*curl.g);
      churn=(1.-smoothstep(.06,.89,radius))*(.46+.33*blade+.55*broken);
      churn+=.62*broken*(1.-smoothstep(.03,.17,abs(radius-.5+.13*blade)));
    }
    vec2 wave=flow+eddy;
    wave.x+=stone.g*(.1+.26*curl.r);
    vec4 lace=texture2D(filaments,wave*vec2(.59,.33));
    vec4 fizz=texture2D(filaments,mat2(.8,.6,-.6,.8)*(flow+.52*eddy+vec2(.0,.16*seconds))*.92);
    vec3 grain=texture2D(field,wave*vec2(.48,.65)+lace.ba*.06).rgb-.5;
    float crest=smoothstep(.27,.75,.49*lace.r+.54*fizz.r+.53*grain.g+.43*curl.r);
    float wash=smoothstep(.16,.83,.83*stone.g+.24*edge+.7*curl.g+.43*swell.r+.45*grain.r);
    if(channel.y< -1.2){
      vec2 impact=vec2(u+.34*curl.r,channel.y+2.64+.47*swell.r);
      float chute=length(impact*vec2(1.39,.94));
      float spray=length(vec2(abs(impact.x)-.56,impact.y+.43-.34*impact.x));
      wash=max(wash,1.-smoothstep(.15,.71,min(chute,spray*1.28)));
    }
    float calm=pond*(1.-edge)*smoothstep(-.23,.17,.12-swell.r+.39*curl.r);
    float foam=wash*(.18+.45*lace.r+.57*crest+.4*fizz.r)*(1.-.56*ford)+crest*(.25-.18*calm);
    foam+=churn*(.31+.46*lace.r+.71*fizz.r+.37*grain.r);

    // A horse standing in the stream still parts the current. Its last
    // footfalls drift away from the contact points after it leaves.
    float splash=0.;
    if(channel.y<2.8){
      vec2 foot=p-rider.xy;
      vec2 hoof=abs(vec2(dot(foot,rider.zw),dot(foot,vec2(rider.w,-rider.z))))-vec2(.43,.15);
      splash=(1.-smoothstep(.025,.128,abs(length(hoof)-.143+.07*curl.g)))*(.69+.31*pace);
      for(int i=0;i<5;i++){
        float age=seconds-steps[i].z;
        if(age<.88){
          vec2 offset=p-steps[i].xy-along*(.64*age);
          float front=length(offset+.36*eddy)-.17-.77*age;
          splash+=(1.-smoothstep(.012,.11,abs(front)))*(1.-smoothstep(.08,.88,age));
        }
      }
      foam+=splash*(.58+.52*lace.r+.38*fizz.r+.42*grain.g);
    }
    foam=clamp(foam,0.,1.);
    vec2 slope=((lace.ba-.5)*.49+(fizz.ba-.5)*.31+curl.rg*.31+swell.rg*.18)
      *(1.+.21*ford-.26*pond-.34*calm+.49*stone.g+.38*churn+.47*splash);
    vec2 tilt=along*slope.y+across*slope.x;
    vec3 ripple=nonPerturbedNormal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y);
    normal=normalize(mix(normal,ripple,cover));
    roughnessFactor=mix(roughnessFactor,.15+.09*ford-.045*pond+.43*foam,cover);

    // Trace the bent eye ray to a stationary gravel bed. The deeper,
    // clearer runs absorb more of its warm colour than the shallow ford.
    float depth=clamp(.71-.51*ford-.43*edge+.28*swell.r,.08,.92);
    // Orthographic eye rays share the camera's world forward direction.
    // Use this frame's pitch for the gravel, horse and both mill surfaces.
    vec3 eyeRay=-vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
    vec3 ray=refract(eyeRay,normalize(vec3(tilt.x,1.,tilt.y)),1./1.333);
    vec2 bed=p-ray.xz*(depth/min(-.1,ray.y));
    vec4 gravel=texture2D(filaments,bed*.52);
    vec3 sand=vec3(.39,.45,.28)*(.78+.46*gravel.g-.37*gravel.r);
    vec3 water=mix(vec3(.006,.078,.112),diffuseColor.rgb,.45+.47*swell.r+.44*curl.r);
    water=mix(water,sand,exp(-depth*4.6)*(.32+.45*ford));
    water+=vec3(.046,.16,.135)*(min(lace.r,fizz.r)+.47*crest)*(1.-.67*calm);
    water=mix(water,vec3(.006,.102,.115),.46*calm);
    float rocks=texture2D(shore,shoreUV+tilt*vec2(.009,.042)).r;
    water*=max(.15,1.+.52*grain.g+.47*curl.g-.39*rocks-.21*stone.r);
    // The light from the bed travels through the same depth whether the
    // surface reflects a wall or an opening in the sky.
    // Fast water scours a deeper pool just below the wheel. The quiet
    // stretch beside the jet reflects the lit spokes against a dark bed.
    vec2 below=(p-wheel.xy-vec2(-.04,.93))*vec2(.8,1.);
    float pool=pond*(1.-edge)*(1.-smoothstep(.26,1.52,length(below)));
    float path=(depth+pool*1.04)/max(.1,-ray.y);
    vec3 transmission=exp(-vec3(2.43,1.56,1.43)*path);
    water=mix(vec3(.002,.023,.032)*(1.-.61*pool),water,transmission);
    bool atMill=pond>.9&&abs(p.x-wheel.x)<1.9;
    bool atHorse=channel.y<3.&&abs(p.x-rider.x)<2.&&abs(p.y-rider.y-1.)<2.3;
    if(bankReady||atMill||atHorse){
      // The broad slope determines the reflected silhouette. Fine chop
      // still contributes to the normal used for glints and sky lighting.
      vec2 slopeXZ=atMill?tilt*vec2(.22,.26)+vec2(.062*curl.g,.051*grain.r):.43*tilt;
      vec3 up=normalize(vec3(slopeXZ.x,1.,slopeXZ.y));
      vec3 reflected=reflect(eyeRay,up);
      float transmitted;
      float fresnel=waterFresnel(up,eyeRay,transmitted);
      if(bankReady){
        // The reflected camera has parallel rays. Any point along a flat
        // ray finds the same pixel, even on the raised lip of the ford.
        vec3 probe=grainPoint+reflected*mix(.58,1.29,depth);
        vec2 uv=.5+.5*(bankClip*vec4(probe,1.)).xy;
        if(all(lessThan(abs(uv-.5),vec2(.5)))){
          vec4 sampleLight=texture2D(bankImage,uv);
          bankLight=vec4(sampleLight.rgb*fresnel/max(.001,sampleLight.a),sampleLight.a*cover*(1.-foam));
        }
      }else if(atMill){
        // Keep the water visible through the dark timbers. Break the
        // reflection across moving crests even when the axle is still.
        float clarity=clamp(.59+.14*wheel.z+.3*swell.r-.29*crest-.2*edge,.22,.83);
        water=mix(water,millReflection(water,grainPoint,reflected,fresnel),clarity);
      }else if(atHorse)water=fordReflection(water,p,reflected,fresnel);
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(water,vec3(.71,.91,.92),foam),cover);
  }
`
