import assert from 'node:assert/strict'
import test from 'node:test'
import {Snowprints} from '../src/argun/traces.js'

function scene(){
  const boots={x:0,z:0}, view={b:{hero:{}},allies:[{root:{position:boots}}],models:new Map()}
  const tracks=new Snowprints()
  tracks.update(view,0)
  return {boots,view,tracks}
}

test('На первой карте в снегу остаются только следы отряда',()=>{
  const pos={x:0,z:0}
  const view={b:{hero:null},allies:[],models:new Map([[{kind:'cavalry'},{root:{position:pos}}]])}
  const tracks=new Snowprints()
  tracks.update(view,0)
  pos.x=1
  tracks.update(view,.5)
  assert.equal(tracks.marks.length,2)
  assert.ok(tracks.marks.every(mark=>mark.hoof))
})

test('В снегу остаются шаги, а стояние и пауза не рисуют дополнительные следы',()=>{
  const {boots,view,tracks}=scene()
  boots.x=2.24
  tracks.update(view,.8)
  const {marks,map,pixels}=tracks,version=map.version
  assert.equal(marks.length,5)
  assert.ok(pixels.some(n=>n>232))
  for(let i=1;i<marks.length;i++)assert.ok(marks[i].z*marks[i-1].z<0)
  tracks.update(view,.8)
  assert.equal(map.version,version)
  tracks.update(view,1.3)
  assert.equal(marks.length,5)
  tracks.update(view,16)
  assert.ok(!pixels.some(n=>n>80) && pixels.some(Boolean))
  tracks.update(view,19)
  assert.equal(marks.length,0)
  assert.ok(!pixels.some(Boolean))
})

test('У конницы свой след, при переносе и новой игре на снегу нет полос',()=>{
  const {boots,view,tracks}=scene()
  const horse={kind:'cavalry'}, pos={x:1,z:1}
  view.models.set(horse,{root:{position:pos}})
  tracks.update(view,.1)
  pos.z+=.81
  boots.x=13
  tracks.update(view,.5)
  assert.equal(tracks.marks.length,2)
  assert.ok(tracks.marks.every(mark=>mark.hoof))
  view.b={hero:{}}
  tracks.update(view,.5)
  assert.equal(tracks.marks.length,0)
  assert.ok(!tracks.pixels.some(Boolean))
  boots.x=12
  tracks.update(view,1)
  assert.equal(tracks.marks.length,2)
  tracks.update(view,.033)
  assert.equal(tracks.marks.length,0)
})

test('После смены погоды на снегу нет следов с сухой дороги',()=>{
  const {boots,view,tracks}=scene()
  boots.z=1.1
  tracks.update(view,.4)
  assert.ok(tracks.marks.length)
  tracks.clear()
  boots.z=3.1
  tracks.update(view,1.4)
  assert.equal(tracks.marks.length,0)
  assert.ok(!tracks.pixels.some(Boolean))
  boots.z=3.6
  tracks.update(view,1.6)
  assert.equal(tracks.marks.length,1)
})
