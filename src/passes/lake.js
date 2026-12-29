import * as T from 'three'
import {WaterGrid} from '../argun/water-grid.js'
import {ramp} from '../terrain.js'
import {disturbance} from '../argun/rapids.js'
import {waterReflection} from '../argun/reflections.js'
import {paint} from '../argun/surfaces.js'
import {axis,reach} from './basin.js'

// The current fans out from each impact before it turns west. The direction
// and age of a ripple are continuous even where the two splashes overlap.
export function lake(scene,waterY,riverTime,hits,wake){
  const water=new WaterGrid()
  const cross=32,point=water.strip(cross+1,true)
  const {min,max,hypot,sin}=Math
  for(let i=0;i<=152;i++){
    const x=-12.6+.096*i
    const center=axis(x),width=reach(x)
    for(let j=0;j<=cross;j++){
      const u=(2*j/cross-1)*(1+.39/width)
      const z=center+u*width
      let d=30,foam=0
      for(const [px,pz,r] of hits) {
        const dist=hypot((x-px)*.82,z-pz)
        d=min(d,dist)
        foam=max(foam,ramp(r*1.71,r*.41,dist))
      }
      const y=waterY-.17*ramp(-11.46,-12.63,x)+foam*.076+.009*sin(18*x+z*13)
      point(x,y,z,u,foam,d)
    }
  }
  const mat=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,ior:1.333,roughness:.17})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,wake.mirror,{
      riverTime,field:paint.field,sunHeight:paint.sunHeight,
      trails:wake.trails,trailCount:wake.count,
    })
    shader.vertexShader='varying vec3 world; uniform float riverTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.y+=(.014+color.g*.058)*sin(13.*color.b-riverTime*6.);
        transformed.y+=.038*color.g*sin(16.*position.x+riverTime*9.);
        world=transformed;`)
    shader.fragmentShader=`
      varying vec3 world;
      uniform sampler2D field;
      uniform float riverTime,sunHeight;
      ${disturbance}
      ${waterReflection}
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        float t=riverTime;
        float fall=vColor.g;
        float wave=vColor.b;
        float bank=smoothstep(.72,1.04,abs(vColor.r));
        float bend=smoothstep(3.9,6.54,-world.x);
        float deep=(1.-bank)*(1.-bend)*(1.-fall);
        vec2 flow=mix(vec2(.63*world.x+.14*world.z,wave*1.17-.84*t),vec2(vColor.r,-world.x-1.42*t),bend);
        vec3 pool=texture2D(field,world.xz*.096).rgb-.5;
        vec3 curl=texture2D(field,flow*vec2(.23,.36)+.18*pool.rg).rgb-.5;
        vec3 grains=texture2D(field,flow*vec2(.68,.75)+.22*curl.rg).rgb-.5;
        float filaments=abs(curl.r+.33*grains.r+.17*curl.g-.07);
        float lace=1.-smoothstep(.006,.061,filaments);
        float flecks=smoothstep(.08,.38,grains.g+.38*grains.b+.42*curl.g);
        float swell=sin(wave*13.+curl.g*4.+3.1*grains.r-t*6.);
        float foam=clamp(fall*(.94+.5*curl.r+.8*grains.g+.62*flecks+.57*lace)
                    +(.31*bank+.25*bend+.14*swell)*(.37*lace+flecks),0.,1.);
        vec2 deflection=disturb(world.xz,grains,curl,lace,flecks,foam);
        vec3 jade=mix(vec3(.002,.047,.067),vec3(.014,.455,.37),clamp(.61+pool.r*.91+curl.r*.47-.91*bank,0.,1.));
        diffuseColor.rgb=mix(jade,vec3(.83,.96,1.),foam);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.73,foam);`)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec2 drift=(curl.rg*.44+grains.rb*.39+pool.rg*.11)*(.67+fall*1.6);
        drift*=1.-.7*deep;
        drift+=deflection;
        vec3 up=normalize(vec3(drift.x,1.,drift.y+.046*swell));
        normal=normalize(mat3(viewMatrix)*up);
      `)
      .replace('#include <opaque_fragment>',`
        vec3 dir=normalize(world-cameraPosition);
        vec3 reflected=reflect(dir,up);
        float reach=clamp((-9.-world.z)/min(-.02,reflected.z),0.,5.);
        float ridge=world.x+reach*reflected.x;
        float ribbon=1.-smoothstep(.23,1.68,abs(ridge+2.42+.41*grains.g));
        vec3 sky=mix(vec3(.048,.116,.14),vec3(.39,.75,.9),ribbon*(1.-bend));
        vec3 glint=(.016+.069*flecks+.079*lace)*vec3(.47,.99,1.);
        outgoingLight+=(glint+vec3(.005,.041,.067)+foam*vec3(.19,.27,.25))*(1.-.52*sunHeight);
        outgoingLight=waterLight(outgoingLight-totalSpecular,sky*(1.-.64*sunHeight),world,up,foam,.48*deep);
        outgoingLight+=reflectedLight.directSpecular;
        #include <opaque_fragment>`)
  }
  water.mesh(scene,mat,'plunge-pool')
}
