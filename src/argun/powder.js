import * as T from 'three'
import {paint} from './surfaces.js'

// A single premultiplied batch carries both obscuring smoke and additive
// glints. All coordinates are in the scene, behind the same depth test as
// the musket, the rider and the planks of the bridge.
export const smoke=0,flash=1,streak=2,soil=3,powder=4
const vertexShader=/*glsl*/`
  uniform vec3 sunlight;
  attribute vec4 origin,tip,params;
  varying vec2 coord;
  varying vec4 style;
  varying vec3 sun;
  varying float kind,heat,edge;
  void main(){
    style=params;
    kind=tip.w;
    coord=2.*position.xy;
    sun=mat3(viewMatrix)*sunlight;
    heat=tip.z;
    edge=1.;
    vec4 base=modelViewMatrix*vec4(origin.xyz,1.);
    if(abs(kind-2.)<.5){
      vec4 end=modelViewMatrix*vec4(tip.xyz,1.);
      vec2 axis=end.xy-base.xy;
      vec2 crosswise=vec2(-axis.y,axis.x)/max(.0001,length(axis));
      base=mix(base,end,uv.y);
      base.xy+=crosswise*coord.x*origin.w*(.2+.8*uv.y);
    }else if(abs(kind-1.)<.5 && style.z<0.){
      // A muzzle flash carries the bore axis in tip.xyz. Foreshorten it
      // when looking down the barrel, leaving a round core on axis.
      vec2 projected=(mat3(viewMatrix)*tip.xyz).xy;
      float span=length(projected);
      vec2 axis=span>.0001?projected/span:vec2(0.,1.);
      vec2 across=vec2(axis.y,-axis.x);
      float lengthwise=coord.y+span*(.55-style.z*uv.y);
      float crosswise=coord.x*(1.-.72*span*uv.y);
      base.xy+=(axis*lengthwise+across*crosswise)*origin.w;
    }else{
      // A low puff spreads along the ground. Fade its bottom into the
      // surface rather than slicing a hard line across a moving cloud.
      float aspect=mix(tip.y,1.,abs(viewMatrix[1].z));
      vec2 move=coord*vec2(1.,aspect)*origin.w;
      edge=(origin.y-tip.x+dot(move,viewMatrix[1].xy))/max(.05,origin.w);
      base.xy+=move;
    }
    gl_Position=projectionMatrix*base;
  }
`
const fragmentShader=/*glsl*/`
  uniform sampler2D flecks;
  uniform float dusk;
  uniform vec2 climate;
  varying vec4 style;
  varying vec2 coord;
  varying vec3 sun;
  varying float kind,heat,edge;
  void main(){
    float age=style.x,opacity=style.y,mixIn=style.z,seed=style.w;
    float alpha=.0,weight=opacity;
    vec3 light;
    if(abs(kind-2.)<.5){
      float strand=1.-abs(coord.x);
      float head=smoothstep(-1.,.47,coord.y)*(1.-smoothstep(.75,1.,coord.y));
      light=mix(vec3(1.,.164,.012),vec3(1.,.933,.71),mixIn);
      if(mixIn<0.)light=vec3(.62,.85,1.);
      weight*=head*strand*strand;
    }else{
      float d=length(coord);
      if(d>1.||edge<0.)discard;
      vec2 p=coord*vec2(.124,.109)+vec2(seed,-age*.109);
      vec3 drift=texture2D(flecks,p).rgb-.5;
      vec3 detail=texture2D(flecks,p*2.35+.091*drift.rg+vec2(age*.06,0.)).rgb-.5;
      float cloud=.91-d+drift.r*.53+drift.g*.28+detail.g*.165;
      float veil=1.-smoothstep(.72,1.,d);
      if(abs(kind-1.)<.5){
        float radiance=pow(max(0.,1.-d),3.);
        float core=smoothstep(.54,.91,cloud-.19*age);
        float flame=smoothstep(.18,.67,cloud)*veil;
        vec3 ember=vec3(1.,.163,.006);
        light=ember*(1.63*flame+.58*radiance)+vec3(1.,.794,.32)*core*2.;
      }else{
        // Spherical lobes catch the same key as the mountains. A cooler
        // underside and a narrow sunlit rim accent the rolling edges.
        vec3 facet=vec3(coord,sqrt(max(.0,1.-d*d)));
        float key=dot(sun,facet);
        float face=.42+.35*key+.26*coord.y+.89*drift.r+.36*detail.r+.19*detail.g;
        float shine=smoothstep(.08,.99,face);
        float rim=smoothstep(.05,.46,cloud)*(1.-smoothstep(.21,.6,cloud));
        vec3 shade=mix(vec3(.021,.017,.024),vec3(.242,.231,.225),mixIn);
        vec3 lit=mix(vec3(.48,.43,.383),vec3(.962,.878,.742),mixIn);
        if(abs(kind-3.)<.5){
          shade=vec3(.204,.121,.078);
          lit=vec3(.947,.648,.341);
        }else if(kind>3.5){
          shade=vec3(.235,.332,.437);
          lit=vec3(.973,1.,1.);
        }
        vec3 pigment=mix(shade,lit,shine);
        pigment+=vec3(.56,.37,.153)*rim*max(.0,key+.37);
        pigment*=mix(vec3(1.),vec3(.37,.424,.589),dusk);
        pigment*=mix(vec3(1.),vec3(.61,.712,.79),climate.x);
        pigment+=heat*vec3(1.,.291,.023)*(.71-.5*coord.y+.33*detail.r);
        alpha=opacity*veil*smoothstep(.018,.68,cloud)*smoothstep(.0,.215,edge);
        light=pigment;
        weight=alpha;
      }
    }
    gl_FragColor=vec4(max(vec3(.0),light),alpha);
    #include <colorspace_fragment>
    // The light preset draws directly to sRGB. Premultiply after conversion
    // so the translucent edges of a cloud stay dark on that path too.
    gl_FragColor.rgb*=weight;
  }
`

export function particles(limit=896){
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.instanceCount=0
  for(const name of ['origin','tip','params']){
    const attr=new T.InstancedBufferAttribute(new Float32Array(limit*4),4)
    geo.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
  }
  const material=new T.ShaderMaterial({
    uniforms:{flecks:paint.field,dusk:paint.sunHeight,sunlight:paint.mountainKey,climate:paint.climate},
    vertexShader,fragmentShader,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  })
  const mesh=new T.Mesh(geo,material)
  // Campaign and village combat share one layout and the same hard cap.
  const {origin,tip,params}=geo.attributes
  mesh.put=(kind,x,y,z,r,life,power,warm,salt,u=-8,v=1,w=0)=>{
    if(power<=.001||geo.instanceCount>=origin.count)return
    const i=geo.instanceCount++
    origin.setXYZW(i,x,y,z,r)
    tip.setXYZW(i,u,v,w,kind)
    params.setXYZW(i,life,power,warm,salt)
  }
  mesh.frustumCulled=false
  mesh.renderOrder=2
  return mesh
}
