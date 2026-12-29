import * as T from 'three'
import {cloudShadow,paint} from './surfaces.js'
import {mirrorUniforms,waterReflection} from './reflections.js'

// A periodic cellular field. Packing distances and the closest point's
// direction lets the current pull out thin filaments, bubbles and normals
// without a nine-cell neighbour search in every fragment.
let cached
export function cells() {
  if(cached)return cached
  let seed=97641315
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const n=256, data=new Uint8Array(4*n*n)
  const sites=Array.from({length:64},()=>[.07+.86*rnd(),.07+.86*rnd(),rnd()])
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const u=x/32,v=y/32,i=u|0,j=v|0
    let d1=9,d2=9,nx=0,ny=0,tag=0
    for(let b=j-1;b<=j+1;b++) for(let a=i-1;a<=i+1;a++){
      const point=sites[(a&7)+8*(b&7)]
      const dx=a+point[0]-u,dy=b+point[1]-v
      const d=dx*dx+dy*dy
      if(d<d1){d2=d1;d1=d;nx=dx;ny=dy;tag=point[2]}
      else if(d<d2)d2=d
    }
    const k=4*(x+y*n)
    const gap=Math.sqrt(d2)-Math.sqrt(d1)
    data[k]=255*Math.exp(-gap*9)
    data[k+1]=Math.min(255,Math.sqrt(d1)*277)
    data[k+2]=128+nx*113
    data[k+3]=128+ny*113*(.55+tag*.45)
  }
  const map=new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return cached=map
}

// Stationary waves occur at shallow shelves. Their irregular edges move a
// little while the suspended bubbles rush straight over the crest.
const shoals=/*glsl*/`
  uniform vec2 deepPools;
  // The main channel deepens downstream of a span. Keep the standing
  // waves at its shoulders and in the wakes of individual rocks and piles.
  float scour(float u,float z,float rush){
    float middle=1.-smoothstep(.29,.92,abs(u+.064*sin(2.1*z)));
    vec2 gap=abs(vec2(z)-deepPools);
    float shelter=1.-smoothstep(2.05,3.37,min(gap.x,gap.y));
    return middle*shelter*(1.-smoothstep(.06,.84,rush));
  }
  vec2 shoal(float u,float z,float t){
    float d=z+.28*sin(z*1.14)+.49*cos(z*.53);
    float i=floor((d+.92)/3.52);
    float front=3.52*i+.39+.42*sin(i*13.2);
    float angle=i*7.223;
    front+=.21*cos(4.5*u+angle)+.082*cos(u*9.+angle+.9)+.061*sin(t*4.+u*12.);
    float x=u-.47*sin(i*79.52);
    float peaking=1.-smoothstep(.0,.78,abs(x));
    return vec2(d-front,peaking);
  }`

// The water moves along the centre line of the channel. The angle of
// the two trails depends on the current relative to the walker's boots.
export function wakes(riverX,waterY,branch){
  const count={value:0},trails={value:Array.from({length:4},()=>new T.Vector4())}
  return {
    count,trails,mirror:mirrorUniforms(waterY),
    update(allies,hero){
      count.value=0
      for(const ally of allies){
        const {x,y,z}=ally.root.position
        const depth=Math.min(1,(waterY-y)/.28)
        if(depth<=0||count.value>=trails.value.length)continue
        const speed=ally===allies[0]?hero.speed:0
        const flow=branch?.(x,z)
        const vx=(flow?.[0]??1.55*(riverX(z+.16)-riverX(z-.16))/.32)-Math.sin(hero.yaw)*speed
        const vz=(flow?.[1]??1.55)-Math.cos(hero.yaw)*speed
        const strength=depth*(.72+Math.min(.73,speed*.12))/Math.max(.15,Math.hypot(vx,vz))
        trails.value[count.value++].set(x,z,vx*strength,vz*strength)
      }
    },
  }
}

// Use the same bow wave and divergent trail on both sides of the confluence.
export const disturbance=/* glsl */`
uniform int trailCount;
uniform vec4 trails[4];
vec2 disturb(vec2 place,vec3 grain,vec3 curl,float lace,float slip,inout float froth){
  vec2 deflection=vec2(0.);
  for(int i=0;i<4;i++){
    if(i>=trailCount)break;
    vec2 hop=place-trails[i].xy;
    if(dot(hop,hop)>3.)continue;
    float strength=length(trails[i].zw);
    vec2 downstream=trails[i].zw/max(.001,strength);
    vec2 across=vec2(downstream.y,-downstream.x);
    float along=dot(hop,downstream);
    float side=dot(hop,across);
    float width=.108+max(0.,along)*.268;
    float peak=abs(side)+.055*grain.g-width;
    float tail=smoothstep(-.07,.06,along)*(1.-smoothstep(.17,.55+.68*strength,along));
    float spray=1.-smoothstep(.017,.121,abs(peak));
    float bow=1.-smoothstep(.027,.118,abs(length(hop)-.157+.06*curl.g));
    float rim=(.65*bow+tail*spray)*strength;
    froth=clamp(froth+rim*(.52+.48*lace+.6*slip+.47*grain.r),0.,1.);
    deflection+=across*sign(side)*rim*.51;
  }
  return deflection;
}`

