import * as T from 'three'
import {paint} from './surfaces.js'
import {printMask} from './traces.js'
import {windGLSL} from './wind.js'

// A short-lived crown and two expanding rings in the hollow of each rut.
// The centres are seeded in world coordinates, so a change of view does not
// restart the rain. The ring fits inside its cell at every point of its life.
const water=/*glsl*/`
  uniform float rainTime;
  vec2 drop(vec2 uv, float time){
    vec2 cell=floor(uv);
    vec3 n=textureLod(flecks,(mod(cell,256.)+.5)/256.,0.).rgb;
    float age=fract(time*(.76+.49*n.g)+n.b*14.77);
    vec2 q=fract(uv)-.5-(n.rg-.5)*.242;
    float r=length(q);
    float phase=r-.351*sqrt(age);
    float ring=exp(-1347.*phase*phase)-.64*exp(-747.*(phase+.049)*(phase+.049));
    return q/max(.021,r)*ring*(1.-age)*smoothstep(.0,.049,age);
  }
  vec3 slick(vec3 place,vec3 lit,float pools,float rate){
    vec2 coord=place.xz;
    float wet=clamp(pools,0.,1.);
    vec2 ripple=vec2(0.);
    if(climate.x>0.){
      ripple=drop(coord*1.52,rainTime*1.88);
      ripple+=drop(coord*2.15+.47,rainTime*1.37)*.68;
    }
    vec2 wave=(texture2D(flecks,coord*vec2(.31,.53)).rg-.5)*.076;
    vec3 N=normalize(vec3(wave.x+ripple.x*.187,1.,wave.y+ripple.y*.187));
    vec3 eye=normalize(cameraPosition-place);
    vec3 reflected=reflect(-eye,N);
    float horizon=smoothstep(.15,.644,reflected.y);
    float sheet=texture2D(flecks,reflected.xz*.54+coord*.023).r;
    float shine=pow(max(0.,dot(reflected,normalize(vec3(-.62,.65,-.42)))),23.);
    float grazing=pow(1.-clamp(dot(N,eye),0.,1.),2.);
    vec3 steel=mix(vec3(.018,.073,.092),vec3(.139,.201,.242),horizon);
    vec3 sky=steel*(.11+1.18*sheet)+vec3(.183,.137,.094)*shine;
    float spec=min(.879,.574+grazing+.41*shine);
    vec3 pool=mix(lit,sky,spec*wet*rate);
    pool+=length(ripple)*rate*(.016+.216*wet)*vec3(.82,.931,1.08);
    return pool;
  }
`

// The crater has its own water level, but reflects the same sky as the ruts.
export function poolMaterial(){
  const material=new T.MeshLambertMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{climate:paint.climate,flecks:paint.field,rainTime:paint.breeze,late:paint.sunHeight})
    shader.vertexShader='varying vec3 place;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      place=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`)
    shader.fragmentShader='varying vec3 place;uniform float late;uniform vec2 climate;uniform sampler2D flecks;\n'+
      water+shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight=slick(place,outgoingLight,1.,.84*(1.-.64*late));
        #include <opaque_fragment>`)
  }
  return material
}

const surfaces={
  ground:`
    float snowpack=smoothstep(.42,.75,above+.66*flake.r+.29*flake.g);
    float verge=smoothstep(.78,1.46,relief.y+.24*flake.g+.36*flake.r);
    float drift=smoothstep(-.4,.13,flake.r+.55*flake.g+.124*flake.b);
    snowpack*=verge*(.59+.36*drift);
    snowpack*=mix(.48,.97,smoothstep(.06,.68,sampledDiffuseColor.g));
  `,
  track:`
    float shoulder=abs(relief.x)+.39*flake.r+.16*flake.g;
    float snowpack=smoothstep(.52,1.04,shoulder);
    float centre=.34*(1.-smoothstep(.09,.43,shoulder))*smoothstep(-.24,.11,flake.g+flake.r);
    snowpack=max(centre,snowpack);
    if(abs(relief.x)>2.)snowpack=.25;
  `,
  boughs:`
    float snowpack=smoothstep(.34,.81,above+.57*flake.g+.45*flake.r+.16*flake.b);
    float crown=smoothstep(.33,.86,fract(2.*vMapUv.y));
    snowpack*=.03+.756*crown;
    if(vMapUv.y>.5)snowpack=max(snowpack,.62*smoothstep(-.24,.16,flake.g+flake.r));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.77,.855),climate.y);
  `,
  grass:`
    float snowpack=.35+.58*smoothstep(-.26,.14,flake.r+flake.g);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.68,.77),climate.y);
  `,
  timber:`
    float snowpack=smoothstep(.63,1.08,above+.46*flake.g+.21*flake.b);
    snowpack*=.31+.52*smoothstep(-.08,.38,flake.r+flake.g);
  `,
  outcrop:`
    float snowpack=smoothstep(.26,.941,above+.49*flake.r+.669*flake.g+.22*flake.b);
    snowpack*=.77;
  `,
}
surfaces.flowers=surfaces.grass
surfaces.arch=surfaces.timber

