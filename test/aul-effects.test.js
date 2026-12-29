import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { createEffects } from '../src/aul/effects.js'
import { flash, smoke, soil, streak } from '../src/argun/powder.js'
import { paint } from '../src/argun/surfaces.js'
import { createSites } from '../src/aul/map.js'

const enemy={x:-3,z:5}
const rider={x:2,z:5}
const gate=createSites().find(s=>s.id==='ford-gate')
const house=createSites().find(s=>s.id==='ford-house')

function field(){
  const scene=new Group(), hits=[]
  const muzzle=new Vector3(1,1.5,5)
  const fx=createEffects(scene,{position:new Vector3(-15,16,6)},{hit:(...args)=>hits.push(args)})
  const [cloud,chips]=scene.children
  const g=cloud.geometry, {origin,tip,params}=g.attributes
  function draw(time,reduced=false,cheap=false,light=0){
    fx.update(time,muzzle,light,52,reduced,cheap)
    return Array.from({length:g.instanceCount},(_,i)=>({
      at:new Vector3().fromBufferAttribute(origin,i),radius:origin.getW(i),
      kind:tip.getW(i),strength:params.getY(i),end:new Vector3().fromBufferAttribute(tip,i)
    }))
  }
  return {scene,fx,cloud,chips,muzzle,hits,draw}
}

test('Оба ствола дают вспышку у среза, а дым уходит по направлению выстрела даже после поворота',()=>{
  const {scene,fx,muzzle,draw}=field()
  const tower=new Group(), barrel=new Group()
  tower.name='ford-tower'
  barrel.name='aul-muzzle'
  barrel.userData.shotPoint=new Vector3(2,3,6)
  tower.add(barrel)
  scene.add(tower)
  fx.strike('shot',rider,enemy,1)
  fx.strike('shot',createSites().find(s=>s.id===tower.name),enemy,1)
  const start=draw(1)
  for(const point of [muzzle,barrel.userData.shotPoint]){
    assert.ok(start.some(p=>p.kind===flash && p.at.equals(point)))
    assert.ok(start.some(p=>p.kind===streak && p.at.equals(point) && p.end.x<0))
  }
  const pause=draw(1.05)
  muzzle.set(8,1,7)
  barrel.userData.shotPoint.set(-1,4,0)
  assert.deepEqual(draw(1.05),pause)
  const plume=draw(1.28)
  assert.ok(plume.length && plume.every(p=>p.kind===smoke && p.at.x<2 && p.at.x>-.5))
  assert.ok(draw(1.28,false,true).length<plume.length)
  assert.deepEqual(draw(2.2),[])
})

test('Сабля касается через десятую долю секунды, из ворот летят щепки, со стены — крошка и искры',()=>{
  const {fx,draw,chips,hits}=field()
  fx.strike('hit',enemy,rider,0)
  assert.deepEqual(hits,[[rider,.1,true]])
  assert.deepEqual(draw(.099),[])
  assert.ok(draw(.1).some(p=>p.kind===streak))
  fx.reset()
  fx.strike('hit',enemy,gate,0)
  assert.deepEqual(draw(.09),[])
  assert.equal(chips.count,0)
  const wood=draw(.15)
  assert.ok(wood.length && wood.every(p=>p.kind===soil && p.at.x<gate.x))
  assert.ok(chips.count>0)
  const pose=chips.instanceMatrix.array.slice()
  assert.deepEqual(draw(.15),wood)
  assert.deepEqual(chips.instanceMatrix.array,pose)
  fx.reset()
  fx.strike('hit',rider,house,0)
  const stone=draw(.15)
  assert.ok(stone.some(p=>p.kind===smoke) && stone.some(p=>p.kind===streak))
  assert.ok(chips.count>0)
  assert.equal(hits.length,1)
})

test('Звук удара совпадает с замахом тяжёлого бойца и не повторяется на следующем кадре',()=>{
  const {fx,muzzle,hits}=field(), sounds=[]
  const frame=time=>fx.update(time,muzzle,0,52,false,false,(name,point,heavy)=>sounds.push([name,point.x,!!heavy]))
  fx.strike('hit',{...enemy,heavy:true},rider,0)
  assert.deepEqual(hits,[[rider,.22,true]])
  frame(.19)
  assert.deepEqual(sounds,[])
  frame(.22)
  frame(.23)
  assert.deepEqual(sounds,[['slash',rider.x-.16,true]])
  const armored={...enemy,heavy:true}
  fx.strike('charge',rider,armored,.3)
  frame(.3)
  assert.deepEqual(hits.at(-1),[armored,.3,false])
  assert.deepEqual(sounds[1],['charge',armored.x+.32,true])
  for(const target of [gate,house,armored])fx.strike('hit',rider,target,.4)
  fx.strike('hit',enemy,rider,.4,true)
  frame(.5)
  assert.deepEqual(sounds.map(([name])=>name),['slash','charge','timber','masonry','shield','shield'])
})

test('Прицельный выстрел заметнее, уменьшение движения оставляет только слабую вспышку и след',()=>{
  const {fx,draw,cloud,chips}=field()
  fx.strike('shot',rider,enemy,0)
  const regular=draw(0).find(p=>p.kind===flash)
  fx.reset()
  fx.strike('shot',{...rider,cooldown:10},{...enemy,heavy:true},0)
  const aimed=draw(0).find(p=>p.kind===flash)
  assert.ok(aimed.radius>regular.radius)
  fx.strike('ruin',gate,gate,0)
  const reduced=draw(.04,true)
  assert.ok(reduced.some(p=>p.kind===flash && p.strength<regular.strength))
  assert.ok(reduced.every(p=>p.kind===flash || p.kind===streak))
  assert.equal(chips.count,0)
  const {uniforms}=cloud.material
  assert.equal(uniforms.flecks.value,paint.field.value)
  assert.notEqual(uniforms.dusk,paint.sunHeight)
  assert.notEqual(uniforms.climate,paint.climate)
  assert.notEqual(uniforms.sunlight,paint.mountainKey)
  assert.ok(uniforms.dusk.value>0)
  assert.deepEqual(draw(.2,true,false,1),[])
  assert.equal(uniforms.dusk.value,0)
})

test('При стройке оседает пыль, при обвале падают обломки, повтор очищает оба слоя',()=>{
  const {fx,draw,cloud,chips}=field()
  fx.strike('built',house,house,1)
  assert.ok(draw(1.15).some(p=>p.kind===soil))
  assert.equal(chips.count,0)
  fx.strike('ruin',house,house,2)
  assert.ok(draw(2.15).some(p=>p.kind===smoke))
  assert.ok(chips.count>0)
  fx.reset()
  assert.ok(!cloud.visible && !chips.visible)
  assert.deepEqual(draw(2.15),[])
  assert.equal(chips.count,0)
})
