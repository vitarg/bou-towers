import * as T from 'three'
import {paint,reliefAtlas} from './surfaces.js'

export const finish={plain:0,stone:1,wall:2,slab:3,wood:4,slate:5,cloth:6,clay:7,metal:8,glass:9}

// Keep the bind pose for skinned figures and the pivot-local position for
// instances. Grain must not slide across clothing as it moves through town.
const projection=/*glsl*/`
  varying vec3 grainPoint;
  vec2 facetUV(vec3 p){
    vec3 n=abs(cross(dFdx(p),dFdy(p)));
    return n.y>max(n.x,n.z)?p.xz:n.x>n.z?vec2(p.z,-p.y):vec2(p.x,-p.y);
  }
`

// Indices into reliefAtlas. Only the listed dyes have a surface treatment.
// In particular no skin, horse coat or unknown pigment acquires a pattern.
const plain=-1,wood=4,cloth=5,leather=6,metal=7
const dyes=(layer,...hex)=>hex.map(value=>({layer,color:new T.Color(value)}))
const costume=[
  // art/models/{infantry,people,mounted,garrison}.py
  ...dyes(metal,0xac5e27,0xf2ad3b,0xffe491,0x788591,0x39333b,0xe3f6ff,0xa0c0d0,0x758faf,0xc0d9eb,
    0x48677f,0xb6cfdb,0xc9dce6,0xffbd56,0xb6742d,0x36333c,0xa6b3b7,0xa65922,0xf5ae38,0xffe7a0,
    0xe6f6fe,0x7b98b2,0xbcd7ef,0xfafaf8,0xc8d7dc,0xf3b84e,0xb8752c,0x8798a4,0x536171,
    0x343546,0x9ca9ae,0x4a4541),
  ...dyes(wood,0x904220,0x975029,0xe7a358,0xb77b3f),
  ...dyes(leather,0x50281d,0x834326,0xc07b44,0x39212a,0x3e2726,0x703620,0xac5928,
    0x201923,0x442329,0x82421e,0xcd7b3d,0x30222a,0x683722,0xb46a37),
  ...dyes(cloth,0x1b4255,0x0d3036,0x165643,0x14464a,0x222334,0xf64021,0x781c1e,0xc62221,
    0xffedc2,0xc15321,0x98351c,0x692426,0x187f7a,0x114651,0xb34723,0x2b9890,0xffeac0,0x26202a,
    0xc52828,0xf54229,0x761d31,0x182744,0x214e90,0x111823,0x1a3972,0xa51d38,0xffeccc,
    0x195149,0x149586,0x43332a,0x73c1a8,0x4a3036,0xad2633,0x2a2331,0xec855a,0x6a4832,
    0xe7a138,0xc6ae83,0xffd782,0x1b1b22,0xffecc4,0xd04725),
]
const watchMetals=[0x33363e,0xc58339,0xffc15b]
const fittings=[
  ...dyes(metal,0x373439,0x818188,0xcf863e,0xffe0a4),
  ...dyes(metal,...watchMetals,0x9a8b7b,0x653f33,0x6a6770),
  ...dyes(plain,0x241e22),
  ...dyes(cloth,0xdaab67,0x98592e,0xf5c779,0xe9b163,0xc18246,0xf8cd8b),
  ...dyes(wood,0x572f21,0x97552e,0xca8545),
]
// Village modules mix materials in a single draw. Keep the module's finish
// for all unlisted dyes, including the fruit in a wooden basket.
const hardware=dyes(finish.metal,...watchMetals,0x343338,0xdd9e4a)
const architecture=[
  ...hardware,
  ...dyes(finish.glass,0x241c1a,0xe4a455,0x275557,0x38857d,0x8ab6a0),
  ...dyes(finish.wood,0x4c3023,0x845031,0xbd8149),
  ...dyes(finish.stone,0xb49a7c,0xd5b997,0xddc9a6,0xc5ac8a,0xb5987f,0xcdb99d,0xe2cba5,0x83705c),
  ...dyes(finish.cloth,0xbe9363,0xc6a16e,0xc2955a,0xd6a768,0xcaa572),
  ...dyes(finish.plain,0x241e22,0x1b1616,0x281c19),
]
// Unlike the catalogue, tailor.py bakes the lighting gain in byte sRGB.
// The separate Burnished material already specifies metalness for the GLB.
const tailored=[
  ...dyes(wood,0x9b5130,0x713421),
  ...dyes(leather,0x542a22,0x884a30,0x311e23),
  ...dyes(cloth,0x2d2332,0x433345,0x584355,0x17223f,0x283e6e,0x5475a2,0x304977,0x395488,
    0xffedbb,0xf3cb86,0xc28b50,0x3c3343,0x302a39,0x242030),
]
for(const dye of tailored)dye.color.convertLinearToSRGB()

