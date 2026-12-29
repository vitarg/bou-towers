import * as T from 'three'
import {frostSurface} from '../stand/frost.js'
import {sunPath} from '../stand/horizon.js'
import {passSurface} from '../passes/brush.js'
import {Film} from './film.js'
import {environment} from './environment.js'
import {dressScenery,dressExtras,releaseMaterials} from './materials.js'
import {Snowprints} from './traces.js'
import {climateSurface,precipitation} from './seasons.js'
import {cloudShadow,paint,terrainSurface} from './surfaces.js'
import {clipScenery} from './visibility.js'
import {peaks} from './peaks.js'
import {sky,swifts,smoke} from './air.js'
import {windGLSL} from './wind.js'
import {leaves} from './leaves.js'

const {min,max}=Math
const mix=T.MathUtils.lerp
const palette=row=>row.map((v,i)=>[0,2,3,5,6,7].includes(i)?new T.Color(v):v)
const keys=[
  // Tint, key intensity, sky and earth bounce, diffuse, fog, horizon, zenith,
  // then the art-directed key that keeps shadows readable on the battlefield.
  [0xffd99e,5.23,0xa3ceff,0xd3bdac,1.19,0x6a93aa,0xffbf7c,0x428db8,-23,14,-18],
  [0xfff0cc,2.52,0xc5eaff,0xf5c9a2,1.22,0x8fb2c9,0xfef1cc,0x3373b0,-11,32,8],
  [0xffab5b,4.35,0xa9c8fc,0xab7a66,1.15,0xab8985,0xffb365,0x545e95,27,12,3],
  [0xffa05f,2.14,0x89b6ff,0xa18296,1.61,0x887d9b,0xff9a70,0x142954,30,7,-11],
].map(palette)
const alpineLight=[
  [0xffd18c,5.84,0xace1ff,0xd7b496,1.37,0x648ea5,0xffcb8b,0x286897,23,17,-16],
  [0xfff0cc,2.77,0xc0e5ff,0xecc99c,1.35,0x7dacc8,0xffe6bc,0x2d77a5,12,31,9],
  [0xffa653,4.76,0xb2caff,0x996c67,1.19,0xa57d87,0xff9f58,0x49477c,-26,13,5],
  [0xff9260,2.12,0x88b6ff,0x927c9c,1.49,0x686b95,0xff8c68,0x0b2056,-27,8,-11],
].map(palette)
const passKeys=[
  palette([0xffca7d,6.27,0x9bdcff,0xe6bfa3,1.55,0x507b89,0xe4b581,0x30718e,-23,18,-16]),
  ...keys.slice(1),
]

// The wood is batched in world space, the leaves are spun and scaled per
// tree. Use the same root and leverage for the two halves of each tree.
const trees=/* glsl */`
  uniform vec2 climate;
  vec2 sway(vec2 root,float leverage,float time){
    float ripple=sin(time*1.41-dot(root,vec2(.73,.24)));
    float push=.012*ripple+.083*gust(time,root);
    return downwind*leverage*push*(1.+.38*climate.x);
  }
`
const crown=/* glsl */`
  vec2 root=instanceMatrix[3].xz;
  vec2 push=sway(root,position.y*position.y*instanceMatrix[1].y,seconds);
  vec2 right=instanceMatrix[0].xz,forward=instanceMatrix[2].xz;
  transformed.xz+=vec2(dot(right,push),dot(forward,push))/dot(right,right);
  float twitch=sin(3.43*seconds+position.x*11.+position.y*12.+root.x);
  transformed.xz+=.007*twitch*max(0.,position.y);
`
const meadow=/* glsl */`
  vec2 root=instanceMatrix[3].xz;
  float wave=gust(seconds-.16,root)*(1.-.67*climate.y);
  float drift=sin(seconds*1.42+.7*root.y-.68*root.x);
  float twitch=sin(3.43*seconds+position.x*11.+position.y*12.+root.x);
  vec2 bend=downwind*(.063*drift+.04*twitch+.42*wave);
  float brushDown=0.;
  for(int i=0;i<4;i++){
    vec2 offset=root-footsteps[i].xy;
    float press=(1.-smoothstep(.08,.569,length(offset)))*footsteps[i].z;
    bend+=offset*press*2.16;
    brushDown=max(brushDown,press);
  }
  transformed.y*=1.-.53*brushDown;
  transformed.y-=.14*wave*max(position.y,0.);
  transformed.x+=dot(bend,normalize(instanceMatrix[0].xz))*max(position.y,0.);
  transformed.z+=dot(bend,normalize(instanceMatrix[2].xz))*max(position.y,0.);
`