const surface=/* glsl */`
  float t=riverTime;
  float u=vColor.r,z=world.z;
  float shore=smoothstep(.71,1.05,abs(u));
  float rush=clamp(vColor.g,0.,1.);
  // Channel coordinates are continuous through bends. Opposing swirls
  // shorten and part the ripples at the shoulders of an obstacle.
  // Keep the broad current independent of the wake. At a rock the lateral
  // deflection can nearly cancel u, stretching a whole patch into stripes.
  float drift=u-vColor.b*.37+.038*sin(4.5*z+3.*u);
  vec2 flow=vec2(u,z-1.55*t);
  vec3 swell=texture2D(field,flow*vec2(.21,.08)).rgb-.5;
  vec3 curl=texture2D(field,vec2(mix(u,drift,.5)+.18*swell.r,z-1.22*t)*vec2(.39,.21)).rgb-.5;
  float deep=scour(u+.16*swell.r+.11*curl.g,z+.24*swell.g,rush);
  vec2 eddy=vec2(.31*swell.r+.142*curl.g,.44*swell.g+curl.r*.37);
  vec2 wave=vec2(drift+.052*sin(6.7*z+u),z-1.71*t)+eddy*(.64+rush*.58);
  vec4 a=texture2D(filaments,wave*vec2(.51,.255));
  // Rotate only the fine bubbles in current space. They still travel
  // downstream, but no longer repeat the edges of the larger swirls.
  vec2 bubbles=flow+.43*eddy+vec2(.07*curl.b,.12*t);
  vec4 b=texture2D(filaments,mat2(.8,.6,-.6,.8)*(bubbles*vec2(.92,.74)));
  vec3 grain=texture2D(field,wave*vec2(.49,.69)+a.ba*.07).rgb-.5;
  vec2 bar=shoal(u,z,t);
  float layer=smoothstep(-.26,.33,swell.r*.66+curl.r*.37+grain.r*.19);
  float caustic=min(a.r,b.r);
  float slip=smoothstep(.35,.76,a.r+curl.g*.54)*(.46+.54*b.g);
  float glimmer=smoothstep(.33,.65,grain.r+.46*grain.g+.23*a.r);
  float lines=smoothstep(.62,.95,a.r+.34*grain.r);
  float pool=.46+.25*sin(z*1.56-.7*u)+.23*sin(z*2.35+u*1.7);
  float rapid=smoothstep(.42,.91,pool+curl.r*.37+.26*rush);
  // Turbulence flares up in short patches, interspersed with dark pools.
  float white=smoothstep(.34,.97,rush*.83-.15*shore+.37*curl.g+.72*grain.r+.44*swell.g);
  float lace=smoothstep(.29,.64,.34*a.r+.42*b.r+.42*grain.g+.18*rapid);
  float streaks=lines*(.11+.42*rapid)+slip*(.14+.24*rapid)+.46*lace;
  float froth=clamp(white*(.11+.51*slip+.22*layer+.49*lace)+streaks*(.04+.56*white+.19*layer),0.,1.);
  vec3 channel=mix(vec3(.005,.047,.067),vec3(.008,.354,.301),
                      clamp(.21+layer*.48+rush*.04+pool*.18-.42*shore,0.,1.));
  channel*=.91+.31*curl.r+.32*grain.g;
  channel+=vec3(.025,.121,.121)*(.53*caustic+.36*slip);
  float grit=abs(.6*curl.g+.3*swell.r+.25*grain.b);
  float swirls=1.-smoothstep(.015,.083,grit);
  float foamEdge=bar.x+.15*grain.r+.12*curl.g+.15*(a.g-.5);
  float push=1.-smoothstep(.02,.23,abs(foamEdge));
  float breakWater=push*bar.y;
  float comb=1.-smoothstep(.03,.46,abs(foamEdge-.21));
  float washes=comb*bar.y*(.18+.95*swirls+.48*lace+.39*lines);
  froth+=white*(.21+.53*swirls+.19*lines);
  froth+=breakWater*(.61+swirls*.54+grain.r*.61)+.45*washes;
  float wisps=pow(smoothstep(.13,.74,b.r+.28*curl.g),3.);
  froth+=rush*rush*(.32*wisps+.17*lines+.21*swirls);
  float gaps=smoothstep(.43,.88,b.g+.32*grain.b-.25*curl.r);
  froth=clamp(froth,0.,1.)*(1.-.29*rush*gaps);
  channel+=vec3(.009,.058,.067)*(min(.54,swirls)*.61+breakWater);
  float fillet=smoothstep(.26,.64,swell.g+grain.g*.12+slip*.54)*swirls;
  // Keep the gliding foam moving downstream through the quieter middle.
  float band=sin(3.9*wave.y+4.4*drift+curl.x*5.2+grain.y*.68+1.6*swell.b);
  float eddyFront=smoothstep(.35,.97,band)*smoothstep(-.19,.25,swell.g+curl.r);
  float thread=slip*(.36+.64*layer)*(.38+.62*lace);
  froth=min(1.,froth+.47*fillet)*(1.-.91*deep);
  froth+=deep*(.16*thread+.28*eddyFront*(swirls+.32*lace+.15*grain.r+.12));
  channel=mix(channel,vec3(.007,.19,.192)*(.94+.31*swell.r+.18*curl.g),deep);
  channel*=1.-.49*shore;

  vec2 deflection=disturb(world.xz,grain,curl,lace,slip,froth);
  diffuseColor.rgb=mix(channel,vec3(.68,.85,.89),froth);
`

