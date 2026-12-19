// Overnight frost survives on the high ledges and in the shade of the
// spruces. Nearer the water the same small flakes glint only against the sun.
const ridge=/*glsl*/`
  vec3 frostFace=normalize(cross(dFdx(place),dFdy(place)));
  vec2 slopeUV=vec2(place.x-.31*place.y,place.z+.72*place.y);
  vec3 frost=texture2D(flecks,slopeUV*.117).rgb-.5;
  float pockets=place.y+frost.r*1.52+frost.g*.78+frost.b*.39;
  float shelf=smoothstep(.35,.91,frostFace.y+.39*frost.g+.23*frost.b);
  float cold=smoothstep(1.74,4.68,pockets)*smoothstep(4.4,11.1,-place.z);
  float snowDust=(.073+.45*shelf)*cold*smoothstep(-.17,.23,frost.r+.61*frost.g);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.558,.707,.831),snowDust*(1.-climate.x));
`
const steps=/*glsl*/`
  vec3 worn=texture2D(flecks,place.xz*.243).rgb-.5;
  float edgeIce=smoothstep(.613,1.3,abs(relief.x)+.31*worn.g+.42*worn.r);
  diffuseColor.rgb*=mix(vec3(.942,1.,1.053),vec3(.744,.81,.94),edgeIce*.63);
`
const masonry=/*glsl*/`
  vec3 salt=texture2D(flecks,vec2(place.x+.47*place.z,place.y)*.234).rgb-.5;
  float seam=smoothstep(.237,.54,salt.r+.47*salt.g+.45*salt.b);
  float soot=smoothstep(2.4,3.8,place.y);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.77,.819,.934),soot);
  diffuseColor.rgb+=vec3(.063,.078,.073)*seam;
`
const glitter=/*glsl*/`
  vec3 reflectedSun=reflect(normalize(place-cameraPosition),normalize(cross(dFdx(place),dFdy(place))));
  float catchLight=smoothstep(.07,.86,dot(reflectedSun,winterKey));
  vec3 pin=texture2D(flecks,place.xz*.79+place.y*.29).rgb;
  float sparks=smoothstep(.832,.978,pin.b)*smoothstep(.41,.78,pin.r+.28*pin.g);
  outgoingLight+=vec3(.779,.956,1.)*sparks*(.08+catchLight)*(1.-climate.x);
`

const frost={crags:ridge,ground:ridge,track:steps,arch:masonry}
export function frostSurface(shader,name,key){
  const before=frost[name]
  if(before)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',
    before+'\n#include <alphatest_fragment>')
  if(name==='rocks'||name==='glaze'||name==='drift'){
    shader.uniforms.winterKey=key
    shader.fragmentShader='uniform vec3 winterKey;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',glitter+'\n#include <opaque_fragment>')
  }
}