// workshop.py multiplies all three linear channels by one lighting gain.
// Recover that gain from the strongest unclipped channel and allow for
// quantisation in the 16-bit glTF colour buffer. Never compare lit pixels.
function matchDye(rgb,palette,fallback,tolerance=.00005){
  const {r,g,b}=rgb
  const peak=Math.max(r<1?r:0,g<1?g:0,b<1?b:0)
  if(!peak)return fallback
  for(const {layer,color} of palette){
    const gain=peak/(peak===r?color.r:peak===g?color.g:color.b)
    if(gain<.4||gain>1.65)continue
    if(Math.abs(r-Math.min(1,color.r*gain))<tolerance&&
       Math.abs(g-Math.min(1,color.g*gain))<tolerance&&
       Math.abs(b-Math.min(1,color.b*gain))<tolerance)return layer
  }
  return fallback
}

function faceDyes(color,palette,fallback,layers){
  const rgb=new T.Color()
  // These batches are non-indexed. All corners of a face share the same dye.
  for(let i=0;i<color.count;i+=3){
    const layer=matchDye(rgb.fromBufferAttribute(color,i),palette,fallback)
    layers.fill(layer,i,i+3)
  }
  return new T.BufferAttribute(layers,1)
}

function labelFaces(geometry,palette,fallback){
  const {color}=geometry.attributes
  if(!color||geometry.hasAttribute('paintLayer'))return
  geometry.setAttribute('paintLayer',faceDyes(color,palette,fallback,new Int8Array(color.count)))
}

export function buildingFinish(source,treatment){
  const {color}=source.attributes
  const layers=source.name.startsWith('watch-')?new Uint8Array(color.count):new Float32Array(color.count)
  // The gold on a woven banner is thread. Door planks carry a fractional
  // finish for the direction of their grain.
  if((treatment===finish.cloth&&source.name!=='aul-rug-rail')||treatment===finish.slate||treatment===finish.clay)
    return new T.BufferAttribute(layers.fill(treatment),1)
  return faceDyes(color,source.name==='aul-door'?hardware:architecture,treatment,layers)
}

export function markCostume(geometry,source=geometry.name){
  if(source==='Pigment'){
    // Skin and unrecognised dyes keep the authored smooth surface.
    const {color}=geometry.attributes
    if(!color||geometry.hasAttribute('paintLayer'))return
    const rgb=new T.Color(),layers=new Int8Array(color.count)
    for(let i=0;i<color.count;i++){
      rgb.fromBufferAttribute(color,i).convertLinearToSRGB()
      layers[i]=matchDye(rgb,tailored,plain,1/255)
    }
    geometry.setAttribute('paintLayer',new T.BufferAttribute(layers,1))
  }else if(/^(gar|infantry|guard|buckler|cavalry|officer|mount|commander|idris|villager|potter|water-jug|jug-water)(-|$)/.test(source)){
    labelFaces(geometry,costume,plain)
  }
}

// The paint shaders already calculated the distorted coordinates, edge
// moisture and ruts. Reuse those values instead of making a second pattern.
const recipes={
  land:`
    vec2 scale=dyeLayer==4.?vec2(1.7,.49):vec2(.72);
    sampleAt=vec3(facetUV(grainPoint)*scale,dyeLayer==8.?3.:dyeLayer);
    if(dyeLayer==0.)strength=.44;`,
  ground:`sampleAt=rockiness>.6?vec3(stoneUV,2.):vec3(uv,0.); water=max(wet,dampness);`,
  track:`sampleAt=vec3(uv,1.); water=dampness;`,
  rocks:`sampleAt=vec3(stoneUV,2.); water=damp;`,
  crags:`sampleAt=vec3(stoneUV,2.); water=wet;`,
  arch:`sampleAt=vec3(stoneUV,dyeLayer); water=damp;`,
  timber:`sampleAt=vec3(coord,uv.y*.37+salt,dyeLayer); water=wet;`,
  joinery:`sampleAt=vec3(facetUV(grainPoint)*vec2(1.7,.49),dyeLayer);`,
  craft:`
    sampleAt=craftGrain;
    #ifdef USE_MAP
      if(textureSize(microAtlas,0).z<12)sampleAt.z=sampleAt.z<10.?3.:sampleAt.z-6.;
    #endif
    if(surfaceKind>2.5 && surfaceKind<3.5)water=1.-smoothstep(-.037,.18,facePoint.y);`,
  leaves:`sampleAt=vec3(vMapUv,0.); strength=.23;`,
  wood:`sampleAt=vec3(facetUV(grainPoint)*vec2(1.7,.49),4.);`,
  stone:`sampleAt=vec3(facetUV(grainPoint)*.65,3.);`,
  earth:`sampleAt=vec3(facetUV(grainPoint),1.);`,
  ice:`sampleAt=vec3(facetUV(grainPoint),2.); strength=.23;`,
  glass:`sampleAt=vec3(facetUV(grainPoint),7.); strength=.18;`,
  metal:`sampleAt=vec3(facetUV(grainPoint)*1.8,7.); strength=.52;`,
  leather:`sampleAt=vec3(facetUV(grainPoint)*2.1,6.);`,
  fabric:`sampleAt=vec3(facetUV(grainPoint)*2.,5.); strength=.64;`,
  costume:`sampleAt=vec3(facetUV(grainPoint)*2.,dyeLayer);`,
}

