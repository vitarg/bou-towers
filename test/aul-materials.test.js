import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import './load-towers.js'
import { AulBattle } from '../src/aul/battle.js'
import { height } from '../src/aul/map.js'
import { createBuildings } from '../src/aul/buildings.js'
import { createPeople } from '../src/aul/people.js'
import { paint } from '../src/argun/surfaces.js'
import { finish } from '../src/argun/craft.js'
import { model } from '../src/models.js'
import { unitMaterials } from '../src/units.js'

async function load(name) {
  const data=await readFile(new URL('../art/zelimkhan/'+name+'.glb',import.meta.url))
  return new GLTFLoader().parseAsync(new Uint8Array(data).buffer,'')
}

function shader(material) {
  const result={...T.ShaderLib[material.isMeshBasicMaterial?'basic':'standard'],uniforms:{}}
  material.onBeforeCompile(result)
  return result
}

function painted(t) {
  const {surfaceAtlas,microAtlas}=paint
  const atlas=surfaceAtlas.value, relief=microAtlas.value
  surfaceAtlas.value=new T.DataArrayTexture(new Uint8Array(4*512*512*4),512,512,4)
  t.after(()=>{
    surfaceAtlas.value=atlas
    microAtlas.value=relief
  })
}

test('Одежда обеих сторон и сбруя используют местную палитру. Кожа всадника остаётся гладкой',async t=>{
  painted(t)
  const [leader,knife]=await Promise.all([load('animated'),load('shalta')])
  const game=new AulBattle(),scene=new T.Group()
  const step=createPeople(scene,leader,knife)
  step(game)
  game.enemies.push({...game.guards[0]})
  step(game)
  const guard=scene.getObjectByName('guard'), enemy=scene.getObjectByName('infantry')
  const neck=scene.getObjectByName('officer-neck')
  assert.equal(guard.material,enemy.material)
  assert.notEqual(guard.material,neck.material)
  assert.equal(guard.material.stencilWrite,false)
  assert.equal(neck.material.stencilWrite,true)
  assert.equal(neck.material.stencilRef,1)
  assert.equal(neck.material.stencilZPass,T.ReplaceStencilOp)
  assert.equal(shader(neck.material).uniforms.microAtlas,paint.microAtlas)
  assert.equal(unitMaterials[0].stencilWrite,false)
  const wool=guard.material
  assert.notEqual(guard.material,unitMaterials[0])
  assert.equal(shader(unitMaterials[0]).uniforms.microAtlas,undefined)
  assert.equal(shader(guard.material).uniforms.microAtlas,paint.microAtlas)
  step.hit(game.guards[0],0)
  step.hit(game.hero,0)
  const normal=neck.material
  game.time=.048
  step(game)
  assert.notEqual(guard.material,wool)
  assert.notEqual(neck.material,normal)
  assert.equal(neck.material.stencilZPass,T.ReplaceStencilOp)
  for(const part of [guard,neck,enemy]){
    const {uniforms}=shader(part.material)
    assert.equal(uniforms.microAtlas,paint.microAtlas)
    assert.equal(uniforms.cloudLayer,paint.cloudLayer)
    assert.equal(uniforms.field,paint.field)
  }
  game.time=.32
  step(game)
  assert.equal(guard.material,wool)
  assert.equal(neck.material,normal)
  assert.notDeepEqual(guard.geometry.attributes.color.array,enemy.geometry.attributes.color.array)
  for(const body of [guard,enemy]) {
    assert.deepEqual(body.geometry.attributes.paintLayer.array,model('gar-rifle-defender').attributes.paintLayer.array)
  }
  const skin=new T.Color()
  let count=0
  scene.traverse(mesh=>{
    if(mesh.material?.name!=='Pigment') return
    assert.equal(mesh.material.stencilZPass,T.ReplaceStencilOp)
    const {color,paintLayer}=mesh.geometry.attributes
    assert.ok(paintLayer)
    for(let i=0;i<color.count;i++) {
      if(skin.fromBufferAttribute(color,i).getHex()!==0xed9b54) continue
      assert.equal(paintLayer.getX(i),-1)
      count++
    }
  })
  assert.ok(count>0)
  leader.scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    assert.equal(shader(mesh.material).uniforms.microAtlas,undefined)
    assert.equal(mesh.material.stencilWrite,false)
  })
})

