import * as T from 'three'
import {sunPath,twilight} from '../stand/horizon.js'
import {paint} from './surfaces.js'
import {windGLSL} from './wind.js'

// A pair of high decks with independent flow speeds. This is evaluated only
// where the opaque geometry left the sky clear, even under a steep camera.
export function sky(scene,stand=false) {
  const uniforms={high:{value:new T.Color()},low:{value:new T.Color()},phase:{value:0},
    field:paint.field,seconds:paint.breeze,climate:paint.climate}
  const dome=new T.Mesh(new T.SphereGeometry(195,40,28),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position + cameraPosition,1.);
      gl_Position.z=gl_Position.w;
    }`,
    fragmentShader:`varying vec3 ray;
    uniform vec3 high, low;
    uniform vec2 climate;
    uniform float phase,seconds;
    uniform sampler2D field;

    float cirrus(vec2 p){
      vec3 a=texture2D(field,p).rgb-.5;
      vec3 b=texture2D(field,p*2.08+.043*a.rg+.16).rgb-.5;
      vec3 c=texture2D(field,p*4.11+.10*b.rg+.08*a.rg+.56).rgb-.5;
      return .61*a.r+.34*b.r+.19*c.r+.09*a.g+.082*b.g;
    }
    void main(){
      vec3 d=normalize(ray);
      vec3 sun=${stand?sunPath:'normalize(vec3(mix(.13,.44,phase),.15 + .7*sin(phase*3.14159),-1.))'};
      float a=length(d-sun);
      float rim=exp(-a*4.2),dusk=smoothstep(.72,.99,phase);
      vec2 p=d.xz/max(.045,d.y+.14);
      vec2 q=p*vec2(.093,.14)-vec2(.00067*seconds,0.);
      float f=cirrus(q);
      float top=cirrus(p*vec2(.154,.101)+vec2(.54-.00048*seconds,.27)+.052*f);
      float veil=smoothstep(-.123,.173,f);
      float fleece=smoothstep(-.08,.117,top);
      float zenith=sin(phase*3.14159265);
      float blue=smoothstep(.018,.39,d.y+zenith*.079);
      vec3 c=mix(low,high,blue);
      vec3 rose=mix(vec3(.84,.403,.322),vec3(.39,.172,.34),dusk);
      c=mix(c,rose,(1.-zenith)*.39*exp(-abs(d.y-.133)*12.));
      c=mix(c,mix(vec3(1.,.945,.854),vec3(.527,.218,.193),dusk),fleece*.38);
      vec3 warm=mix(vec3(1.16,.613,.266),vec3(.93,.36,.158),dusk);
      vec3 shade=mix(vec3(.40,.357,.45),vec3(.128,.096,.221),dusk);
      warm=mix(warm,vec3(1.,.945,.849),zenith);
      shade=mix(shade,vec3(.497,.617,.718),zenith);
      float edges=1.-smoothstep(.0,.125,abs(f-.012));
      vec3 cloud=mix(warm,shade,smoothstep(.055,.327,f+blue*.12));
      cloud+=warm*(edges*.31+rim*.39);
      c=mix(c,cloud,veil*smoothstep(-.05,.076,d.y)*.87);
      c=mix(c,c*vec3(.87,.86,.968),1.-dusk);
      c+=vec3(1.,.478,.197)*(.313*rim+.49*exp(-15.*a)+.45*exp(-43.*a));
      c+=vec3(3.2,2.7,1.72)*(1.-smoothstep(.022,.0236,a))*(1.-.67*veil);
      vec3 overcast=mix(vec3(.26,.401,.56),vec3(.061,.108,.179),blue+.11*f);
      overcast+=vec3(.95,.62,.34)*(rim+exp(-37.*a))*.47;
      overcast*=.9+.81*top+.66*f;
      c=mix(c,overcast*(1.-dusk*.59),climate.x*.951);
      c=mix(c,vec3(.637,.76,.82)*(1.-dusk*.46),.22*climate.y);
      ${stand?twilight:''}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }))
  dome.frustumCulled=false
  dome.renderOrder=50
  dome.name='sky'
  scene.add(dome)
  return uniforms
}