// The same slow sweep of light crosses the road, cedar crowns and stone walls.
function weather(group,clock,footsteps,prints,lamps,passes,signals,scorches){
  const done=new Set()
  group.traverse(o=>{
    const m=o.material
    if(!o.isMesh || !m?.isMeshLambertMaterial || done.has(m)) return
    done.add(m)
    const grass=o.name==='grass'||o.name==='flowers'
    const wind=grass||o.name==='boughs'
    const trunks=o.name==='trunks'
    m.customProgramCacheKey=()=>(passes?'pass-':signals?'stand-':'')+(o.name||'slopes')
    m.onBeforeCompile=shader=>{
      shader.uniforms.seconds=clock
      shader.uniforms.footsteps=footsteps
      shader.vertexShader=`
        uniform float seconds;
        uniform vec3 footsteps[4];
        varying vec3 place;
        ${wind||trunks?windGLSL:''}
        ${trunks||o.name==='boughs'?trees:''}
        ${trunks?'attribute vec3 strata;':''}
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        ${trunks?'transformed.xz+=sway(strata.xy,strata.z,seconds);':''}
        ${grass?meadow:o.name==='boughs'?crown:''}
        #ifdef USE_INSTANCING
          place=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        #else
          place=(modelMatrix*vec4(transformed,1.)).xyz;
        #endif
        `)
      shader.fragmentShader='uniform float seconds; varying vec3 place;\n'+shader.fragmentShader
      if(wind){
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <normal_fragment_begin>',`
            #include <normal_fragment_begin>
            // Both sides of a spray share the canopy normal.
            normal*=faceDirection;`)
          .replace('#include <opaque_fragment>',`
            // A little light travels through the leaves even on the cool side.
            outgoingLight+=diffuseColor.rgb*vec3(.144,.169,.185);
            #include <opaque_fragment>`)
      }
      if(o.name==='boughs'){
        shader.uniforms.mountainKey=paint.mountainKey
        shader.uniforms.sunHeight=paint.sunHeight
        shader.fragmentShader='uniform vec3 mountainKey;uniform float sunHeight;\n'+shader.fragmentShader
          .replace('#include <opaque_fragment>',`
            vec3 leafNormal=inverseTransformDirection(normal,viewMatrix);
            float light=smoothstep(.19,.89,dot(leafNormal,mountainKey));
            float fringe=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
            float tips=smoothstep(.16,.485,vMapUv.y);
            float transmitted=(.12+fringe*.88)*tips*(.2+.8*light);
            outgoingLight+=vec3(.32,.213,.041)*transmitted*(1.-sunHeight);
            float sunward=smoothstep(.412,.849,-mountainKey.x);
            float slope=smoothstep(9.2,17.4,-place.x)*smoothstep(5.2,8.4,-place.z);
            float canopy=smoothstep(.19,.62,place.y)*smoothstep(.07,.387,vMapUv.y);
            float rim=canopy*sunward*slope*(1.-climate.x*.82-climate.y*.65);
            outgoingLight+=rim*diffuseColor.rgb*vec3(1.57,1.22,.39)*(.45+light);
            outgoingLight+=rim*vec3(.119,.069,.021)*transmitted;
            outgoingLight*=mix(vec3(1.),vec3(.66,.66,.84),sunHeight);
            #include <opaque_fragment>`)
      }
      if(grass){
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <color_fragment>',`
            #include <color_fragment>
            ${o.name==='flowers'?'if(sampledDiffuseColor.g>sampledDiffuseColor.r*1.22)diffuseColor.rgb=sampledDiffuseColor.rgb*.61;':''}
            diffuseColor.rgb*=mix(.59,1.05,smoothstep(.55,.877,vMapUv.y));
            diffuseColor.a*=mix(.36,1.,smoothstep(.55,.726,vMapUv.y));
          `)
      }
      terrainSurface(shader,o.name,!!signals)
      climateSurface(shader,o.name,prints)
      scorches.shade(shader,o.name)
      if(passes)passSurface(shader,o.name)
      if(signals)frostSurface(shader,o.name,paint.mountainKey)
      cloudShadow(shader,'place','flecks')
      if(!['boughs','crags'].includes(o.name))lamps.illuminate(shader,['timber','arch','joinery'].includes(o.name))
      if(signals&&['arch','timber','crags','joinery','standards'].includes(o.name))signals.illuminate(shader)
    }
    m.needsUpdate=true
  })
  dressScenery(group)
}

export function daylight(view) {
  const {scene,sun}=view, hemisphere=scene.children.find(o=>o.isHemisphereLight)
  const passes=view.b.index===1
  const stand=view.b.index===2
  const light=stand?alpineLight:passes?passKeys:keys
  const skyUniforms=sky(scene,stand,sun.color),range=peaks(scene,view.b.index,skyUniforms)
  const fall=leaves(scene,view.land,view.b.index,view.b.water),wisps=smoke(scene)
  const flock=swifts(scene),showers=precipitation(scene)
  const ambient=environment(view,skyUniforms,hemisphere)
  const restoreExtras=dressExtras(view)
  const overcast=new T.Color(0xacc6df),ice=new T.Color(0xa6cfff),silver=new T.Color(0xb6cadd)
  clipScenery(scene)
  view.film=new Film(view,skyUniforms.sunDirection)
  const clock={value:0},prints=new Snowprints()
  const footsteps={value:Array.from({length:4},()=>new T.Vector3())}
  sun.shadow.radius=2.18
  sun.shadow.bias=-.000165
  sun.shadow.normalBias=.026
  const bounce=new T.DirectionalLight(0xffdfac,.58)
  bounce.position.set(-11,6,16)
  scene.add(bounce)
  let last,previous,season,previousPrep
  const illuminate=(time,phase,menu=false)=>{
    const choice=view.options.weather
    const history=view.aftermath.weather
    const snow=Number(choice===2)
    const shower=choice===1?(menu?1:history.rain(time)):0
    const rain=T.MathUtils.smoothstep(shower,0,.33)
    view.rainfall=shower
    paint.climate.value.set(rain,snow)
    if(view.land!==last) {
      last=view.land
      weather(last.scene,clock,footsteps,prints,last.lamps,passes,last.signals,view.volley.scorches)
    }
    const replay=view.director.replay,stage=replay??view
    const allies=menu?[]:stage.allies
    last.wake.update(allies,stage.b.hero)
    if(!menu){
      if(snow){
        if(replay)prints.review(time)
        else prints.update(view,time)
      }else if(!view.director.active&&prints.game)prints.clear()
    }
    for(let i=0;i<footsteps.value.length;i++){
      const point=allies[i]?.root.position
      footsteps.value[i].set(point?.x??0,point?.z??0,point?1:0)
    }
    const p=max(0,min(3,phase*3)),i=min(2,Math.floor(p)),k=p-i
    const a=light[i],b=light[i+1]
    const dye=(target,j)=>target.copy(a[j]).lerp(b[j],k)
    const value=j=>mix(a[j],b[j],k)
    if(previous!==p || season!==rain+2*snow) {
      dye(sun.color,0)
      sun.intensity=value(1)
      sun.position.set(value(8),value(9),value(10))
      paint.mountainKey.value.copy(sun.position).normalize()
      paint.sunHeight.value=T.MathUtils.smoothstep(p,1.98,3.)
      dye(hemisphere.color,2)
      dye(hemisphere.groundColor,3)
      dye(scene.fog.color,5)
      dye(skyUniforms.low.value,6)
      dye(skyUniforms.high.value,7)
      skyUniforms.phase.value=phase
      sunPath(skyUniforms.sunDirection.value,stand,phase)
      bounce.intensity=mix(.54,.18,phase)
      view.renderer.shadowMap.needsUpdate=true
      if(rain||snow){
        sun.intensity*=1-(passes?.17:.36)*rain-.26*snow
        sun.color.lerp(overcast,(passes?.16:.38)*rain+.13*snow)
        hemisphere.color.lerp(ice,.41*rain+.61*snow)
        hemisphere.groundColor.lerp(silver,.26*rain+.47*snow)
        scene.fog.color.lerp(overcast,.43*rain+.24*snow)
        bounce.intensity*=1-.44*rain-.22*snow
      }
      season=rain+2*snow
      previous=p
    }
    // Follow the arriving cloud front without filtering the panorama every frame.
    ambient(phase,snow?2:Math.round(rain*4)/4,value(4))
    const dusk=T.MathUtils.smoothstep(phase,.56,.99)
    const key=paint.mountainKey.value, height=max(.54,key.y)
    paint.cloudLayer.value.set(key.x/height,key.z/height,time,(1-.85*dusk)*(1-.84*rain-.61*snow))
    clock.value=paint.breeze.value=time
    range(time,dusk,phase)
    fall(time,snow,rain,view.director.camera)
    const firstWave=!menu && view.b.wave===0 && view.b.state==='active'
    flock(rain,firstWave?time-view.b.started-2.67:0)
    showers(view,shower,snow)
    wisps(last)
    const level=max(rain*.51,snow*.31,dusk)
    const prep=menu?rain+snow:history.shelter(time,view.b.alerts)
    if(prep!==previousPrep)view.renderer.shadowMap.needsUpdate=true
    previousPrep=prep
    last.setDusk(level,time,prep)
    last.lamps.setDusk(level,time)
  }
  // These textures reach the shaders through uniforms, outside the
  // scene graph. The lamp palette is reused when the context returns.
  illuminate.releaseTextures=()=>{
    ambient.dispose()
    releaseMaterials()
    prints.map.dispose()
    view.land.lamps.pools.dispose()
    paint.field.value.dispose()
    paint.surfaceAtlas.value?.dispose()
  }
  illuminate.dispose=()=>{
    restoreExtras()
    ambient.dispose()
    releaseMaterials()
    prints.map.dispose()
    view.land.lamps.dispose()
  }
  return illuminate
}
