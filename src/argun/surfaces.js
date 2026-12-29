import * as T from 'three'

// Shared by the landscape, its rocks and the village. Channels in the small
// periodic field supply large patches, scumble and fine-grained variation.
function pigments() {
  const size=256, data=new Uint8Array(size*size*4)
  let seed=873711
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const knots=Float32Array.from({length:size*size},rand)
  const fade=x=>x*x*(3-2*x)
  function sample(x,y,n) {
    const ix=x|0, iy=y|0, m=n-1
    const a=ix&m, b=(ix+1)&m, c=(iy&m)*size, d=((iy+1)&m)*size
    const u=fade(x-ix), v=fade(y-iy)
    return (knots[c+a]*(1-u)+knots[c+b]*u)*(1-v)+(knots[d+a]*(1-u)+knots[d+b]*u)*v
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const i=(y*size+x)*4
    const a=sample(x/32,y/32,8), b=sample(x/16,y/16,16)
    const c=sample(x/8,y/8,32), d=sample(x/4,y/4,64)
    const e=sample(x/2,y/2,128), f=knots[i/4]
    data[i]=(a*.58+b*.26+c*.12+d*.04)*255
    data[i+1]=(c*.49+d*.26+e*.15+f*.1)*255
    data[i+2]=(e*.35+f*.65)*255
    data[i+3]=255
  }
  const texture=new T.DataTexture(data,size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

export const paint={
  surfaceAtlas:{value:null},
  microAtlas:{value:null},materialDetail:{value:true},
  mountainKey:{value:new T.Vector3()},sunHeight:{value:0},breeze:{value:0},
  cloudLayer:{value:new T.Vector4()},
  field:{value:pigments()},climate:{value:new T.Vector2()},wetness:{value:0},
}

// Project every surface along the sun onto the same moving patch of shade.
// The low mip softens its edge, while a second layer slowly reshapes it.
export function cloudShadow(shader,point,sampler='field'){
  shader.uniforms.cloudLayer=paint.cloudLayer
  shader.fragmentShader='uniform vec4 cloudLayer;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      vec3 receiver=${point};
      vec2 foot=receiver.xz-receiver.y*cloudLayer.xy;
      vec2 uvCloud=(foot-cloudLayer.z*vec2(.91,.28))*vec2(.0115,.009)+vec2(.688,.328);
      float mass=textureLod(${sampler},uvCloud,2.).r;
      float wisp=textureLod(${sampler},uvCloud*2.13+vec2(.43,.04+cloudLayer.z*.00053),2.).r;
      float cloudCover=smoothstep(.467,.691,mix(mass,wisp,.22));
      vec3 daylight=mix(vec3(1.075,1.048,1.018),vec3(.39,.55,.75),cloudCover);
      outgoingLight*=mix(vec3(1.),daylight,cloudLayer.w);
      #include <opaque_fragment>`)
}

export async function prepareSurfaces(url){
  // Keep the four materials in separate layers. They wrap and mip
  // independently even under grazing views of the ground, without bleed.
  const source=await new T.ImageLoader().loadAsync(url)
  const n=512, border=48, dim=n+border
  const pixels=new Uint8Array(4*n*n*4)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=dim
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const dx=source.width/2,dy=source.height/2
  const weights=Float32Array.from({length:dim},(_,i)=>{
    const x=Math.min(1,Math.min(i+.5,dim-i-.5)/border)
    return x*x*(3-2*x)
  })
  for(let layer=0;layer<4;layer++){
    ctx.drawImage(source,dx*(layer%2)+8,dy*(layer>>1)+8,dx-16,dy-16,0,0,dim,dim)
    const rgba=ctx.getImageData(0,0,dim,dim).data
    for(let y=0;y<dim;y++) for(let x=0;x<dim;x++){
      const off=4*(layer*n*n+(y%n)*n+x%n),from=(y*dim+x)*4
      const w=weights[x]*weights[y]
      for(let j=0;j<3;j++)pixels[off+j]=Math.min(255,pixels[off+j]+Math.round(w*rgba[from+j]))
      pixels[off+3]=255
    }
  }
  canvas.width=canvas.height=1
  const atlas=new T.DataArrayTexture(pixels,n,n,4)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping
  atlas.minFilter=T.LinearMipmapLinearFilter
  atlas.magFilter=T.LinearFilter
  atlas.generateMipmaps=true
  atlas.needsUpdate=true
  paint.surfaceAtlas.value?.dispose()
  paint.surfaceAtlas.value=atlas
  paint.microAtlas.value?.dispose()
  paint.microAtlas.value=null
}

// The imported towers have their own painted stone, timber and fabric.
// The source atlas has flipY=false, matching the canvas row order. Split
// its quarters before filtering so the mortar cannot bleed onto the flag.
let towerSheet
export function registerTowerPaint(image){
  towerSheet=image
}

function towerPixels(size){
  if(!towerSheet)return
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return
  ctx.drawImage(towerSheet,0,0,size,size)
  const data=ctx.getImageData(0,0,size,size).data
  canvas.width=canvas.height=1
  return data
}

// RGB is a tangent-space normal, A is dry roughness. These are linear data,
// never sRGB. One filtered lookup supplies both maps, even on mixed meshes.
// The first four layers match the turf, road, slate and limestone swatches.
export function reliefAtlas(){
  const {data:field,width:n}=paint.field.value.image
  const source=paint.surfaceAtlas.value?.image.data
  const tower=towerPixels(2*n),layers=tower?12:8
  const linear=Float32Array.from({length:256},(_,i)=>new T.Color().setRGB(i/255,0,0,T.SRGBColorSpace).r)
  const luminance=(rgb,i)=>.2126*linear[rgb[i]]+.7152*linear[rgb[i+1]]+.0722*linear[rgb[i+2]]
  const height=new Float32Array(n*n),data=new Uint8Array(layers*n*n*4)
  const wave=Float32Array.from({length:n},(_,i)=>Math.sin(i*2*Math.PI*32/n))
  const mask=n-1
  for(let layer=0;layer<layers;layer++){
    // Sample a 2x2 footprint of the 512px painting. Grain and weave are
    // periodic in both directions, including at the central differences.
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const t=y*n+x,i=t*4
      const wash=field[i]/255-.5,grain=field[i+1]/255-.5,tooth=field[i+2]/255-.5
      let h
      if(layer<4){
        const k=4*((layer*n+y)*4*n+x*2)
        const l=source?(luminance(source,k)+luminance(source,k+4)+luminance(source,k+8*n)+luminance(source,k+8*n+4))*.25:.25+wash
        h=Math.sqrt(l)+.11*grain+.058*tooth
      }else if(layer>=8){
        const k=4*((y+(layer>=10?n:0))*2*n+x+(layer%2)*n)
        h=Math.sqrt(luminance(tower,k))+.13*grain+.04*tooth
      }else if(layer===4){ // long fibres, with small deviations around knots
        h=wash*.33+grain*.14+.079*Math.sin(x*2*Math.PI*24/n+wash*7)
      }else if(layer===5){ // crossed threads
        h=.051*wave[x]*wave[y]+.047*tooth+.15*grain
      }else if(layer===6){ // pebbled leather
        h=.22*grain+.06*tooth+.36*wash
      }else{ // brushed metal
        h=.041*tooth+.026*wave[y]+.11*wash
      }
      height[t]=h
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const t=y*n+x,i=4*(layer*n*n+t)
      const dx=height[y*n+((x-1)&mask)]-height[y*n+((x+1)&mask)]
      const dy=height[((y-1)&mask)*n+x]-height[((y+1)&mask)*n+x]
      const scale=1/Math.sqrt(1+dx*dx+dy*dy)
      data[i]=Math.round(127.5*(1+dx*scale))
      data[i+1]=Math.round(127.5*(1+dy*scale))
      data[i+2]=Math.round(127.5*(1+scale))
      const polish=height[t]-(layer<4?.32:layer>=8?.52:0)
      data[i+3]=Math.round(255*T.MathUtils.clamp(.89-.38*polish+.27*(field[t*4+1]/255-.5),.57,1))
    }
  }
  const map=new T.DataArrayTexture(data,n,n,layers)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export const brush=/*glsl*/`
  uniform highp sampler2DArray surfaceAtlas;
  uniform sampler2D field;
  vec3 swatch(vec2 tile,vec2 coord) {
    return texture(surfaceAtlas,vec3(coord,tile.x+2.*tile.y)).rgb;
  }
  vec3 mottling(vec2 coord) {
    return texture2D(field,coord).rgb-.5;
  }
  const mat2 tilt=mat2(.8,.6,-.6,.8);
  vec3 veined(vec3 p,vec3 norm,out vec2 grainUV){
    vec3 n=abs(norm);
    n*=n; n*=n;
    n/=max(.001,n.x+n.y+n.z);
    const vec2 slate=vec2(0.,1.);
    vec2 side=vec2(p.z,-p.y)*.192, top=(p.xz+vec2(.65,.0))*.181, front=vec2(p.x,-p.y)*.184;
    // Keep the normal map on the dominant facet, with the same scale and
    // offsets as the paint. Blending UVs here would stretch the rock grain.
    grainUV=n.y>max(n.x,n.z)?top:n.x>n.z?side:front;
    vec3 strata=swatch(slate,side)*n.x;
    strata+=swatch(slate,top)*n.y;
    strata+=swatch(slate,front)*n.z;
    return strata;
  }
  vec3 veined(vec3 p,vec3 norm){
    vec2 unused;
    return veined(p,norm,unused);
  }
`
const ground=/*glsl*/`
    vec2 plan=place.xz;
    vec3 broad=mottling(plan*.0625);
    vec3 fine=mottling(tilt*plan*.199+vec2(.53,.87));
    vec3 grain=mottling(plan*.435);
    float rockiness=smoothstep(.15,.83,relief.x+broad.g*.8+fine.g*.45);
    vec3 groundTint=vColor.rgb*(1.+.65*broad.r+.28*fine.r);
    float grit=.32*broad.b+.39*fine.g+.32*grain.g;
    vec2 uv=plan*.35+.13*broad.rg+.022*fine.rg;
    vec3 grass=swatch(vec2(0),uv);
    vec3 smaller=swatch(vec2(0),tilt*uv*1.68+.54);
    grass=mix(grass,smaller,clamp(.42+broad.r,.12,.87));
    vec3 reliefNormal=normalize(cross(dFdx(place),dFdy(place)));
    vec2 stoneUV;
    vec3 rocks=veined(place+vec3(broad.g,0.,broad.r)*.15,reliefNormal,stoneUV);
    vec3 canvas=mix(grass*vec3(3.92,3.62,10.3),rocks*vec3(9.,8.,6.8),rockiness);
    vec3 materialCol=groundTint*mix(vec3(1.),canvas,.64)*(1.+.5*grit);
    materialCol+=rocks*rockiness*.085;
    // A broken transition rather than a straight border between turf and trail.
    float verge=1.-smoothstep(.85,1.31,relief.y+.25*fine.g+.26*grain.r);
    materialCol=mix(materialCol,vec3(.46,.29,.118)*(1.+grit+.54*fine.r),.66*verge);
    float wet=1.-smoothstep(-.4,.15,relief.z+.17*fine.g);
    materialCol*=mix(vec3(1.),vec3(.49,.65,.76),wet);
    vec3 albedo=diffuseColor.rgb;
    diffuseColor.rgb=albedo*materialCol;
`
const track=/*glsl*/`
    vec3 coarse=mottling(place.xz*.099);
    vec3 grains=mottling(tilt*place.xz*.437);
    float trail=abs(relief.x);
    float dist=trail+.046*coarse.g+.045*grains.r+.014*grains.g;
    float rim=dist+.05*grains.g+.105*grains.b;
    if(trail<3. && rim>1.038) discard;
    float rut=abs(dist-.51);
    float wheels=1.-smoothstep(.0,.087,rut);
    float pass=1.-smoothstep(.1,.24,rut);
    float edge=smoothstep(.74,1.1,rim);
    float light=1.+coarse.r*.32+.31*grains.g+.2*grains.b;
    light-=(wheels*.29+.198*pass)*clamp(.89+coarse.g+.39*grains.r,.2,1.2);
    light+=.10*(1.-smoothstep(.0,.029,abs(rut-.105)));
    vec3 surface=vec3(.665,.347,.165)*light;
    vec2 uv=place.xz*.23+.082*coarse.rg;
    vec3 trackPaint=swatch(vec2(1,0),uv);
    vec3 tracks=swatch(vec2(1,0),tilt*uv*1.52+.33);
    surface*=mix(vec3(1.),mix(trackPaint,tracks,clamp(.54+coarse.r,0.,1.))*vec3(2.2,5.52,16.9),.62);
    surface*=mix(vec3(1.),vec3(.67,.76,.53),edge);
    diffuseColor.rgb*=trail>3. ? vColor.rgb : surface;
`
const rocks=/*glsl*/`
    vec3 f=mottling((place.xz-place.y*.49)*.34);
    vec3 w=normalize(cross(dFdx(place),dFdy(place)));
    vec3 piece=vColor.rgb;
    vec2 stoneUV;
    vec3 bevel=veined(place*1.44+vec3(f.r,.37,f.b)*.043,w,stoneUV);
    piece*=mix(vec3(1.),bevel*vec3(10.,8.81,7.36),.82);
    float damp=1.-smoothstep(-.66,-.32,place.y+.17*f.r);
    piece*=mix(vec3(1.),vec3(.46,.61,.71),damp);
    diffuseColor.rgb*=piece*(1.+.54*f.g+.21*f.b);
`
const crags=/*glsl*/`
    vec3 n=normalize(cross(dFdx(place),dFdy(place)));
    vec3 f=mottling((place.xz+place.y*.41)*.19);
    vec2 stoneUV;
    vec3 scarp=veined(place+vec3(f.r*.22,0.,f.g*.2),n,stoneUV);
    vec3 deposit=vColor.rgb*(1.+f.g*.53);
    deposit=mix(deposit,scarp*vec3(.78,.87,.94),.65);
    float crown=smoothstep(.35,.91,n.y+.74*f.r+.29*f.g);
    float seams=smoothstep(.39,.66,f.g*.65+n.y+f.r*.5);
    float moss=crown*smoothstep(-.24,.47,f.r+f.b*.21+f.g*.43);
    deposit=mix(deposit,vec3(.11,.145,.05)*(1.+f.b*.7),moss*.71);
    vec2 stria=vec2(place.x-.34*place.y+.18*place.z,place.y-.17*place.z);
    vec3 flakes=mottling(stria*vec2(.47,.13)+.025*f.rg);
    float strata=flakes.r+.28*flakes.g+.15*f.r;
    float seam=(1.-smoothstep(.0,.052,abs(strata+.065)))*smoothstep(.06,.36,abs(flakes.r+.26));
    float chiselled=(1.-smoothstep(.0,.042,abs(strata-.029)));
    deposit*=1.+flakes.r*.7+flakes.g*.42+flakes.b*.28-seam*.37+chiselled*.2;
    float wet=1.-smoothstep(-.61,.14,place.y+.13*f.g);
    diffuseColor.rgb*=deposit*(.95+.34*f.b+.15*seams)*mix(vec3(1.),vec3(.38,.60,.69),wet);
`
// Wood is sampled along the grain of each beam, including the chamfers.
const timber=/*glsl*/`
    float salt=abs(relief.z);
    vec2 uv=relief.xy;
    vec3 wide=mottling(uv*vec2(.51,.16)+salt);
    vec3 growth=mottling(vec2(uv.x*1.77,uv.y*.27)+wide.rg*.07+salt);
    vec2 knotUV=vec2(uv.x-.237,uv.y-1.6*fract(salt))*vec2(1.,.51);
    float knot=1.-smoothstep(.0,.083,length(knotUV));
    float coord=uv.x+.014*growth.r+.026*wide.r+.0027*growth.g+.018*knot;
    if(relief.z<0.)coord=length(uv+wide.rg*.011);
    vec3 fibre=mottling(vec2(coord*3.1,uv.y*.26)+salt);
    float band=sin(coord*413.+salt);
    float ring=mix(band,.0,smoothstep(.0012,.012,fwidth(coord)));
    float light=1.+fibre.r*.79+.47*growth.g+.23*ring+.29*fibre.g+.51*wide.r-.68*knot;
    float worn=1.-smoothstep(.001,.036,abs(relief.y+.04*fibre.g));
    vec3 oak=mix(vColor.rgb,vec3(.52,.319,.161),worn*.39);
    float wet=1.-smoothstep(-.66,-.28,place.y+.061*growth.r);
    vec3 beamPaint=dyeLayer==4.?oak*light:vColor.rgb;
    diffuseColor.rgb*=beamPaint*mix(vec3(1.),vec3(.46,.51,.5),wet);
`
const arch=/*glsl*/`
    vec3 n=abs(normalize(cross(dFdx(place),dFdy(place))));
    vec2 uv=n.y>max(n.x,n.z)?place.xz:
            n.x>n.z?vec2(place.z,-place.y):vec2(place.x,-place.y);
    vec3 flakes=mottling(uv*.78+.23);
    vec3 grain=mottling(uv*1.721+flakes.rg*.056);
    vec2 stoneUV=uv*.65+flakes.rg*.12;
    vec3 stone=swatch(vec2(1.),stoneUV);
    vec3 lime=mix(vec3(1.),stone*vec3(1.54,2.38,4.2),.86);
    float damp=1.-smoothstep(-.63,-.17,place.y+.152*flakes.r+.09*grain.g);
    float moss=smoothstep(.03,.31,flakes.g+grain.g*.51)*smoothstep(-.71,-.37,place.y)*damp;
    float height=.64+.29*smoothstep(-.21,.197,place.y+.16*grain.g);
    vec3 face=vColor.rgb*lime*(height+.42*flakes.r+.52*grain.g+.231*grain.b);
    face*=mix(vec3(1.),vec3(.39,.46,.49),damp);
    diffuseColor.rgb*=dyeLayer==3.?mix(face,vec3(.067,.093,.027)*(1.+grain.r*2.),.89*moss):vColor.rgb;
`
const programs={ground,track,rocks,crags,timber,arch}
export function terrainSurface(shader,name,stand=false){
  if(!programs[name]) return
  Object.assign(shader.uniforms,paint)
  if(name==='crags'){
    shader.fragmentShader='uniform vec3 mountainKey;uniform float sunHeight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 slope=normalize(cross(dFdx(place),dFdy(place)));
      vec3 beam=normalize(vec3(mountainKey.x,abs(mountainKey.x)*.69+.14,-mountainKey.z*.38));
      float side=max(0.,dot(beam,slope));
      float scatter=.68+.32*mottling(vec2(place.x-.53*place.y,place.z)*.37).g;
      float bounce=smoothstep(.15,4.7,place.y+.28*sin(place.x*2.6))*scatter;
      ${stand?`
      outgoingLight*=mix(vec3(1.),vec3(.44,.55,.72),sunHeight*smoothstep(.8,5.1,place.y));
      `:`
      float dawn=clamp(-mountainKey.x*.9-.97*mountainKey.z,0.,1.2);
      float rim=(1.-smoothstep(-16.,-8.,place.x))*smoothstep(1.38,4.8,place.y)*(1.-smoothstep(-13.,-4.,place.z));
      float morning=dawn*rim;
      float rimlight=pow(max(0.,dot(slope,vec3(-.68,.64,.34))),1.48);
      outgoingLight+=diffuseColor.rgb*morning*(vec3(.69,.31,.16)+vec3(3.55,2.29,.87)*rimlight);
      outgoingLight+=morning*vec3(.057,.032,.019);
      outgoingLight*=mix(vec3(1.),vec3(.7,.74,.85),dawn*.68*smoothstep(-.5,12.,place.x));
      `}

      outgoingLight+=diffuseColor.rgb*bounce*(vec3(.98,.66,.31)*side*side*1.65*(1.-sunHeight)+vec3(.13,.21,.33));
      #include <opaque_fragment>
    `)
  }
  const parametric=name==='ground'||name==='track'||name==='timber'
  const attributes=!parametric?'':'attribute vec3 strata;varying vec3 relief;'
  shader.vertexShader=attributes+'\n'+shader.vertexShader
    .replace('#include <project_vertex>',(!parametric?'':'relief=strata;')+'\n#include <project_vertex>')
  shader.fragmentShader=brush+(!parametric?'':'varying vec3 relief;')+'\n'+shader.fragmentShader
    .replace('#include <color_fragment>',programs[name])
}
