import * as T from 'three'
import {brush,paint} from './surfaces.js'
import {windGLSL} from './wind.js'

// A treatment belongs to the triangles composing a piece. The roof tiles,
// cloth, rough stone and joinery still render together in a single draw.
export const finish={plain:0,stone:1,wall:2,slab:3,wood:4,slate:5,cloth:6,clay:7}

const limestone=/* glsl */`
  vec3 block(vec3 p,vec3 world,vec3 shade,float kind){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 axis=abs(n);
    vec2 uv=axis.y>max(axis.x,axis.z)?world.xz:
            axis.x>axis.z?vec2(world.z,-world.y):vec2(world.x,-world.y);
    vec3 wear=mottling(uv*.74+.39);
    vec3 grains=mottling(uv*1.93+.63);
    vec2 stoneUV=uv*.57+wear.bg*.023+wear.r*.099;
    vec3 rock=swatch(vec2(1.),stoneUV);
    vec3 tone=rock*vec3(1.59,2.4,4.2);
    float lime=.98+.32*grains.g+.18*grains.b+.42*wear.r;
    vec3 colour=shade*mix(vec3(1.),tone,.73)*lime;
    // A restrained running bond on the large plastered gables. Smaller
    // stones on corners and parapets are individual pieces of geometry.
    if(kind>1.5 && kind<2.5 && axis.y<.59){
      vec2 course=uv*vec2(2.57,5.25)+.032*wear.rg+.019*grains.gr;
      float row=floor(course.y);
      course.x+=.47*mod(row,2.)+.059*floor(row*.8);
      vec2 id=floor(course), local=fract(course);
      float depth=fract(sin(dot(id,vec2(23.51,55.76)))*2103.5);
      vec2 edge=min(local,1.-local);
      vec2 width=clamp(fwidth(course),vec2(.007),vec2(.24));
      vec2 seam=1.-smoothstep(vec2(.0),width+vec2(.028,.048),edge);
      float mortar=max(seam.x,seam.y);
      colour*=mix(.85,1.14,depth);
      colour*=1.+.21*(1.-smoothstep(.04,.15+width.y,abs(local.y-.092)))*(1.-mortar);
      colour=mix(colour,vec3(.18,.123,.078)*lime,.52*mortar);
    }
    if(kind>2.5){
      float wet=1.-smoothstep(-.037,.18,p.y+.046*grains.g+.029*wear.r);
      colour*=mix(vec3(1.),vec3(.53,.49,.43),wet*.86);
      colour=mix(colour,vec3(.109,.13,.048),wet*.33*smoothstep(-.18,.34,wear.r+grains.g));
    }else{
      colour*=.78+.22*smoothstep(.04,.77,world.y+wear.g*.14);
    }
    return colour;
  }
`