// The distant current needs readable filaments. Up close these dissolve
// into the foam already present in the water surface instead of floating
// over the reflection as white slashes.
export function foamMaterial(){
  const mat=new T.MeshBasicMaterial({color:0xd6f6ff,transparent:true,opacity:.58,depthWrite:false})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.dusk=paint.sunHeight
    shader.vertexShader='varying vec4 ribbon;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      // Vary the length, curl and break along each drifting filament.
      // The centre comes from the stream simulation, including on pause.
      float seed=fract(float(gl_InstanceID)*.618034);
      float twist=sin(seed*23.+instanceMatrix[3].z*2.7+uv.y*5.);
      transformed.x+=.22*twist+(.5-seed)*transformed.z*1.35;
      transformed.z*=.54+.46*seed;
      #include <project_vertex>
      ribbon=vec4(uv,-mvPosition.z,seed+.18*twist);`)
    shader.fragmentShader='varying vec4 ribbon; uniform float dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float fade=smoothstep(1.25,8.,ribbon.z);
      float tip=1.-smoothstep(.24,.5,abs(ribbon.y-.5));
      float edge=1.-smoothstep(.05,1.,abs(ribbon.x));
      float broken=smoothstep(.035,.18,abs(ribbon.y-.26-.48*ribbon.w));
      diffuseColor.a*=fade*mix(edge*tip*(.23+.77*broken),1.,smoothstep(6.,17.,ribbon.z));
      outgoingLight*=mix(vec3(1.),vec3(.37,.48,.68),dusk);
      #include <opaque_fragment>`)
  }
  return mat
}