function relief(shader,kind){
  paint.microAtlas.value??=reliefAtlas()
  Object.assign(shader.uniforms,{
    microAtlas:paint.microAtlas,materialDetail:paint.materialDetail,surfaceWeather:paint.climate,
  })
  const recipe=recipes[kind]
  const mixed=recipe.includes('dyeLayer')
  if(mixed){
    shader.vertexShader='attribute float paintLayer; flat varying float dyeLayer;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n dyeLayer=paintLayer;')
    shader.fragmentShader='flat varying float dyeLayer;\n'+shader.fragmentShader
  }
  if(recipe.includes('grainPoint')){
    shader.vertexShader='varying vec3 grainPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n grainPoint=position;')
    shader.fragmentShader=projection+shader.fragmentShader
  }
  // Use Three's derivative-based tangent frame with the coordinates of the
  // selected layer. Its usual UV attribute isn't present on merged props.
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <normalmap_pars_fragment>',`
      uniform highp sampler2DArray microAtlas;
      uniform bool materialDetail;
      uniform vec2 surfaceWeather;
      #define USE_NORMALMAP_TANGENTSPACE
      #include <normalmap_pars_fragment>
      #undef USE_NORMALMAP_TANGENTSPACE`)
    .replace('#include <normal_fragment_maps>',/*glsl*/`
      #include <normal_fragment_maps>
      // Quality switches off relief sampling, never the material itself.
      ${kind==='craft'?`
        if(craftGrain.z==10.)roughnessFactor=.79;
        if(craftGrain.z==11.)roughnessFactor=.99;
        if(surfaceKind>3.5 && surfaceKind<4.5)roughnessFactor=.83;
        if(surfaceKind==7.)roughnessFactor=.63;
        if(surfaceKind==8.){roughnessFactor=.49;metalnessFactor=.68;}
        if(surfaceKind==9.)roughnessFactor=.32;
      `:''}
      ${mixed?`
        if(dyeLayer==8.)roughnessFactor=.63;
        else if(dyeLayer==7.){
          metalnessFactor=.68;
          roughnessFactor=.49;
        }else if(dyeLayer==6.)roughnessFactor=.76;
        else if(dyeLayer==5.)roughnessFactor=.94;
        else if(dyeLayer==4.)roughnessFactor=.85;
      `:''}
      if(materialDetail){
        vec3 sampleAt;
        float water=0., strength=1.;
        ${recipe}
        vec4 micro=texture(microAtlas,sampleAt);
        mat3 basis=getTangentFrame(-vViewPosition,normal,sampleAt.xy);
        if(sampleAt.z>=0.){
          float moisture=max(water,surfaceWeather.x*.73)*(1.-surfaceWeather.y);
          vec3 slope=micro.xyz*2.-1.;
          slope.xy*=strength*(1.-.49*moisture);
          #ifdef SURFACE_SNOW
            slope.xy*=1.-.87*snowCover;
          #endif
          #ifdef DOUBLE_SIDED
            slope.xy*=faceDirection;
          #endif
          normal=normalize(basis*slope);
          float dry=roughnessFactor*micro.a;
          roughnessFactor=mix(dry,max(.29,.49*dry),moisture);
        }
      }
      #ifdef SURFACE_SNOW
        roughnessFactor=mix(roughnessFactor,.96,snowCover);
        metalnessFactor*=1.-snowCover;
      #endif
    `)
}

