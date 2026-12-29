import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameBudget} from '../src/argun/quality.js'

test('Единичная задержка и обычные 30 кадров в секунду не снижают качество долины',()=>{
  const cost=new FrameBudget()
  for(let i=0;i<160;i++)assert.equal(cost.add(i===8?.5:1/30),false)
  assert.equal(cost.level,0)
})

test('При устойчивых 24 кадрах в секунду качество снижается по ступеням',()=>{
  const cost=new FrameBudget()
  for(const level of [1,2]){
    for(let i=0;i<39;i++)cost.add(1/24)
    assert.equal(cost.level,level)
  }
})

test('Упрощение под нагрузкой обратимо и требует устойчивого запаса кадров',()=>{
  const cost=new FrameBudget()
  const run=(n,dt)=>Array.from({length:n},()=>cost.add(dt)).filter(Boolean).length
  assert.equal(run(32,.052),1)
  assert.equal(cost.level,1)
  assert.equal(run(20,.089),1)
  assert.equal(cost.level,2)
  cost.reset()
  assert.equal(run(300,1/60),0)
  assert.equal(run(100,1/60),1)
  assert.equal(cost.level,1)
  assert.equal(run(420,1/60),1)
  assert.equal(cost.level,0)
})
