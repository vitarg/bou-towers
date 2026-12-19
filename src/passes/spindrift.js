import * as T from 'three'
import {paint} from '../argun/surfaces.js'

// A short ballistic flight for the drops and a longer wind-borne flight
// for the spray. All impacts share a clock with the river and freeze with it.
export function spindrift(scene,seconds,hits,lips) {
  let seed=341729
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pos=[],jets=[],seeds=[]
  for(const [x,y,z,r] of hits) {
    for(let i=0;i<176;i++) {
      const mist=i%6===0
      const a=rand()*Math.PI,drift=.34+rand()*1.28
      const h=mist?1.86+rand()*2.9:1.04+rand()*2.42
      const size=mist?.36+rand()*.94:.006+rand()**3*.043
      pos.push(x+(2*rand()-1)*r,y+.03,z+(rand()-.36)*r)
      jets.push(drift*Math.cos(a),h,drift*Math.sin(a),size)
      seeds.push(rand(),rand(),0)
    }
  }
  // Jets leaving each shelf stretch along the direction of fall. Smaller
  // streams break up completely, while the central sheet remains continuous.
  for(const {x,y,z,wide,dx,dz,flight,spread} of lips){
    const small=wide<.28
    const n=small?116:210
    for(let i=0;i<n;i++){
      const u=(rand()*2-1),side=u*wide
      const end=u*spread+(rand()-.5)*(small?.26:.63)
      const width=(small?.007:.011)+rand()**2*(small?.027:.05)
      const forward=(rand()-.39)*(small?.29:.88)+.06
      pos.push(x+side,y+rand()*.077,z-.11*side*side+.19*rand()-.04)
      jets.push((dx+end-side)/flight,rand()*.65-.23,(dz+forward)/flight,width)
      seeds.push(rand(),rand(),flight)
    }
  }
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.setAttribute('source',new T.InstancedBufferAttribute(new Float32Array(pos),3))
  geo.setAttribute('jet',new T.InstancedBufferAttribute(new Float32Array(jets),4))
  geo.setAttribute('identity',new T.InstancedBufferAttribute(new Float32Array(seeds),3))
  geo.instanceCount=pos.length/3
  const mat=new T.ShaderMaterial({
    uniforms:{seconds,field:paint.field,climate:paint.climate,twilight:paint.sunHeight},
    depthWrite:false,transparent:true,
    vertexShader:`
      uniform float seconds;
      uniform vec2 climate;
      attribute vec3 source;
      attribute vec4 jet;
      attribute vec3 identity;
      varying vec2 brush;
      varying vec3 data;
      void main(){
        float mist=step(.24,jet.w);
        float flight=step(.01,identity.z);
        float period=flight>.5?identity.z:mix(jet.y/4.905,.82+identity.x*1.41,mist);
        float age=fract(seconds/period+identity.y);
        float life=1.-age;
        float t=age*period;
        vec3 p=source+t*(jet.xyz-vec3(0.,4.905*t,0.));
        if(mist>.5){
          vec3 wind=vec3(.18+climate.x*.22,.0,.14);
          p=source+vec3(.57*jet.x*age,.29*jet.y*(1.-life*life),.48*age*jet.z)+t*wind;
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float d=jet.w*(1.+mist*age*.91);
        if(flight>.5){
          vec2 speed=(mat3(modelViewMatrix)*(jet.xyz-vec3(0.,9.81*t,0.))).xy;
          vec2 along=normalize(speed+vec2(.001));
          vec2 side=vec2(along.y,-along.x);
          mv.xy+=d*(side*position.x+along*position.y*(1.14+age*(1.71+3.74*identity.x)));
        }else mv.xy+=d*position.xy;
        brush=uv*2.-1.;
        data=vec3(age,mist+2.*flight,identity.x);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 brush;
      varying vec3 data;
      uniform float twilight;
      uniform sampler2D field;
      void main(){
        float r=dot(brush,brush);
        if(r>=1.)discard;
        float age=data.x;
        float fade=smoothstep(.0,.13,age)*(1.-smoothstep(.31,1.,age));
        float a=(1.-smoothstep(.06,1.,r))*.82;
        vec3 water=vec3(1.,1.32,1.35);
        if(data.y>1.5){
          fade=smoothstep(.0,.13,age)*(1.-smoothstep(.76,1.,age));
          a=(1.-smoothstep(.0,1.01,r))*(.26+.49*data.z);
          water=mix(vec3(.11,.38,.48),vec3(.83,.98,1.),.3+.64*data.z);
        }else if(data.y>.5){
          vec3 grain=texture2D(field,.117*brush+vec2(data.z,age*.13)).rgb-.5;
          a=(1.-smoothstep(.0,1.04,r))*clamp(.114+.38*grain.r+.17*grain.g+.14*grain.b,.0,.34);
          water=vec3(.45,.71,.83);
        }
        gl_FragColor=vec4(water*(1.-.61*twilight),a*fade);
        #include <colorspace_fragment>
      }`,
  })
  const drift=new T.Mesh(geo,mat)
  drift.name='spindrift'
  drift.frustumCulled=false
  scene.add(drift)
}