const treated=new WeakSet()
export function finishMaterial(material,kind){
  if(treated.has(material)||material.normalMap||material.roughnessMap)return material
  treated.add(material)
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-relief-'+kind
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    relief(shader,kind)
  }
  material.needsUpdate=true
  return material
}

// Keep authored GLB factors, and the lamp and hit hooks on the scene's copy.
export function dressCostume(material){
  if(material.name==='Honey')return material
  const kind=material.metalness>0?'metal':
    /wood/i.test(material.name)?'wood':
    /hide|leather|chestnut/i.test(material.name)?'leather':
    !material.name||material.name==='Pigment'?'costume':'fabric'
  return finishMaterial(material,kind)
}

export function standard(base){
  const material=new T.MeshStandardMaterial()
  T.Material.prototype.copy.call(material,base)
  material.color.copy(base.color)
  material.emissive.copy(base.emissive)
  material.emissiveIntensity=base.emissiveIntensity
  material.map=base.map
  material.flatShading=base.flatShading
  material.onBeforeRender=base.onBeforeRender
  material.onBeforeCompile=base.onBeforeCompile
  material.customProgramCacheKey=base.customProgramCacheKey
  return material
}

// Called once after weather attaches its hooks. Keep a single material for
// each existing batch (including branches, foliage and the floating ice).
export function dressScenery(group){
  const copies=new Map()
  group.traverse(mesh=>{
    const base=mesh.material
    if(!mesh.isMesh||treated.has(base)||mesh.name==='rapids'||mesh.name==='plunge-pool')return
    if(base.isMeshLambertMaterial){
      const name=mesh.name||'joinery'
      if(['timber','joinery','arch'].includes(name))labelFaces(mesh.geometry,fittings,name==='arch'?3:wood)
      if(!copies.has(base)){
        const kind=['boughs','grass','flowers'].includes(name)?'leaves':
          name==='glaze'||name==='drift'?'ice':name==='standards'?'fabric':
          name==='cracked-plaster'?'stone':Object.hasOwn(recipes,name)?name:'wood'
        const material=standard(base)
        if(kind==='ice')material.roughness=.41
        copies.set(base,finishMaterial(material,kind))
      }
      mesh.material=copies.get(base)
    }else if(base.isMeshStandardMaterial){
      if(mesh.name==='road-lanterns')finishMaterial(base,'glass')
      else if(mesh.parent.name==='build-sites')finishMaterial(base,'stone')
      else dressCostume(base)
    }
  })
}

export function dressExtras(view){
  const {aftermath,volley,eagle,flock,sentries}=view
  if(sentries)dressCostume(sentries.root.material)
  if(eagle){
    const body=eagle.root.children[0]
    const wings=finishMaterial(standard(body.material),'fabric')
    eagle.root.traverse(m=>{if(m.isMesh&&m!==body)m.material=wings})
    body.material=standard(body.material)
  }
  if(flock){
    const wool=finishMaterial(standard(flock.root.children[0].material),'fabric')
    for(const mesh of flock.root.children)
      mesh.material=mesh.name==='sheep-head'?standard(mesh.material):wool
  }
  for(const mesh of view.scene.children)if(mesh.material?.isMeshLambertMaterial)
    mesh.material=finishMaterial(standard(mesh.material),'fabric')
  const arrows=view.land.lamps.tint(volley.darts.material)
  volley.darts.material=arrows
  volley.iron.material=finishMaterial(standard(volley.iron.material),'metal')
  volley.iron.material.metalness=.64
  volley.iron.material.roughness=.54
  volley.bits.material=finishMaterial(standard(volley.bits.material),'earth')
  // Only the road marks survive a change back to classic scenery.
  const dirt=finishMaterial(standard(aftermath.craters.material),'earth')
  const marks=[aftermath.arrows,aftermath.craters,aftermath.gouges,aftermath.snowcaps]
  const previous=marks.map(mesh=>mesh.material)
  for(const mesh of marks)mesh.material=mesh===aftermath.arrows?arrows:dirt
  return ()=>{
    for(const [i,mesh] of marks.entries())mesh.material=previous[i]
    dirt.dispose()
  }
}

export function setMaterialDetail(enabled){
  paint.materialDetail.value=enabled
}

export function releaseMaterials(){
  // Keep the CPU copy. A restored WebGL context uploads it on the next draw.
  paint.microAtlas.value?.dispose()
}