export function craft(material,kind='building') {
  material.customProgramCacheKey=()=>'valley-'+kind
  material.onBeforeCompile=shader=>{
    const fixed=kind==='plinth'
    Object.assign(shader.uniforms,paint)
    shader.vertexShader=`
      uniform float breeze;
      varying vec3 facePoint,court;
      varying float surfaceKind;
      ${fixed?'':'attribute float finishType;'}
      ${kind==='flag'?windGLSL:''}
    `+shader.vertexShader.replace('#include <project_vertex>',`
        ${kind==='flag'?`
        // The staff and brass cap share the draw with the cloth.
        float span=max(0.,-position.x-.064);
        float wave=gust(breeze-.32,modelMatrix[3].xz);
        float twist=breeze*4.15+position.x*9.1+position.y*1.77;
        float crease=sin(twist)+.39*sin(twist*1.9+position.y*5.7);
        transformed.z+=span*(crease*(.067+.084*wave)+.06*cos(breeze*1.43)+.28*wave);
        transformed.y+=span*(.036*cos(twist)+.039*sin(twist*.57)+.1*wave);
        transformed.x+=span*(.04*abs(crease)+.077*wave);`:''}
        vec4 spot=vec4(transformed,1.);
        facePoint=transformed;
        #ifdef USE_INSTANCING
          spot=instanceMatrix*spot;
        #endif
        court=(modelMatrix*spot).xyz;
        surfaceKind=${fixed?'3.':'finishType'};
        #include <project_vertex>`)
    shader.fragmentShader=brush+limestone+`
      uniform float sunHeight;
      uniform vec2 climate;
      varying vec3 facePoint,court;
      varying float surfaceKind;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(surfaceKind>.5 && surfaceKind<3.5){
          diffuseColor.rgb=block(facePoint,court,diffuseColor.rgb,surfaceKind);
        }else if(surfaceKind>3.5){
          vec3 slope=normalize(cross(dFdx(facePoint),dFdy(facePoint)));
          vec3 axis=abs(slope);
          vec2 uv=axis.y>max(axis.x,axis.z)?facePoint.xz:
            axis.x>axis.z?vec2(facePoint.z,-facePoint.y):vec2(facePoint.x,-facePoint.y);
          vec3 tint=mottling(uv*.82+.13);
          vec3 dye=mottling(uv*1.79+.41);
          if(surfaceKind<4.5){
            vec2 grain=surfaceKind>4.12?uv.yx:uv;
            vec3 cut=mottling(grain*vec2(.31,2.7)+tint.rg*.07);
            diffuseColor.rgb*=1.14+.62*cut.r+.55*cut.g+.47*dye.r+.19*cut.b;
          }else if(surfaceKind<5.5){
            float row=floor(uv.y*11.36);
            float joint=uv.x*4.7+row*.43+tint.g*.035;
            float w=min(.35,max(.04,fwidth(joint)*.73));
            float between=1.-smoothstep(.01,.02+w,abs(fract(joint)-.5));
            float tile=fract(sin(dot(vec2(row,floor(joint+.5)),vec2(23.623,13.752)))*1218.);
            diffuseColor.rgb*=.87+.34*tile+.46*tint.r+.27*dye.g-.5*between;
          }else if(surfaceKind<6.5){
            float warp=sin(uv.x*37.+tint.r*1.74)*.085+.09*sin(uv.x*21.-uv.y);
            diffuseColor.rgb*=1.18+warp+.42*tint.g+.34*dye.b;
          }else{
            float glaze=.15*sin(uv.y*183.);
            diffuseColor.rgb*=1.+glaze+tint.r*.48+dye.g*.56;
          }
        }`)
      .replace('#include <opaque_fragment>',`
        vec3 facade=inverseTransformDirection(normal,viewMatrix);
        if(climate.y>.0){
          vec3 flake=mottling(court.xz*.41+.14*court.y);
          float surface=smoothstep(.436,.95,facade.y+flake.g*.31+flake.r*.4);
          float amount=surface*smoothstep(.051,.24,court.y);
          vec3 snow=vec3(.674,.78,.863)*(.96+.29*flake.g+.114*flake.b);
          vec3 dressed=outgoingLight/(diffuseColor.rgb+vec3(.027));
          outgoingLight=mix(outgoingLight,snow*min(dressed,vec3(1.13)),climate.y*amount*.93);
        }
        outgoingLight*=mix(vec3(1.),vec3(.74,.772,.81),climate.x);
        float warm=.10+.14*max(0.,dot(facade,normalize(vec3(-.69,.55,.3))));
        outgoingLight+=diffuseColor.rgb*warm*vec3(1.,.817,.57)*(1.-sunHeight);
        #include <opaque_fragment>`)
  }
  return material
}

// Each irregular wedge has a sunk foot, a shoulder and a chipped perimeter.
// The middle of the ring stays open and grass can grow through it.
export function stoneCircle() {
  const pos=[],rgb=[]
  let seed=9039429
  const rnd=(a,b)=>a+(b-a)*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function tri(p,q,r,base,a,b=a,c=a){
    pos.push(...p,...q,...r)
    for(const k of [a,b,c])rgb.push(base.r*k,base.g*k,base.b*k)
  }
  const count=16,span=Math.PI*2/count
  const angle=Array.from({length:count},(_,i)=>span*(i+rnd(-.113,.113)))
  angle.push(angle[0]+Math.PI*2)
  const palette=[0xc0ad8e,0xb7a58f,0xcbbaa4,0xab9c89,0xcbbb9d,0xc5b296]
  for(let i=0;i<count;i++){
    const tint=new T.Color(palette[i%palette.length]).multiplyScalar(rnd(.86,1.14))
    const a=angle[i]+.005,b=angle[i+1]-.005
    const inside=rnd(.908,.936),outside=rnd(1.18,1.214)
    const h=rnd(.143,.186),lean=rnd(-.02,.022),skew=rnd(-.021,.022)
    const at=(u,v,y)=>{
      const theta=a+u*(b-a)
      const radius=inside+v*(outside-inside)
      return [Math.sin(theta)*radius,y+lean*(u-.5)+skew*(v-.5),Math.cos(theta)*radius]
    }
    const poly=[[0,.86],[.085,1],[.914,1],[1,.87],[1,.129],[.934,0],[.055,0],[0,.1]]
    const edge=poly.map(([u,v])=>{
      const bevel=rnd(.065,.105)
      const du=rnd(-.013,.014),dv=rnd(-.02,.02)
      return [at(u,v,-.054),at(u+du,v+dv,h-rnd(.024,.043)),at(u*(1.-bevel)+bevel*.5,v*.842+.079,h+rnd(-.006,.005))]
    })
    for(let j=0;j<edge.length;j++){
      const l=edge[j],r=edge[(j+1)%edge.length]
      tri(l[0],r[0],l[1],tint,.48,.47,.91)
      tri(l[1],r[0],r[1],tint,.91,.47,.96)
      tri(l[1],r[1],l[2],tint,1.14,1.14,1.25)
      tri(l[2],r[1],r[2],tint,1.25,1.14,1.25)
      tri(l[2],r[2],at(.52,.46,h+.006),tint,1.03,1,1.07)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  return geo
}
