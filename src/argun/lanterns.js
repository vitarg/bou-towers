import * as T from 'three'
import {dressCostume,standard} from './materials.js'
import {model} from '../models.js'
import {cloudShadow,paint} from './surfaces.js'

// Light grazing the planks and the road is static in world space. A single
// channel holds all the pools, independent of screen size and shadow maps.
function lightmap(lamps) {
  const size=256
  const pixels=new Uint8Array(size*size)
  for(const [x,,z] of lamps) {
    const u=(x/40+.5)*size-.5,v=(z/40+.5)*size-.5
    const radius=Math.sqrt(8.4)*size/40
    const left=Math.max(0,Math.ceil(u-radius)),right=Math.min(size-1,u+radius)
    const top=Math.max(0,Math.ceil(v-radius)),bottom=Math.min(size-1,v+radius)
    for(let i=top;i<=bottom;i++)for(let j=left;j<=right;j++){
      const d2=((j-u)**2+(i-v)**2)*(40/size)**2
      const power=Math.max(0,1-d2/8.4)**2/(1+d2*1.35)
      const n=i*size+j
      pixels[n]=Math.min(255,pixels[n]+255*power)
    }
  }
  const tex=new T.DataTexture(pixels,size,size,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// Evaluate the same microfacet lobe as the sun, only in lit patches.
// Faces away from the source receive a little bounced diffuse light.
function lamplight(count){
  return /*glsl*/`
    vec3 here=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 viewDir=normalize(vViewPosition);
    vec3 reflected=vec3(0.);
    for(int i=0;i<${count};i++){
      vec3 ray=lampPositions[i]-here;
      float d=dot(ray,ray);
      if(d>=9.)continue;
      vec3 dir=mat3(viewMatrix)*ray*inversesqrt(max(d,.0001));
      float reach=1.-d/9.;
      float power=reach*reach/(1.+d*1.35);
      float cosine=max(0.,dot(normal,dir));
      vec3 gloss=BRDF_GGX(dir,viewDir,normal,material);
      reflected+=power*((.14+.86*cosine)*material.diffuseContribution
                          +min(vec3(1.48),PI*cosine*gloss));
    }
    outgoingLight+=reflected*lampPower*vec3(2.85,1.26,.372);
  `
}

// Adding scene lights would also shade every tree and every mountain face.
function litCostume(base,positions,power,hit){
  const copy=base.isMeshLambertMaterial?standard(base):base.clone()
  if(hit)copy.emissiveIntensity=0
  copy.customProgramCacheKey=()=>'roadside-'+positions.length
  copy.onBeforeCompile=shader=>{
    shader.uniforms.strike={value:hit}
    shader.uniforms.field=paint.field
    shader.fragmentShader='uniform sampler2D field;\n'+shader.fragmentShader
    cloudShadow(shader,'cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz')
    shader.uniforms.lampPower=power
    shader.uniforms.lampPositions={value:positions}
    shader.fragmentShader=`uniform vec3 lampPositions[${positions.length}];uniform float lampPower,strike;\n`+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        // A brief grazing highlight leaves dark cloth, brass and leather
        // distinguishable even with the camera right next to a rider.
        if(strike>0.){
          float rim=1.-abs(dot(normal,normalize(vViewPosition)));
          vec3 warmth=vec3(.85,.265,.058)*strike;
          outgoingLight+=warmth*(.082+.41*rim*rim+.58*diffuseColor.rgb+.42*outgoingLight);
        }
        if(lampPower>0.){
          ${lamplight(positions.length)}
        }
        #include <opaque_fragment>`)
  }
  return dressCostume(copy)
}

export function lanterns(scene,wood,posts,spanLights) {
  const places=[]
  // The posts at the ends of the bridge take precedence over the next fence.
  for(const site of posts) {
    if(!places.some(([x,,z])=>Math.hypot(site[0]-x,site[2]-z)<2.6))places.push(site)
  }
  const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,emissive:0xff9a32,emissiveIntensity:0})
  const lights=new T.InstancedMesh(model('bridge-glass'),glass,places.length)
  const matrix=new T.Matrix4()
  lights.name='road-lanterns'
  for(const [i,[x,y,z]] of places.entries()) {
    matrix.makeTranslation(x,y+.143,z)
    wood.stamp(model('bridge-lantern'),matrix)
    lights.setMatrixAt(i,matrix)
  }
  scene.add(lights)
  const pools=lightmap(places),amount={value:0}
  const positions=places.map(([x,y,z])=>new T.Vector3(x,y+.143,z))
  const palette=new Map()
  return {
    bridge:positions.slice(0,spanLights),
    palette,pools,
    tint(base,hit=0){
      if(!palette.has(base))palette.set(base,litCostume(base,positions,amount,hit))
      return palette.get(base)
    },
    amount,
    setDusk(level,seconds) {
      amount.value=level*(1+.024*Math.sin(6.7*seconds)+.019*Math.sin(11.25*seconds))
      glass.emissiveIntensity=amount.value*4.9
    },
    illuminate(shader,structure=false) {
      shader.uniforms.lampField={value:pools}
      shader.uniforms.lampPower=amount
      if(structure){
        shader.uniforms.lampPositions={value:positions}
        shader.fragmentShader=`uniform vec3 lampPositions[${positions.length}];\n`+shader.fragmentShader
      }
      shader.fragmentShader='uniform sampler2D lampField;uniform float lampPower,strike;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          if(lampPower>0. && place.y<${structure?'4.':'1.6'}){
            float light=texture2D(lampField,place.xz/40.+.5).r*lampPower;
            ${structure?`if(light>.001){${lamplight(positions.length)}}`:`
              float facing=1.-.91*smoothstep(.22,.62,place.y);
              light*=1.-.55*climate.y;
              outgoingLight+=(diffuseColor.rgb+vec3(.132))*vec3(1.63,.67,.193)*light*facing;`}
          }
          #include <opaque_fragment>`)
    },
    dispose(){
      for(const copy of palette.values())copy.dispose()
      palette.clear()
      pools.dispose()
    },
  }
}