export function climateSurface(shader,name,prints){
  shader.uniforms.climate=paint.climate
  shader.uniforms.flecks=paint.field
  const soil=name==='track'||name==='ground'
  const wet=name==='track'||name==='timber'||name==='arch'
  const blade=name==='flowers'||name==='grass'
  if(blade)shader.vertexShader='uniform vec2 climate;\n'+shader.vertexShader.replace(
    'transformed.y*=1.-.53*brushDown;','transformed.y*=(1.-.53*brushDown)*(1.-.73*climate.y);')
  shader.fragmentShader='uniform vec2 climate;uniform sampler2D flecks;\n'+
    (wet?water:'')+shader.fragmentShader
    .replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      #define SURFACE_SNOW
      float snowCover=0.;
      if(climate.y>.0){
        vec3 face=normalize(cross(dFdx(place),dFdy(place)));
        float above=face.y;
        vec3 flake=texture2D(flecks,(place.xz+.25*place.y)*.154).rgb-.5;
        ${surfaces[name]||surfaces.outcrop}
        snowCover=clamp(climate.y*snowpack*smoothstep(-.56,-.11,place.y),0.,1.);
        vec3 snow=vec3(.643,.777,.855)*(.916+.28*flake.g+.109*flake.b);
        ${name==='ground'?'snow*=vec3(.63)+sampledDiffuseColor.rgb*.415;':''}
        ${name==='crags'?'snow*=vec3(.55,.65,.76);':''}
        diffuseColor.rgb=mix(diffuseColor.rgb,snow,snowCover);
      }
      ${soil?`
        float soaked=max(.47*climate.x,wetness*(1.-.87*climate.y));
        float retention=${name==='track'?'coarse.r+.39*grains.g':'broad.r+.47*fine.g'};
        float dampness=clamp(soaked*(.94+.56*retention),0.,1.);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.49,.59),dampness);
      `:'diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.76,.83),climate.x);'}
    `)
  if(wet)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float waterFilm=${soil?'max(climate.x,wetness*(1.-climate.y))':'climate.x'};
    if(waterFilm>.0){
      vec3 hole=texture2D(flecks,place.xz*.153).rgb-.5;
      float wheel=${name==='track'?'1.-smoothstep(.065,.19,abs(abs(relief.x)-.518+.11*hole.g))':'0.'};
      vec3 broad=texture2D(flecks,place.xz*.052+.36).rgb-.5;
      float flood=.81*hole.r+.76*broad.r+.31*hole.g+.09*hole.b+.146*wheel;
      float pools=smoothstep(.061,.227,flood);
      ${name==='track'?'pools*=1.-smoothstep(.8,1.07,abs(relief.x));':'pools*=max(0.,normalize(cross(dFdx(place),dFdy(place))).y)*.58;'}
      outgoingLight=slick(place,outgoingLight,pools,waterFilm*(1.-.674*late));
    }
    #include <opaque_fragment>`)
  if(soil){
    shader.uniforms.wetness=paint.wetness
    shader.uniforms.powder={value:prints.map}
    shader.fragmentShader='uniform float wetness;\n'+printMask+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(climate.y>.0)outgoingLight=imprint(outgoingLight,place);
      #include <opaque_fragment>
    `)
  }
  if(wet){
    shader.uniforms.late=paint.sunHeight
    shader.uniforms.rainTime=paint.breeze
    shader.fragmentShader='uniform float late;\n'+shader.fragmentShader
  }
}

// A fixed volume in world space with real depth testing against branches,
// roofs and towers. Rain follows a short streak of its trajectory. Snow is
// carried farther in gusts and has individual terminal velocities.
export function precipitation(scene) {
  const count=4384
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  let seed=33946
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const data=Float32Array.from({length:count*4},rand)
  geo.setAttribute('drift',new T.InstancedBufferAttribute(data,4))
  const yard=new T.Vector2()
  const material=new T.ShaderMaterial({
    uniforms:{seconds:paint.breeze,climate:paint.climate,sunset:paint.sunHeight,resolution:{value:1},yard:{value:yard}},
    transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute vec4 drift;
      uniform float seconds,sunset,resolution;
      uniform vec2 climate,yard;
      varying vec2 offset;
      varying float density;
      ${windGLSL}
      void main(){
        float snow=climate.y;
        float rate=mix(1.05,.085,snow)*(.753+.53*drift.w);
        float age=fract(drift.z+seconds*rate);
        float life=1.-age;
        vec3 p=vec3((drift.x-.52)*49.,life*12.7-1.,(drift.y-.56)*35.);
        float eddy=sin(seconds*.81+drift.x*41.+age);
        p.x+=age*3.1+snow*(eddy*.24+sin(drift.z*39.+age*13.)*.26);
        p.z+=snow*.56*sin(age*12.3+p.x)+age*.6;
        // The yard wall hides nearly the entire valley. Reuse a fifth of
        // the drops in the open strip between the gate and the awning.
        bool nearYard=yard.x!=0.&&gl_InstanceID%5==0;
        if(nearYard)p.xz=yard+vec2((drift.x-.5)*4.,1.43+.86*drift.y)+vec2(.24,.05)*(1.2-p.y);
        // A gust carries slow flakes sideways and slants the rain streaks.
        float wave=gust(seconds,p.xz);
        p.xz+=downwind*wave*(nearYard?.08*(1.2-p.y):mix(.89*age,.68,snow));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float worldPixel=-2.*mv.z/(resolution*projectionMatrix[1][1]);
        vec2 trail=(viewMatrix*vec4(-.067-.024*wave,.335,-.015-.012*wave,0.)).xy;
        if(nearYard)trail*=.34;
        float width=max(worldPixel*1.4,nearYard?.0018:.012+.007*drift.w);
        vec2 right=normalize(vec2(trail.y,-trail.x))*width;
        vec2 flake=position.xy*max(.047*drift.w+.021,worldPixel*1.77);
        mv.xy+=mix(right*position.x+trail*position.y,flake,snow);
        offset=uv*2.-1.;
        density=mix(.244,.78,snow)*mix(.49,1.,drift.w);
        density*=nearYard?smoothstep(.35,1.12,-mv.z):smoothstep(.68,4.52,-mv.z)*(1.-smoothstep(42.,64.,-mv.z));
        density*=smoothstep(.0,.053,age)*smoothstep(.0,.082,life);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying float density;
      uniform float sunset;
      uniform vec2 climate;
      void main(){
        float a=smoothstep(.0,.74,1.-dot(offset,offset));
        vec3 drop=mix(vec3(.691,.835,.94),vec3(.941,.96,1.),climate.y);
        gl_FragColor=vec4(drop*(1.-.37*sunset),a*density);
        #include <colorspace_fragment>
      }`
  })
  const volume=new T.Mesh(geo,material)
  volume.name='precipitation'
  volume.frustumCulled=false
  volume.renderOrder=8
  scene.add(volume)
  return (view,wet,snow)=>{
    paint.wetness.value=view.aftermath?.visible?view.aftermath.wetness:0
    volume.visible=!!(snow||wet)
    if(wet&&view.director?.camera&&view.director.composition==='yard'){
      const [x,z]=view.b.map.village
      yard.set(x-1.8*Math.sign(x),z)
    }else yard.set(0,0)
    geo.instanceCount=Math.floor(count*(snow?.69:wet)*(view.lowDetail ? .5 : 1))
    material.uniforms.resolution.value=Math.max(1,view.canvas.height)
  }
}
