import * as T from 'three'
import {WaterGrid} from '../argun/water-grid.js'
import {blend} from '../terrain.js'
import {paint} from '../argun/surfaces.js'
import {spindrift} from './spindrift.js'
import {lake} from './lake.js'
import {elevation} from './basin.js'

const {cos,sin,sqrt,max}=Math

// A ribbon follows a ballistic arc. The longitudinal coordinate is flight
// time, so little white streaks stretch as they accelerate over the edge.
function sheets(clock){
  return new T.ShaderMaterial({
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),field:paint.field,sunHeight:paint.sunHeight,climate:paint.climate,
      seconds:clock,mountainKey:paint.mountainKey},
    side:T.DoubleSide,vertexColors:true,fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      uniform float seconds;
      varying vec3 sheet;
      varying vec3 world;
      void main(){
        sheet=color;
        float fall=clamp(color.y,0.,1.);
        float t=color.y*fract(color.z)*2.-seconds;
        float salt=color.z*1.67;
        vec3 p=position;
        float warp=sin(21.*color.x+2.7*salt);
        float speed=sin(18.*t+warp*.74+salt);
        float pulse=sin(9.3*t+7.61*color.x+salt);
        p.x+=(.035*speed+.044*pulse+.019*warp)*fall;
        p.z+=(.025+.074*fall)*sin(11.*t+.82*sin(13.*color.x+salt)+salt);
        p.z+=fall*.044*warp*speed;
        p.y+=.031*cos(13.*t+color.x*4.+salt);
        world=p;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 sheet;
      varying vec3 world;
      uniform float seconds,sunHeight;
      uniform vec2 climate;
      uniform vec3 mountainKey;
      uniform sampler2D field;

      void main(){
        float u=sheet.x,t=sheet.y;
        float id=floor(sheet.z);
        float flight=fract(sheet.z)*2.;
        float fall=smoothstep(.026,.977,t);
        vec2 flow=vec2(u+.028*sin(t*16.+id+seconds*4.4)+.023*sin(t*11.+id*1.83),t*flight-seconds);
        vec3 drift=texture2D(field,flow*vec2(.31,.47)+id*.821).rgb-.5;
        flow.x+=(.084+.33*fall)*drift.r+.12*drift.g;
        flow.y+=.12*drift.g+.044*drift.b;
        vec3 folded=texture2D(field,vec2(.13*u,.067*t)+id*.098).rgb-.5;
        vec3 inside=texture2D(field,flow*vec2(.51,.42)+id*.157).rgb-.5;
        vec3 rope=texture2D(field,flow*vec2(2.86,.94)+vec2(.07*inside.r+.28*folded.r,id*.311)).rgb-.5;
        vec3 spray=texture2D(field,flow*vec2(1.36,2.93)+.21*inside.rg+.31*rope.rg).rgb-.5;
        // The edges shred and entrain air on the way down. Surface noise
        // advances with the water rather than sliding across a static sheet.
        vec3 froth=texture2D(field,vec2(.81*world.x,flow.y*1.78)+.16*spray.rg+.26*inside.rg).rgb-.5;
        float seam=rope.r+.94*inside.r+.54*rope.g+.49*spray.g+.76*drift.r;
        float edge=abs(u)+.14*inside.r+.21*rope.r+.29*spray.g*fall;
        float torn=smoothstep(.59,1.05,edge);
        vec3 facet=normalize(cross(dFdx(world),dFdy(world)));
        float pulse=sin(5.*t*flight-seconds*5.+id*4.3);
        float air=smoothstep(.12,1.,t+.4*froth.r+.2*spray.r);
        float impact=smoothstep(.73,1.02,t+.17*spray.g+.18*froth.r);
        float slit=edge+.47*spray.g+.39*fall*rope.r-.066*pulse+.39*fall*drift.r;
        float ragged=seam+.69*spray.b*fall+.72*froth.g*air;
        if(slit>1.||ragged<-.65+.84*torn+.16*air+.44*impact)discard;
        float foam=smoothstep(-.28,.34,seam+fall*.23+.48*spray.r);
        float curtain=smoothstep(-.27,.25,inside.r+folded.r*.82+.043);
        float threads=smoothstep(-.15,.42,rope.r+.76*rope.g+spray.g*.37)*curtain;
        float rim=smoothstep(.62,1.,edge);
        float bank=smoothstep(-.18,.31,t);
        vec3 aqua=mix(vec3(.002,.069,.101),vec3(.018,.274,.32),curtain);
        vec3 milk=mix(vec3(.19,.48,.59),vec3(.81,1.,1.02),.3+.68*curtain);
        vec3 wet=mix(aqua,milk,min(1.,foam*(.16+.68*bank)+.23*fall+.09*rim));
        wet+=vec3(.71,.85,.96)*threads*(.34+.31*foam);
        float grain=.98+.25*inside.g+.47*spray.g+.42*spray.b*fall+.53*drift.g;
        float toward=clamp(dot(facet,normalize(vec3(mountainKey.x,.46,.49))),0.,1.);
        float warm=.23*toward*(1.-climate.x*.64)*(1.-sunHeight);
        float cool=.78-.16*climate.x-.12*climate.y;
        wet=wet*grain*cool*(.47+.19*toward+.09*rim)+vec3(.58,.41,.26)*warm*foam;
        float bubble=smoothstep(.21,.57,spray.g+.56*spray.b+.097*fall);
        float crest=smoothstep(.11,.33,foam*.21+rope.g*.49+spray.g*.57);
        float rolling=smoothstep(-.21,.36,.83*froth.r+.66*froth.g+.29*froth.b+.42*spray.r+.7*impact);
        vec3 white=mix(vec3(.038,.114,.146),vec3(.218,.354,.412),rolling);
        wet=mix(wet,white*(1.+.39*froth.g+.62*froth.b),air*(.19+.23*rolling+.26*impact));
        wet+=vec3(.51,.68,.72)*bubble*fall;
        wet+=vec3(.13,.25,.27)*crest*(.21+.53*fall);
        wet*=mix(vec3(1.),vec3(.32,.44,.58),sunHeight);
        gl_FragColor=vec4(wet,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

export function cascade(scene,waterY,riverTime,wake){
  const flow=1.14
  const veil=new WaterGrid()
  const hits=[],mist=[],lips=[]
  let index=0
  function pour(x,y,z,r,dx,level,dz,end,stream='cascade'){
    const from=y*elevation+.15, to=level>0?level*elevation+.14:waterY
    const fall=from-to
    const flight=sqrt(2*fall/9.81)
    const phase=++index+flight*.5
    const wide=r*flow
    lips.push({x,y:from,z,wide,dx,dz,flight,spread:end*flow})
    if(stream==='spray')return
    const n=max(3,Math.ceil(wide*41))
    const point=veil.strip(n+1)
    for(let i=-6;i<=21;i++)for(let k=0;k<=n;k++){
      const t=i/20,u=2*k/n-1
      const scale=blend(wide,end*flow,max(0,t)**2)
      const px=x+scale*u+dx*t+.061*sin(7*t+index+3*u)*t
      const inset=.06*cos(8*u+index)+.019*sin(21*u+index)
      const lip=inset*(1.-.84*max(0,t))
      const py=from+lip-fall*(.085*t+.915*max(0,t)**2)
      const curl=.19*sin(4*u+index)+.13*sin(12*u+index+2*t)
      const pz=z+dz*t+inset+.039*sin(21*u+index+4.5*t)+t*curl-.26*wide*u*u
      point(px,py,pz,u,t,phase)
    }
    if(stream!=='cascade')return
    if(to<0)hits.push([x+dx,z+dz,end*flow*.88])
    mist.push([x+dx,to,z+dz,end*flow])
  }

  pour(-2.05,6.17,-12.79,.47,-.72,4.27,1.99,.56)
  pour(-2.75,4.27,-10.34,.545,-.07,0,1.97,.78)
  pour(-1.99,4.27,-10.47,.31,1.07,2.03,.72,.44)
  pour(-.74,2.03,-9.5,.4,.19,0,1.29,.56)
  pour(-3.27,4.27,-10.32,.127,-.54,1.2,.92,.16,'spray')
  pour(-3.8,1.2,-9.13,.14,-.27,0,.68,.23,'spray')
  pour(-3.13,4.27,-10.3,.19,-.54,0,2.04,.235,'ribbon')
  pour(-2.19,4.27,-10.24,.101,.22,1.43,.82,.078,'spray')
  pour(-.29,2.03,-9.45,.071,.32,0,1.04,.103,'spray')
  pour(-1.14,2.03,-9.57,.14,-.27,0,1.11,.115,'spray')
  pour(-2.57,6.17,-12.84,.113,-.66,4.27,1.92,.094,'spray')
  veil.mesh(scene,sheets(riverTime),'falls')
  spindrift(scene,riverTime,mist,lips)
  lake(scene,waterY,riverTime,hits,wake)
  const [x,z]=hits[0]
  return new T.Vector3(x,waterY,z)
}
