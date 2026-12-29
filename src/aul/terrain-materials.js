import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk } from 'three'
import { finishMaterial } from '../argun/materials.js'
import { windGLSL } from '../argun/wind.js'
import { riverGLSL, currentGLSL } from './river.js'

// Keep wet and dry ground in a single draw. The water mask belongs to the
// original vertices so the ford remains flush with the road on both banks.
export function riverbed(uniforms){
  const material=new MeshPhysicalMaterial({vertexColors:true,roughness:.96})
  material.addEventListener('dispose',()=>uniforms.shore.value.dispose())
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='attribute vec3 strata; varying vec3 channel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n channel=strata;')
    shader.fragmentShader=riverGLSL+shader.fragmentShader.replace('#include <lights_physical_fragment>',/*glsl*/`
      if(grainPoint.z>9.9){
        vec3 litter=texture2D(field,grainPoint.xz*.173).rgb-.5;
        diffuseColor.rgb*=1.+smoothstep(9.9,11.6,grainPoint.z)*dot(litter,vec3(.39,.48,.22));
      }
      ${currentGLSL}
      ${ShaderChunk.lights_physical_fragment.replace('material.ior = ior;', 'material.ior = mix(ior,1.333,cover);')}
    `).replace('#include <opaque_fragment>',`
      // An object occludes the sky in this direction. Replace the sky
      // reflection but keep direct glints from the sun and lamps.
      outgoingLight+=bankLight.a*(bankLight.rgb-reflectedLight.indirectSpecular);
      #include <opaque_fragment>
    `)
  }
  return finishMaterial(material,'land')
}

export function meadowFinish({seconds,pace,rider,wheel,contact,field,filaments}){
  const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{seconds,pace,rider,wheel,contact,field,filaments})
    shader.vertexShader=windGLSL+`
      attribute vec3 strata;
      varying vec3 fall;
      uniform float seconds,pace;
      uniform vec4 rider;
      uniform vec3 wheel,contact;
    `+shader.vertexShader.replace(
      '#include <begin_vertex>',/*glsl*/`
        #include <begin_vertex>
        fall=strata;
        if(paintLayer>=0.){
          float push=.052*sin(seconds*2.7+dot(strata.xy,downwind)*3.)+.21*gust(seconds,strata.xy);
          transformed.xz+=downwind*strata.z*push;
        }else if(paintLayer==-1.){
          bool mill=strata.z<.34;
          float phase=fract(seconds*3.12+strata.x);
          float activeJet=mill?wheel.z:pace;
          float side=sign(strata.z-.67);
          vec2 offset=vec2(cos(strata.y),sin(strata.y));
          vec2 foot=rider.xy+.43*side*rider.zw+.15*sign(offset.x)*vec2(rider.w,-rider.z);
          vec2 origin=mill?wheel.xy+vec2(.27,.12):foot;
          float y=mill?contact.z:(side>0.?contact.x:contact.y);
          if(!mill&&y< -1.)activeJet=0.;
          transformed*=activeJet*(1.6-phase);
          transformed.xz+=origin+phase*(offset*.38+(mill?vec2(.27,.06):vec2(.0,.14)-.32*rider.zw));
          transformed.y+=y+phase*(1.-phase)*(.64+.55*strata.x);
        }else if(fall.y>=0.){
          float drift=fall.y-seconds*fall.z;
          float roll=sin(7.5*drift+position.x*11.);
          float split=sin(19.*drift+position.x*24.);
          transformed.x+=fall.y*(.042*roll+.026*fall.x*split+.012*split);
          transformed.z+=.075*fall.y*fall.y*roll+.022*fall.y*split;
        }`)
    shader.fragmentShader=/*glsl*/`
      varying vec3 fall;
      uniform float seconds;
      uniform sampler2D field,filaments;
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',/*glsl*/`
      if(dyeLayer<0.)roughnessFactor=.23;
      if(dyeLayer==-2.&&fall.z>0.){
        // Use flight time along each arc so the streaks accelerate with
        // the sheet, then break into white flecks near its impact.
        vec2 column=vec2(grainPoint.x,fall.y-seconds*fall.z);
        vec3 pulse=texture2D(field,column*vec2(.73,.38)).rgb-.5;
        vec2 stream=column+vec2(.11,.14)*pulse.rg;
        vec4 foam=texture2D(filaments,stream*vec2(1.43,.67));
        vec3 spray=texture2D(field,stream*vec2(1.67,.88)).rgb-.5;
        float spill=smoothstep(.36,.98,fall.y+.22*pulse.r);
        float rim=abs(fall.x)+max(0.,fall.y)*(.47*pulse.g+.38*spray.r);
        if(rim>1.06-.22*spill)discard;
        float fizz=smoothstep(.11,.59,.56*foam.r+.67*pulse.r+.54*spray.g+.39*spill);
        vec3 water=mix(vec3(.006,.129,.19),vec3(.08,.47,.46),.48+.89*pulse.r);
        float sheet=clamp(.35*diffuseColor.r+.13*spill+.62*fizz+.26*foam.r+.21*rim*rim,0.,1.);
        diffuseColor.rgb=mix(water,vec3(.71,.91,.92),sheet);
        normal=normalize(normal+vec3(.67*pulse.g+.6*(foam.b-.5),.46*spray.r,.31*spray.g));
        roughnessFactor+=.29*sheet;
      }
      #include <lights_physical_fragment>`)
  }
  return finishMaterial(material,'land')
}
