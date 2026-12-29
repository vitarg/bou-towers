import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/battle.js'
import { createVillage } from '../src/village.js'

test('Ставни закрываются до прорыва и открываются после волны, выбитые камни остаются', () => {
  const b=new Battle(0)
  const {root,yard}=createVillage(2,true,true)
  const shutters=root.getObjectByName('shutters')
  const wall=root.getObjectByName('gate-wall')
  const intact=wall.instanceMatrix.array.slice(0,wall.count*16)
  const open=shutters.instanceMatrix.array.slice()
  b.start()
  while (b.state==='active' && b.time<100) b.tick()
  const [alarm]=b.alerts, first=b.leaks[0].breachTime
  yard(alarm.start-.01,b)
  assert.deepEqual(shutters.instanceMatrix.array,open)
  yard(alarm.start+.36,b)
  const turning=shutters.instanceMatrix.array.slice()
  assert.notDeepEqual(turning,open)
  yard(first-.01,b)
  assert.notDeepEqual(shutters.instanceMatrix.array,turning)
  assert.ok(!root.getObjectByName('water-carrier').visible && !root.getObjectByName('potter').visible)
  assert.deepEqual(wall.instanceMatrix.array.slice(0,wall.count*16),intact)
  yard(first+.21,b)
  const falling=wall.instanceMatrix.array.slice()
  assert.ok(root.getObjectByName('cracked-plaster').visible)
  assert.equal(yard(first+.21,b),false)
  yard(first+1,b)
  assert.notDeepEqual(wall.instanceMatrix.array,falling)
  yard(first+.21,b)
  assert.deepEqual(wall.instanceMatrix.array,falling)
  yard(b.time+5,b)
  assert.deepEqual(shutters.instanceMatrix.array,open)
  assert.ok(root.getObjectByName('water-carrier').visible && root.getObjectByName('potter').visible)
  assert.notDeepEqual(wall.instanceMatrix.array.slice(0,intact.length),intact)
})

test('Крыши и дым следуют за потерей прочности, перемоткой и перезапуском в обоих стилях', () => {
  for (const painted of [true,false]) {
    const b=new Battle(2,()=>{},painted)
    const {root,yard}=createVillage(4,painted,painted)
    root.scale.x=-1
    const broken=()=>root.children.filter(o=>o.name==='roof' && o.rotation.z).length
    const smoke=root.getObjectByName('roof-smoke')
    const wall=root.getObjectByName('gate-wall')
    const intact=wall.count
    b.start()
    b.queue.length=0
    for (const [i,kind] of ['officer','officer','officer','infantry'].entries()) {
      b.spawn({kind,path:i%2})
      b.enemies.at(-1).progress=b.roads[i%2].length
      b.queue=[{at:100}]
      b.tick(1)
      yard(b.time+.58,b)
      assert.equal(broken(),Math.min(3,i+1))
      assert.equal(smoke.visible,true)
    }
    assert.equal(b.state,'lost')
    yard(b.time,b)
    assert.equal(broken(),3)
    yard(.5,b)
    assert.equal(broken(),0)
    assert.equal(smoke.visible,false)
    yard(2.8,b)
    assert.equal(broken(),2)
    yard(0,new Battle(2))
    assert.equal(broken(),0)
    assert.equal(wall.count,intact)
    assert.equal(smoke.visible,false)
    assert.equal(root.getObjectByName('cracked-plaster').visible,false)
  }
})
