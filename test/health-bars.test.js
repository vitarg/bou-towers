import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {healthBars} from '../src/effects.js'

function draw(enemies){
  const frames=[],values=[]
  const view={
    w:800,h:600,b:{enemies},position:e=>e,screen:(x,y,z)=>[x,z],
    ctx:{fillRect(x,y,w,h){
      const list=this.fillStyle==='#32201b'?frames:values
      list.push({x,y,w,h})
    }},
  }
  healthBars(view,1)
  return {frames,values}
}

test('В тесном строю видны все три шкалы и сохранена доля здоровья каждого бойца',()=>{
  const units=[.75,.5,.25].map((hp,i)=>Object.freeze({x:320+i*5,z:100+i,kind:'infantry',hp,max:1}))
  const {frames,values}=draw(units)
  assert.equal(frames.length,3)
  for(const [i,a] of frames.entries()){
    const unit=units[2-i]
    assert.equal(a.x+a.w/2,unit.x)
    assert.equal(values[i].w/(a.w-2),unit.hp)
    assert.ok(unit.z-a.y<=15)
    for(const b of frames.slice(i+1))assert.ok(b.y+b.h<=a.y)
  }
})

test('У отдельного бойца обычная ширина, у павшего и за краем карты шкалы нет',()=>{
  const units=[{x:24,z:120,hp:3},{x:30,z:120,hp:0},{x:1040,z:100,hp:5}]
  const {values}=draw(units.map(e=>({...e,kind:'cavalry',max:6})))
  assert.deepEqual(values,[{x:14.5,y:120,w:9.5,h:3}])
})

test('Указатели идут за шапками на мосту даже при совпадающем положении ног',()=>{
  const units=['guard','officer'].map(kind=>({kind,x:30,z:280,hp:3,max:5}))
  const models=new Map(units.map((e,i)=>[e,{cap:{
    geometry:{boundingBox:{max:{y:.5}}},
    matrixWorld:new Matrix4().makeTranslation(30+9*i,1+i*.05,280),
  }}]))
  const tips=[],strokes=[],frames=[],colors=[]
  const view={w:800,h:600,b:{enemies:units},models,screen:(x,y,z)=>[x,z-20*y],
    ctx:{beginPath(){},fillRect(x,y,w){
      assert.equal(strokes.length,2,'Оба указателя должны остаться под шкалами')
      if(this.fillStyle==='#32201b')frames.push([x,x+w])
    },moveTo(){},lineTo(x,y){tips.push([x,y])},fill(){},stroke(){
      colors.push(this.strokeStyle)
      strokes.push(tips.at(-1))
    }}}
  healthBars(view,1)
  assert.ok(frames[0][1]<frames[1][0])
  assert.notEqual(colors[0],colors[1])
  assert.deepEqual(strokes,[[30,248],[39,247]])
})
