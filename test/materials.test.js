import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Aftermath} from '../src/aftermath.js'
import {model} from '../src/models.js'
import {Layer} from '../src/terrain.js'
import {View} from '../src/view.js'
import {createVillage} from '../src/village.js'
import {createWatchtower} from '../src/towers.js'
import {createDefender} from '../src/units.js'
import {lanterns} from '../src/argun/lanterns.js'
import {craft,finish} from '../src/argun/craft.js'
import {createEagle} from '../src/argun/eagle.js'
import {createFlock} from '../src/argun/sheep.js'
import {climateSurface} from '../src/argun/seasons.js'
import {paint,registerTowerPaint,reliefAtlas,terrainSurface} from '../src/argun/surfaces.js'
import {Volley} from '../src/argun/volley.js'
import {
  dressCostume,dressExtras,dressScenery,releaseMaterials,setMaterialDetail,
} from '../src/argun/materials.js'

function compile(material){
  const shader={...T.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

function assertDye(geometry,hex,expected,attribute='paintLayer'){
  const {color}=geometry.attributes,paintLayer=geometry.attributes[attribute]
  const dye=new T.Color(hex),sample=new T.Color()
  let count=0
  for(let i=0;i<color.count;i++){
    sample.fromBufferAttribute(color,i)
    const scale=sample.g/dye.g
    if(Math.abs(sample.r-scale*dye.r)>.0001||Math.abs(sample.b-scale*dye.b)>.0001)continue
    assert.equal(paintLayer.getX(i),expected,geometry.name+' #'+hex.toString(16))
    count++
  }
  assert.ok(count>0,geometry.name+' #'+hex.toString(16))
  return count
}

test('Блики не превращают зелёные и бирюзовые рукава в металл, а латунь остаётся металлом',()=>{
  const sleeve=model('infantry-arm'),arms=model('villager-arms')
  assert.equal(assertDye(sleeve,0x165643,5),168)
  assert.equal(assertDye(arms,0x187f7a,5)+assertDye(arms,0x2b9890,5),366)
  assertDye(model('cavalry-rider'),0xa65922,7)
  assertDye(model('cavalry-rider'),0x442329,6)
  for(const geometry of [sleeve,arms,model('cavalry-rider')]){
    const layer=geometry.attributes.paintLayer.array
    for(let i=0;i<layer.length;i+=3)assert.ok(layer[i]===layer[i+1]&&layer[i]===layer[i+2])
  }
})

test('Кожа на лицах и мордах не получает рисунок даже по краям граней',async()=>{
  for(const [name,hex] of [
    ['infantry-head',0xd89562],['guard-head',0xd89562],['idris-head',0xd79865],
    ['villager-head',0xd79865],['gar-archer-head',0xc88558],['gar-rifle-head',0xc88558],
    ['officer-head',0xd69561],['cavalry-head',0xd69561],['officer-neck',0xefe2c8],['cavalry-neck',0xa75328],
  ])assertDye(model(name),hex,-1)
  const bytes=await readFile(new URL('../art/zelimkhan/animated.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  const hero={root:scene}
  View.prototype.dress.call({land:{}},hero)
  let face=0
  for(const [mesh,base] of hero.clothes)if(base.name==='Pigment'){
    const {color,paintLayer}=mesh.geometry.attributes
    for(let i=0;i<color.count;i++)if(new T.Color().fromBufferAttribute(color,i).getHex()===0xed9b54){
      assert.equal(paintLayer.getX(i),-1)
      face++
    }
  }
  assert.ok(face>0)
})

test('Гвозди, канат и доски различаются и после объединения, вода сохраняет собственный шейдер',()=>{
  const group=new T.Group()
  function bridge(name,part,gain){
    const layer=new Layer()
    layer.stamp(model(part),new T.Matrix4(),new T.Color().setScalar(gain))
    const mesh=layer.mesh(group,new T.MeshLambertMaterial({vertexColors:true}))
    mesh.name=name
    return mesh.geometry
  }
  const deck=bridge('timber','bridge-board-0',.91)
  const rope=bridge('joinery','bridge-suspension',1)
  const rack=bridge('joinery','watch-rack',1)
  const water=new T.MeshPhysicalMaterial(),original=water.onBeforeCompile
  for(const name of ['rapids','plunge-pool']){
    const mesh=new T.Mesh(new T.BufferGeometry(),water)
    mesh.name=name
    group.add(mesh)
  }
  dressScenery(group)
  assertDye(deck,0x373439,7)
  assertDye(deck,0x818188,7)
  assertDye(deck,0xd19659,4)
  assertDye(rope,0xdaab67,5)
  assertDye(rope,0xcf863e,7)
  assert.equal(assertDye(rack,0x33363e,7),360)
  assert.equal(assertDye(rack,0xc58339,7),60)
  assert.equal(assertDye(rack,0xffc15b,7),240)
  assertDye(rack,0x75442d,4)
  assertDye(rack,0x241e22,-1)
  assert.equal(water.onBeforeCompile,original)
})

test('Рамы, стёкла, крепёж и фрукты в ауле сохраняют свои материалы после сборки',()=>{
  const {root}=createVillage(0,true,true)
  const yard=root.getObjectByName('aul')
  assertDye(yard.geometry,0x343338,finish.metal,'finishType')
  assertDye(yard.geometry,0xe4a455,finish.glass,'finishType')
  assertDye(yard.geometry,0x241c1a,finish.glass,'finishType')
  assertDye(yard.geometry,0x4c3023,finish.wood,'finishType')
  const roof=root.children.find(m=>m.name==='roof'&&m.geometry.attributes.finishType.array.includes(finish.plain))
  assertDye(roof.geometry,0xc75222,finish.plain,'finishType')
  assertDye(roof.geometry,0x845031,finish.wood,'finishType')
  const [tower,banner]=createWatchtower(0,true).children
  assertDye(tower.geometry,0x33363e,finish.metal,'finishType')
  assertDye(banner.geometry,0xffc15b,finish.cloth,'finishType')
  assert.match(compile(yard.material).fragmentShader,/surfaceKind==8\. \? 7\. : -1\./)
})

function assertSnow(shader){
  const source=shader.fragmentShader
  assert.match(source,/mix\(diffuseColor.rgb,snow,snowCover\)/)
  assert.match(source,/slope.xy\*=1\.-\.87\*snowCover/)
  assert.match(source,/roughnessFactor=mix\(roughnessFactor,\.96,snowCover\)/)
  assert.ok(source.indexOf('metalnessFactor*=1.-snowCover')>source.indexOf('if(materialDetail)'))
}

test('Рельеф следует светлому мазку через шов, а соседний слой остаётся ровным',t=>{
  const image=new Uint8Array(4*512*512*4)
  for(let y=0;y<512;y++)image.fill(255,y*512*4,y*512*4+8)
  const previous=paint.surfaceAtlas.value
  t.after(()=>{paint.surfaceAtlas.value=previous})
  paint.surfaceAtlas.value=new T.DataArrayTexture(image,512,512,4)
  const map=reliefAtlas(),{width,height,depth,data}=map.image
  assert.equal(map.colorSpace,T.NoColorSpace)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.equal(map.wrapT,T.RepeatWrapping)
  assert.ok(map.generateMipmaps)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  assert.equal(depth,8)
  const stride=width*height*4
  assert.ok(data[4]>190 && data[4*(width-1)]<65)
  assert.ok(Math.abs(data[stride+4]-128)<20)
  assert.ok(data[3]<data[stride+3])
  for(let layer=0;layer<depth;layer++){
    const rough=new Set(),normal=new Set()
    for(let i=layer*stride;i<(layer+1)*stride;i+=4*79){
      const x=data[i]/127.5-1,y=data[i+1]/127.5-1,z=data[i+2]/127.5-1
      assert.ok(z>0&&Math.abs(Math.hypot(x,y,z)-1)<.008)
      normal.add(data[i])
      rough.add(data[i+3])
    }
    assert.ok(rough.size>8&&normal.size>8)
  }
})

test('Камень, дерево и полотно башни используют свои четверти исходной росписи',t=>{
  const data=new Uint8ClampedArray(512*512*4)
  // Distinct shades in reading order. Neither the image nor glTF UVs flip.
  for(let y=0;y<512;y++){
    data.fill(y<256?0:160,y*512*4,(y*512+256)*4)
    data.fill(y<256?80:255,(y*512+256)*4,(y+1)*512*4)
  }
  const image={width:512,height:512}
  const context={drawImage(input){assert.equal(input,image)},getImageData(){return {data}}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{
    registerTowerPaint(null)
    delete globalThis.document
  })
  craft(new T.MeshStandardMaterial({name:'Atlas',map:new T.Texture(image)}))
  const map=reliefAtlas()
  assert.equal(map.image.depth,12)
  function roughness(layer){
    let sum=0
    for(let i=0;i<256;i++)sum+=map.image.data[4*(layer*256*256+i)+3]
    return sum/256
  }
  for(let i=8;i<11;i++)assert.ok(roughness(i)>roughness(i+1))
})

test('Один материал на группу, освещение и погода сохраняются при смене качества',t=>{
  const group=new T.Group()
  for(const name of ['ground','track','rocks','crags','arch','timber']){
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    material.customProgramCacheKey=()=>'winter-'+name
    material.onBeforeCompile=shader=>{
      terrainSurface(shader,name,true)
      climateSurface(shader,name,{map:new T.Texture()})
    }
    const mesh=new T.Mesh(new T.BufferGeometry(),material)
    mesh.name=name
    group.add(mesh)
  }
  const foliage=new T.MeshLambertMaterial({map:new T.Texture(),alphaTest:.32,alphaToCoverage:true})
  for(let i=0;i<2;i++){
    const mesh=new T.InstancedMesh(new T.BufferGeometry(),foliage,4)
    mesh.name='boughs'
    group.add(mesh)
  }
  dressScenery(group)
  const materials=group.children.map(m=>m.material)
  assert.ok(materials.every(m=>m.isMeshStandardMaterial))
  assert.equal(materials[6],materials[7])
  assert.equal(materials[6].map,foliage.map)
  assert.equal(materials[6].alphaTest,.32)
  assert.ok(materials[6].alphaToCoverage)
  const keys=new Set(materials.map(m=>m.customProgramCacheKey()))
  assert.equal(keys.size,7)
  assert.match(materials[0].customProgramCacheKey(),/^winter-ground/)
  const shaders=materials.map(compile)
  shaders.slice(0,6).forEach(assertSnow)
  const map=paint.microAtlas.value
  for(const shader of shaders){
    assert.equal(shader.uniforms.microAtlas.value,map)
    assert.equal(shader.uniforms.surfaceWeather,paint.climate)
    assert.ok(shader.fragmentShader.indexOf('getTangentFrame(')>0)
    assert.ok(shader.fragmentShader.indexOf('getTangentFrame(')<shader.fragmentShader.indexOf('#include <lights_physical_fragment>'))
  }
  assert.match(shaders[0].fragmentShader,/float dampness=/)
  t.after(()=>setMaterialDetail(true))
  setMaterialDetail(false)
  assert.equal(shaders[0].uniforms.materialDetail.value,false)
  setMaterialDetail(true)
  assert.equal(shaders[0].uniforms.materialDetail.value,true)
  let releases=0
  map.addEventListener('dispose',()=>releases++)
  releaseMaterials()
  assert.equal(releases,1)
  assert.equal(compile(materials[0]).uniforms.microAtlas.value,map)
})

test('Свет на одежде, металл, гладкая кожа лица и роспись башни не подменяют друг друга',()=>{
  const cloth=new T.MeshStandardMaterial({vertexColors:true})
  cloth.customProgramCacheKey=()=>'roadside-5'
  cloth.onBeforeCompile=shader=>{shader.uniforms.strike={value:.5}}
  const metal=new T.MeshStandardMaterial({metalness:.65,roughness:.43})
  metal.customProgramCacheKey=cloth.customProgramCacheKey
  const skin=new T.MeshStandardMaterial({name:'Honey'})
  assert.equal(compile(dressCostume(skin)).uniforms.microAtlas,undefined)
  const shader=compile(dressCostume(cloth))
  assert.equal(shader.uniforms.strike.value,.5)
  assert.match(shader.vertexShader,/grainPoint=position/)
  assert.notEqual(cloth.customProgramCacheKey(),dressCostume(metal).customProgramCacheKey())
  assert.equal(metal.metalness,.65)
  const wall=craft(new T.MeshStandardMaterial({vertexColors:true}))
  const building=compile(wall)
  assertSnow(building)
  assert.equal(building.uniforms.surfaceAtlas,paint.surfaceAtlas)
  assert.equal(building.uniforms.microAtlas,shader.uniforms.microAtlas)
  assert.match(building.vertexShader,/finishType/)
})

test('Головы животных остаются гладкими, а следы после возврата в классику получают прежние материалы',()=>{
  const scene=new T.Scene(),aftermath=new Aftermath(),volley=new Volley()
  const land={lamps:lanterns(scene,new Layer(),[[0,1,0]],1)}
  const eagle=createEagle(new T.PerspectiveCamera()),flock=createFlock({markerY:()=>0},true)
  scene.add(eagle.root,flock.root,aftermath,volley)
  const before=aftermath.children.map(m=>m.material)
  const restore=dressExtras({scene,aftermath,volley,eagle,flock,land})
  for(const mesh of [eagle.root.children[0],flock.root.getObjectByName('sheep-head')]){
    assert.ok(mesh.material.isMeshStandardMaterial)
    assert.equal(compile(mesh.material).uniforms.microAtlas,undefined)
  }
  assert.equal(compile(flock.root.getObjectByName('sheep-body').material).uniforms.microAtlas,paint.microAtlas)
  assert.equal(aftermath.arrows.material,volley.darts.material)
  const defender=createDefender('archer')
  const arrow=defender.root.getObjectByName('arrow'),classic=arrow.material
  View.prototype.dress.call({land},defender)
  assert.equal(arrow.material,volley.darts.material)
  assert.ok(arrow.material.isMeshStandardMaterial)
  assertDye(arrow.geometry,0xc8d7dc,7)
  assertDye(arrow.geometry,0xb77b3f,4)
  const {fragmentShader}=compile(arrow.material)
  assert.ok(fragmentShader.indexOf('metalnessFactor=.68')>0)
  assert.ok(fragmentShader.indexOf('metalnessFactor=.68')<fragmentShader.indexOf('if(materialDetail)'))
  View.prototype.dress.call({land:{}},defender)
  assert.equal(arrow.material,classic)
  assert.ok(volley.iron.material.metalness>.5)
  restore()
  land.lamps.dispose()
  aftermath.children.forEach((mesh,i)=>assert.equal(mesh.material,before[i]))
})