test('Башни пропускают только силуэт всадника и отбрасывают тень без вырезов',t=>{
  painted(t)
  const game=new AulBattle(),scene=new T.Group()
  const step=createBuildings(scene,game.sites)
  const towers=game.sites.filter(site=>site.kind==='tower')
  for(const site of towers) Object.assign(site,{built:true,hp:site.maxHp})
  const [first,other]=towers.map(site=>scene.getObjectByName(site.id))
  const body=first.getObjectByName('body').material
  const flag=first.getObjectByName('banner').material[0]
  const soldier=first.getObjectByName('rifle-head').material
  const layers=scene.getObjectByName('waterwheel').geometry.attributes.finishType.array
  assert.deepEqual(new Set(layers),new Set([finish.metal,finish.wood]))
  Object.assign(game.hero,{x:towers[0].x,z:towers[0].z-1})
  step(game,0)
  assert.match(shader(flag).vertexShader,/float span=/)
  assert.equal(shader(soldier).uniforms.microAtlas,paint.microAtlas)
  assert.equal(shader(soldier).uniforms.cloudLayer,paint.cloudLayer)
  assert.equal(shader(soldier).fragmentShader.match(/float cloudCover=/g).length,1)
  for(const material of [...body,flag,soldier]) {
    assert.equal(material.opacity,1)
    assert.equal(material.transparent,false)
    assert.equal(material.stencilWrite,true)
    assert.equal(material.stencilRef,1)
    assert.equal(material.stencilFunc,T.NotEqualStencilFunc)
    assert.equal(shader(material).fragmentShader.match(/sampler2DArray microAtlas/g).length,1)
  }
  assert.notEqual(other.getObjectByName('rifle-head').material,soldier)
  assert.equal(first.getObjectByName('body').castShadow,true)
  towers[0].hp=0
  step(game,0)
  game.time+=.45
  step(game,0)
  assert.ok(first.getObjectByName('roof-smoke').visible)
})

test('За мельницей штриховка ложится только на скрытый силуэт и не меняет тень колеса',t=>{
  painted(t)
  const game=new AulBattle(),scene=new T.Group()
  const step=createBuildings(scene,game.sites)
  const mill=game.sites.find(site=>site.kind==='mill')
  Object.assign(mill,{built:true,hp:mill.maxHp})
  const wheel=scene.getObjectByName('waterwheel')
  const [solid]=scene.getObjectByName(mill.id).children
  const glow=solid.children.find(mesh=>mesh.material?.isMeshBasicMaterial)
  Object.assign(game.hero,{x:mill.x,z:mill.z-1.3,yaw:Math.PI})
  step(game,0)
  assert.ok(glow.visible && wheel.castShadow && wheel.receiveShadow)
  const [ink]=wheel.children
  assert.equal(ink.geometry,wheel.geometry)
  assert.equal(ink.castShadow,false)
  assert.equal(ink.material.stencilFunc,T.EqualStencilFunc)
  assert.equal(ink.material.stencilZPass,T.ZeroStencilOp)
  const version=wheel.material.version
  for(const x of [mill.x,-8,mill.x+.25]){
    game.hero.x=x
    step(game,0)
    assert.equal(ink.material.visible,x!==-8)
    for(const mesh of [wheel,glow]){
      assert.equal(mesh.parent.renderOrder,1)
      assert.equal(mesh.material.stencilFunc,T.NotEqualStencilFunc)
      assert.ok(mesh.material.stencilWrite)
    }
    assert.equal(wheel.material.transparent,false)
    assert.equal(wheel.material.version,version)
  }
})

test('Фонари совпадают с центрами стёкол на повёрнутых воротах, башнях и крыльце',()=>{
  const {sites}=new AulBattle()
  const {lamps}=createBuildings(new T.Group(),sites)
  assert.equal(lamps.length,9)
  function check(id,dx,dy,dz) {
    const index=sites.findIndex(site=>site.id===id)
    const {x,z}=sites[index]
    const expected=new T.Vector3(x+dx,height(x,z)+dy,z+dz)
    assert.ok(lamps.some(lamp=>lamp.index===index&&lamp.position.distanceTo(expected)<.0001))
  }
  for(const s of [-1,1])check('ford-gate',s*.93*Math.cos(1.24),1.565,s*.93*Math.sin(1.24))
  check('ford-mill',.68,.11+.795,.785)
  check('ford-tower',.9*.63,.11+3.675*.63,.9*.63)
  check('ford-house',.37-.236,.11+.645,.967*.78-.16)
})

test('При недоступной росписи аул сохраняет исходные материалы кампании',async()=>{
  const [leader,knife]=await Promise.all([load('animated'),load('shalta')])
  const scene=new T.Group(),game=new AulBattle()
  createPeople(scene,leader,knife)(game)
  createBuildings(scene,game.sites)(game,1)
  assert.equal(scene.getObjectByName('guard').material,unitMaterials[0])
  for(const name of ['waterwheel','rifle-head']) {
    assert.equal(shader(scene.getObjectByName(name).material).uniforms.microAtlas,undefined)
  }
})
