import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {Battle} from '../src/battle.js'
import {Approach} from '../src/approach.js'
import {powder,smoke,soil} from '../src/argun/powder.js'

function setup(index,wave,painted=true){
  const b=new Battle(index)
  b.wave=wave
  b.time=57
  const camera=new PerspectiveCamera(40,1.7,.1,90)
  camera.position.set(0,26,30)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const view={b,camera,painted,land:{groundY:()=>.1},aftermath:{wetness:0,weather:{at:()=>0}}}
  const approach=new Approach(painted,b.roads)
  const {geometry:g}=approach.cloud
  const at=t=>{
    approach.update(view,(b.started??b.time)+t)
    return g.instanceCount
  }
  return {at,approach,b,g,view}
}

test('У Брода сначала слышны копыта, потом видна пыль и лишь потом появляется конница',()=>{
  const {b,at,approach,g}=setup(1,0)
  assert.equal(at(20),0)
  assert.equal(approach.level,0)
  b.start()
  const schedule=structuredClone(b.queue)
  assert.equal(at(16),0)
  assert.equal(approach.level,0)
  assert.equal(at(18.5),0)
  const faint=approach.level
  assert.ok(faint>0&&approach.pan<0)
  assert.ok(at(20.8)>0)
  assert.ok(approach.level>faint)
  const gate=b.roads[1].at(0)
  const {origin,tip}=g.attributes
  assert.ok(Math.abs(origin.getZ(0)-gate.z)<1)
  assert.equal(tip.getW(0),soil)
  assert.deepEqual(b.queue,schedule)
  assert.ok(at(21)>0)
  assert.equal(approach.level,0)
  assert.equal(at(23),0)
  assert.equal(approach.cloud.visible,false)
})

test('Пыль не повторяется перед каждым всадником и не сопровождает пехоту',()=>{
  const {b,at,approach}=setup(0,0)
  b.start()
  for(let t=0;t<28;t+=.25){
    assert.equal(at(t),0)
    assert.equal(approach.level,0)
  }
  const third=setup(0,2,false)
  third.b.start()
  // The Classic entrance starts in a rock cut. Lead the riders out of it.
  assert.ok(third.at(8)>0)
  assert.ok(third.g.attributes.origin.getX(0)>third.b.roads[0].at(0).x)
  assert.ok(third.at(8.7)>0)
  assert.ok(third.at(9.2)>0)
  for(let t=11;t<16;t+=.25){
    assert.equal(third.at(t),0)
    assert.equal(third.approach.level,0)
  }
  assert.ok(third.at(29.5)>0)
})

test('Всадники на двух дорогах выходят сразу, а в повторе пыль привязана к прежней волне',()=>{
  const {b,at,approach,g,view}=setup(2,5)
  b.start()
  const n=at(0)
  const {origin}=g.attributes
  assert.ok(n>0&&origin.getZ(0)<0&&origin.getZ(n-1)>0)
  assert.equal(approach.level,0)
  b.tick()
  assert.equal(b.enemies.length,2)
  at(24.6)
  assert.ok(approach.pan>0)
  const pose=origin.array.slice()
  b.state='ready'
  b.wave++
  assert.equal(at(24.6),0)
  view.director={replay:{}}
  at(0)
  assert.ok(at(24.6)>0)
  assert.deepEqual(origin.array.slice(0,g.instanceCount*4),pose.slice(0,g.instanceCount*4))
  assert.equal(approach.level,0)
})

test('Над мокрой дорогой поднимаются брызги, над снежной — снег',()=>{
  const {view,b,g,at}=setup(2,0)
  b.start()
  view.aftermath.wetness=1
  assert.ok(at(2.6)>0)
  const {tip}=g.attributes
  assert.equal(tip.getW(0),smoke)
  view.aftermath.weather.at=()=>2
  assert.ok(at(2.6)>0)
  assert.equal(tip.getW(0),powder)
})