// The wrists trail the shoulders on every stroke. The body banks as one
// piece, with the fork of the tail and the swept wing tips clear in silhouette.
export function swifts(scene){
  const pos=[],features=[],feathers=[],facets=[]
  const layout=[[-1.2,.35,1.12],[-3.63,.88,.84],[-4.7,.32,.94],[-6.0,.74,.92],
    [-7.8,-.52,1.06],[-1.96,-.44,.89],[-3.57,-1.34,.73],[-9.02,-.26,.78]]
  // Five birds shelter in the yellow trees on the left bank. They leave at
  // slightly different times as the first soldiers approach the bridge.
  const bank=[[0,.33,.92],[.13,-.25,1.05],[.31,.16,.78],[.52,-.53,.81],[.77,-.08,.96]]
  const approach={value:0}
  layout.concat(bank).forEach(([lag,lift,size],i)=>{
    function v(x,y,z,tone=1){
      const id=pos.length/3
      pos.push(x,y,z)
      features.push(lag,lift,i,size)
      feathers.push(tone)
      return id
    }
    // One uninterrupted blunt head, without markings or projecting parts.
    const top=v(.118,.019,0),low=v(.118,-.012,0)
    const back=v(.045,.042,0),belly=v(.031,-.04,0,1.34)
    const rump=v(-.092,.019,0,.81),keel=v(-.092,-.008,0),fork=v(-.123,.008,0,.6)
    for(const s of [-1,1]){
      const front=v(.118,.004,.018*s),root=v(.027,.009,.048*s),flank=v(-.092,.004,.026*s,.81)
      const outer=v(-.186,.018,.048*s,.63)
      facets.push(top,front,low,top,back,front,front,back,root,low,front,belly,belly,front,root,
        back,rump,root,root,rump,flank,belly,root,keel,root,flank,keel,
        rump,fork,flank,keel,flank,fork,flank,outer,fork)
      const wrist=v(.076,.043,.171*s,1.44),arm=v(-.057,.022,.154*s,.74)
      const sweep=v(.014,.035,.267*s,1.17),plume=v(-.071,.018,.238*s,.58)
      const tip=v(-.129,.017,.367*s,.55)
      facets.push(root,flank,arm,root,arm,wrist,wrist,arm,plume,wrist,plume,sweep,sweep,plume,tip)
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('flight',new T.Float32BufferAttribute(features,4))
  g.setAttribute('feather',new T.Float32BufferAttribute(feathers,1))
  g.setIndex(facets)
  const birds=new T.Mesh(g,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{seconds:paint.breeze,dusk:paint.sunHeight,approach},
    vertexShader:`
      attribute vec4 flight;
      attribute float feather;
      uniform float seconds,approach;
      varying float tone;

      // Curve upstream along the channel, levelling off as the flock climbs.
      vec3 upstream(float t,float spread){
        float turn=1.-exp(-.51*t);
        return vec3(-14.35+6.6*turn+.74*t+spread*(.64+t*.7),
          2.19+1.64*turn+.37*t+.21*t*t+.48*sin(3.*t)+spread,
          -8.67+3.85*turn-.12*t-.80*t*t+.6*spread);
      }
      void main(){
        float id=flight.z;
        float a=(seconds*.141+flight.x*.061+id*.002+.37);
        vec3 p=vec3(2.+sin(a)*17.,10.32+flight.y+sin(2.4*a+id*.58)*.54,-25.+8.*cos(a)+flight.y*1.11);
        vec3 dir=normalize(vec3(17.*cos(a),0.,-8.*sin(a)));
        float size=flight.w;
        float power=smoothstep(-.37,.33,sin(1.84*seconds+id*.34));
        float bank=sin(a)*.37;
        if(id>=${layout.length}.){
          float t=approach-flight.x;
          if(t<=0.||t>=7.){
            gl_Position=vec4(0.,0.,2.,1.);
            return;
          }
          p=upstream(t,flight.y);
          dir=normalize(upstream(t+.025,flight.y)-p);
          bank=.59*sin(1.36*t+id*.31);
          power=mix(1.,power,smoothstep(.71,2.1,t));
          size*=1.-smoothstep(4.5,7.,t);
        }
        vec3 side=normalize(vec3(-dir.z,0.,dir.x));
        float beat=seconds*14.3+id*1.94;
        float wing=.18+.86*power*sin(beat);
        float tip=-.06+1.01*power*sin(beat-.69);
        float span=abs(position.z);
        float inner=clamp(span-.048,0.,.123);
        float outer=max(0.,span-.171);
        float reach=sign(position.z)*(min(span,.048)+inner*cos(wing)+outer*cos(tip));
        float lift=position.y+inner*sin(wing)+outer*sin(tip);
        vec3 up=cross(side,dir);
        p+=size*(position.x*dir+(reach*cos(bank)-lift*sin(bank))*side
               +(lift*cos(bank)+reach*sin(bank))*up);
        tone=(.57+.014*id+.065*wing)*feather;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float tone;
      uniform float dusk;
      void main(){
        gl_FragColor=vec4(mix(vec3(.048,.086,.099),vec3(.046,.032,.069),dusk)*tone,1.);
        #include <colorspace_fragment>
      }`
  }))
  birds.name='swifts'
  birds.frustumCulled=false
  scene.add(birds)
  return (rain,age)=>{
    birds.visible=!rain
    approach.value=age
  }
}

// Overlapping wisps rise from each real chimney. Expansion and drift are
// computed in the vertex shader so the puffs face the camera throughout the flight.
function plumes(scene,soot) {
  const shape=new T.PlaneGeometry()
  const geo=new T.InstancedBufferGeometry().copy(shape)
  const uniforms={seconds:soot?{value:0}:paint.breeze,dusk:paint.sunHeight,field:paint.field}
  if(soot)uniforms.ages={value:new T.Vector3()}
  const shader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,defines:soot?{SOOT:1}:{},
    vertexShader:`
      attribute vec4 outlet;
      varying vec2 v;
      varying float strength,turn;
      uniform float seconds;
      ${windGLSL}
      #ifdef SOOT
        uniform vec3 ages;
      #endif
      void main(){
        float age=fract(outlet.w+seconds*.228);
        float at=seconds-age*3.69+outlet.z;
        vec3 p=(modelMatrix*vec4(outlet.xyz,1.)).xyz;
        // The base bends first. The curl travels up the plume as it drifts.
        float push=age*gust(seconds-1.12-.94*age,p.xz);
        p.y+=1.36*age+.32*sin(2.94*age)+.16*age*sin(2.22*at);
        p.x+=age*age*2.88+age*(.18*sin(2.82*at)+.137*cos(3.93*at));
        p.z+=.39*age*cos(at*1.52);
        p.xz+=downwind*(1.86*push);
        p.y-=.38*push;
        float size=.16+1.12*age;
        strength=mix(.18,.31,smoothstep(10.5,13.5,abs(p.x)))*pow(1.-age,1.04)*smoothstep(.0,.061,age);
        #ifdef SOOT
          p.y+=1.42*age;
          size+=.48+.65*age;
          strength=.59*(1.-age)*smoothstep(0.,.21,ages[int(outlet.w)]-age*4.39);
        #endif
        vec4 mv=viewMatrix*vec4(p,1.);
        mv.xy+=position.xy*size;
        gl_Position=projectionMatrix*mv;
        v=uv*2.-1.;
        turn=outlet.w*8.92+at*.747;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying float strength,turn;
      uniform sampler2D field;
      uniform float dusk;
      void main(){
        mat2 r=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
        vec3 noise=texture2D(field,.119*(r*v)+turn*.04).rgb-.5;
        float alpha=clamp(1.-dot(v,v)+noise.r*.59+noise.g*.34,0.,1.);
        vec3 steam=mix(vec3(.86,.836,.78),vec3(.615,.42,.338),dusk);
        #ifdef SOOT
          steam=vec3(.054,.044,.036)+.069*noise.r;
        #endif
        gl_FragColor=vec4(steam,alpha*alpha*strength*(1.-smoothstep(.71,1.,dot(v,v))));
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,shader)
  mesh.name=soot?'roof-smoke':'chimney-smoke'
  mesh.frustumCulled=false
  scene.add(mesh)
  return mesh
}

function outlets(geo,points) {
  const data=[]
  points.forEach(({x,y,z},j)=>{
    for(let i=0;i<27;i++) data.push(x,y,z,j+(j*.31+i/27)%1)
  })
  geo.setAttribute('outlet',new T.InstancedBufferAttribute(new Float32Array(data),4))
  geo.instanceCount=data.length/4
}

export function roofSmoke(root,vents) {
  const mesh=plumes(root,true)
  // Billboards face the camera in world space even on the mirrored map.
  mesh.material.side=T.DoubleSide
  mesh.material.forceSinglePass=true
  outlets(mesh.geometry,vents)
  return mesh
}

export function smoke(scene) {
  const {geometry:geo}=plumes(scene,false)
  let previous
  return land=>{
    if(previous!==land) {
      if(previous)geo.dispose()
      previous=land
      outlets(geo,land.chimneys)
    }
  }
}
