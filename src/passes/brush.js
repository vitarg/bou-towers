import {paint} from '../argun/surfaces.js'

// Needles and wood have different geometry. Apply one world-space gust
// to both of them, including the small trees on the rock shelves.
function forestWind(shader,needles){
  const bend=needles?`
    vec2 push=gale(instanceMatrix[3].xz,position.y*position.y*instanceMatrix[1].y,seconds);
    vec2 right=instanceMatrix[0].xz,forward=instanceMatrix[2].xz;
    transformed.x+=dot(right,push)/dot(right,right);
    transformed.z+=dot(forward,push)/dot(forward,forward);
  `:`
    transformed.xz+=gale(strata.xy,strata.z,seconds);
  `
  shader.vertexShader=`
    uniform vec2 climate;
    ${needles?'':'attribute vec3 strata;'}
    vec2 gale(vec2 foot,float leverage,float time){
      float wind=time*1.41-dot(foot,vec2(.73,.24));
      float gust=.65*sin(wind)+.35*sin(.54*wind+foot.y-.61);
      float wave=sin(time*2.83-foot.x*.43-.31*foot.y);
      return leverage*vec2(.89+.41*wave,.31)*(.012+.031*climate.x)*(.46+gust);
    }
  `+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n'+bend)
}

// A little melt-water stays in the vertical seams and saxifrage takes root
// in the less exposed shelves. Only the upward faces retain old snow.
export function passSurface(shader,name){
  if(name==='trunks'||name==='boughs')forestWind(shader,name==='boughs')
  if(name==='track') {
    // Reflected light from the river reaches the shaded turn after the arch.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float fill=1.-smoothstep(.85,5.15,length(place.xz-vec2(-8.66,-3.65)));
      outgoingLight+=diffuseColor.rgb*vec3(.21,.24,.31)*fill*(1.-late*.64);
      #include <opaque_fragment>`)
  }
  if(!['crags','ground','boughs','arch','rocks'].includes(name))return
  const leaves=name==='boughs'
  const ground=name==='ground'
  const rock=name==='crags'||name==='rocks'
  shader.uniforms.evening=paint.sunHeight
  shader.fragmentShader='uniform float evening;\n'+shader.fragmentShader
    .replace('#include <alphatest_fragment>',`
      {
        vec3 face=normalize(cross(dFdx(place),dFdy(place)));
        vec2 mapUV=vec2(place.x-.32*place.y,place.z-.57*place.y);
        vec3 patchy=texture2D(flecks,mapUV*.092).rgb-.5;
        vec3 grit=texture2D(flecks,mapUV*.34+patchy.rg*.07).rgb-.5;
        float plane=face.y+.32*patchy.r+.39*grit.g;
        float upper=smoothstep(.15,.83,plane);
        float basin=smoothstep(3.,9.,-place.z);
        float line=2.66+1.17*patchy.r+1.46*grit.g+.59*patchy.b;
        float altitude=place.y+basin*2.7;
        float ice=smoothstep(8.82,10.19,line+altitude);
        ${name==='arch'?`
          float dark=smoothstep(.03,.24,patchy.r+grit.r*.47+grit.g*.28);
          float wall=1.-smoothstep(.046,.22,place.y);
          float lichen=dark*(.016+.81*wall+.34*smoothstep(.26,.35,place.y));
          diffuseColor.rgb=mix(diffuseColor.rgb*1.52,vec3(.083,.166,.039)*(1.+.74*grit.b),lichen);`:''}
        ${rock?`
          float dark=smoothstep(.043,.31,patchy.r+grit.r*.51+grit.g*.37);
          float mats=clamp(upper*.84+.32*basin+.62*patchy.g+.31*grit.b,0.,1.);
          float growth=mats*(.18+.91*dark)*1.072;
          vec3 moss=mix(vec3(.021,.055,.029),vec3(.143,.214,.043),upper);
          diffuseColor.rgb=mix(diffuseColor.rgb,moss*(1.+.81*grit.g),min(.91,growth));
          float fissure=1.-smoothstep(.0,.047,abs(.74*patchy.g+.26*grit.g+.17*grit.b));
          float edge=1.-smoothstep(.0,.063,abs(.8*patchy.g+.27*grit.g-.093));
          diffuseColor.rgb*=1.-.33*fissure+.23*edge;
          diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.59,.65),(.6175+.931*patchy.r));`:''}
        ${ground?`
          float patchwork=.51*patchy.r+.36*grit.g;
          ice*=smoothstep(.89,2.1,relief.y+.25*patchwork)*(.52+basin*.41);
          ice*=smoothstep(-.28,.197,patchwork+.14);
        `:''}
        ${leaves?`
          upper*=smoothstep(.18,.48,vMapUv.y)*.65;
          ice*=smoothstep(.97,4.27,place.y);`:''}
        vec3 frost=vec3(.598,.718,.793)*(.89+.41*grit.g+.18*grit.b);
        diffuseColor.rgb=mix(diffuseColor.rgb,frost,upper*ice*(1.-climate.y));
      }
      #include <alphatest_fragment>`)
  if(rock)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    {
      vec3 eye=normalize(cameraPosition-place);
      vec3 face=normalize(cross(dFdx(place),dFdy(place)));
      vec3 ridge=texture2D(flecks,vec2(place.x+place.z*.67,place.y)*vec2(.34,.11)).rgb-.5;
      float plane=smoothstep(.051,.84,face.y+.36*ridge.g);
      float strip=smoothstep(.04,.31,ridge.r+.39*ridge.g+.18*ridge.b);
      float angle=1.-clamp(dot(eye,face),0.,1.);
      float spray=1.-smoothstep(1.38,4.43,length(place.xz-vec2(-2.31,-8.84)));
      float wet=max(.4085+.48*climate.x,spray);
      vec3 light=normalize(vec3(-.57,.72,.28));
      float sheen=pow(max(.0,dot(face,normalize(eye+light))),16.);
      vec3 reflection=vec3(.092,.18,.233)*(strip*.67+.12)*(plane*.16+angle*angle);
      outgoingLight+=(reflection+sheen*vec3(.38,.51,.51)*strip)*wet*(1.-evening*.68);
    }
    #include <opaque_fragment>`)
}