export function rapids(settings,clock,lamps,wake,signals){
  const mat=new T.MeshPhysicalMaterial({...settings,ior:1.333,roughness:.21})
  const lampsAtSpans=lamps.bridge.length
  // Two lanterns delimit each crossing. Centre the pool downstream of the
  // deck even when the path crosses the river diagonally.
  const downstream=i=>.5*(lamps.bridge[i].z+(lamps.bridge[i+1]??lamps.bridge[i]).z)+3.33
  const deepPools=new T.Vector2(downstream(0),downstream(lampsAtSpans>2?2:0))
  mat.customProgramCacheKey=()=>(signals?'melt-':'rapids-')+lampsAtSpans
  const filaments=cells()
  mat.addEventListener('dispose',()=>filaments.dispose())
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,wake.mirror,{
      bridgeLights:{value:lamps.bridge},lampPower:lamps.amount,deepPools:{value:deepPools},
      trails:wake.trails,trailCount:wake.count,
      riverTime:clock,field:paint.field,filaments:{value:filaments},sunHeight:paint.sunHeight,
    })
    shader.vertexShader=shoals+'varying vec3 world; uniform float riverTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        float deep=scour(color.r,position.z,color.g);
        transformed.y+=(.014+color.g*.026)*(1.-.78*deep)*sin(11.5*position.z+color.r*5.-riverTime*8.6);
        vec2 ledge=shoal(color.r,position.z,riverTime);
        transformed.y+=.112*ledge.y*(1.-.97*deep)*(1.-smoothstep(.02,.42,abs(ledge.x)));
        world=transformed;`)
    shader.fragmentShader=shoals+`
        varying vec3 world;
        uniform sampler2D field,filaments;
        uniform float riverTime,sunHeight,lampPower;
        uniform vec3 bridgeLights[${lampsAtSpans}];
        ${disturbance}
        ${waterReflection}
      `+shader.fragmentShader
      .replace('#include <color_fragment>',surface)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor-.094*deep,.74,froth);`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec2 chop=(a.ba-.5)*.49+(b.ba-.5)*.33+curl.rg*.18+grain.rg*.12;
        chop*=.68+.72*rush;
        chop.y+=.4*breakWater*sign(bar.x);
        // The gentle ripples lean with the slope of the moving swell.
        float slope=-.003*cos(11.5*z+5.*u-t*8.6);
        vec2 ripples=.129*curl.rg+.055*swell.rg+.046*(a.ba-.5)+slope*vec2(5.,11.5);
        chop=mix(chop,ripples,deep*(.91-.112*layer-.48*eddyFront));
        chop+=deep*eddyFront*vec2(.08*band,.12*curl.g+.053*grain.g);
        chop+=deflection;
        vec3 up=normalize(vec3(chop.x,1.,chop.y));
        normal=normalize(mat3(viewMatrix)*up);`)
      .replace('#include <opaque_fragment>',`
        vec3 sky=mix(vec3(.19,.39,.61),${signals?'vec3(.117,.173,.398)':'vec3(.64,.36,.25)'},sunHeight);
        outgoingLight+=vec3(.001,.036,.047)*(.42+layer)*(.91-.62*sunHeight);
        outgoingLight+=mix(vec3(.10,.15,.17)*froth,vec3(.49,.72,.74),glimmer*rapid*.21)*(1.-.41*sunHeight);
        outgoingLight=waterLight(outgoingLight-totalSpecular,sky,world,up,froth,deep);
        outgoingLight+=reflectedLight.directSpecular;
        // Break the lights at both ends of the bridge into small rippling
        // highlights, using the same moving normal as the reflected sky.
        if(lampPower>0. && ${lampsAtSpans>2?'abs(abs(world.z)-6.)<5.':'abs(world.z+6.)<5.'}){
          vec3 reflected=reflect(normalize(world-cameraPosition),up);
          for(int k=0;k<${lampsAtSpans};k++){
            vec3 delta=bridgeLights[k]-world;
            float d=dot(delta,delta);
            float falloff=(1.-smoothstep(2.,16.,d))/(1.+d);
            float gleam=pow(max(0.,dot(reflected,normalize(delta))),46.);
            outgoingLight+=vec3(3.43,1.21,.26)*lampPower*falloff*(.056+gleam)*(1.-.84*froth);
          }
        }
        #include <opaque_fragment>`)
    cloudShadow(shader,'world')
    signals?.reflect(shader)
  }
  return mat
}

// Small droplets kicked sideways from emergent stones and pilings. Each is
// launched with its own initial velocity and follows a short ballistic arc.
export function spray(scene,clock,stones,posts,rx,half,level){
  let seed=73395
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pos=[],jets=[]
  for(const a of [...stones,...posts]){
    if(a.z< -15||a.z>14||Math.abs(a.x-rx(a.z))>half(a.z))continue
    const radius=a.r??.138
    if(a.r&&radius<.33)continue
    const side=a.x<rx(a.z)?1:-1
    const count=a.r?13:7
    for(let i=0;i<count;i++){
      const sign=a.r||rand()>.5?side:-side
      const x=a.x+radius*sign*(.61+rand()*.45)
      const z=a.z-radius*(.45+rand()*.45)
      pos.push(x,level+.009,z)
      jets.push((rand()-.35)*.88*sign,.56+rand()*1.23,.43+rand()*1.23,rand()*8)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('jet',new T.Float32BufferAttribute(jets,4))
  const height={value:800}
  const mat=new T.ShaderMaterial({
    depthWrite:false,transparent:true,
    uniforms:{riverTime:clock,canvasHeight:height,sunHeight:paint.sunHeight},
    vertexShader:`
      attribute vec4 jet;
      uniform float riverTime,canvasHeight;
      varying float wet;
      void main(){
        float period=.4+.53*fract(jet.w);
        float t=mod(riverTime+jet.w,period);
        float progress=t*4.905/jet.y;
        wet=smoothstep(.04,.31,progress)*(1.-smoothstep(.72,1.,progress));
        vec3 p=position+t*(jet.xyz-vec3(0.,4.905*t,0.));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float size=canvasHeight*projectionMatrix[1][1]*.009/(-mv.z);
        gl_PointSize=clamp(size,.94,5.);
        wet*=clamp(size,.0,1.)*(1.-smoothstep(41.,60.,-mv.z));
      }`,
    fragmentShader:`
      varying float wet;
      uniform float sunHeight;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float alpha=wet*.73*(1.-smoothstep(.05,.265,dot(p,p)));
        gl_FragColor=vec4(vec3(.81,.95,1.)*(1.-sunHeight*.59),alpha);
        #include <colorspace_fragment>
      }`
  })
  const obj=new T.Points(geo,mat)
  const viewport=new T.Vector2()
  obj.name='spray'
  obj.onBeforeRender=renderer=>{height.value=renderer.getDrawingBufferSize(viewport).y}
  scene.add(obj)
}
