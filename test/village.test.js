import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { Battle } from '../src/battle.js'
import { createVillage } from '../src/village.js'
import { villagePlan } from '../src/village-plan.js'

test('Кувшин проходит над каменным бортиком и зачерпывает воду горлышком', () => {
  const {x,z,diameter}=villagePlan(true).well
  for (const painted of [false,true]) {
    const {root,yard}=createVillage(2,true,painted)
    const jug=root.getObjectByName('water-carrier').getObjectByName('water-jug')
    const ray=new Raycaster(new Vector3(x+.01,.7,z),new Vector3(0,-1,0))
    const surface=()=>ray.intersectObject(root.getObjectByName('aul'))[0].point.y
    const water=surface()
    ray.ray.origin.z-=diameter*.42
    const rim=surface()
    assert.ok(rim>water)
    const point=new Vector3(), vertices=jug.geometry.attributes.position
    for (let frame=65;frame<=82;frame++) {
      yard(frame/10)
      root.updateMatrixWorld()
      for (let i=0;i<vertices.count;i++) {
        point.fromBufferAttribute(vertices,i).applyMatrix4(jug.matrixWorld)
        if (Math.hypot(point.x-x,point.z-z)>diameter*.32) assert.ok(point.y>rim)
      }
      if (frame===74) assert.ok(new Box3().setFromObject(jug.getObjectByName('jug-water'),true).min.y<water)
    }
  }
})

test('У колодца слышен один плеск, его прерывает тревога, створки не хлопают при перемотке',()=>{
  for(const mirrored of [false,true]){
    const b=new Battle(mirrored?2:0)
    const {root,yard}=createVillage(2,true,true)
    const [x,z]=b.map.village
    root.position.set(x,0,z)
    root.scale.x=Math.sign(x)
    const events=[],hear=f=>events.push(f)
    b.alerts.push({start:7.3,end:12})
    for(let i=1;i<=660;i++){
      yard(i/60,b,hear)
      yard(i/60,b,hear)
    }
    const cues=name=>events.filter(f=>f.name===name)
    assert.deepEqual(cues('pour').map(f=>f.stop),[false,true])
    assert.deepEqual(cues('well').map(f=>f.stop),[false,true])
    const [dip,lift]=cues('well')
    assert.ok(dip.t>6.6&&dip.t<7.3&&lift.t>7.3&&lift.t<7.6)
    assert.ok(Math.abs(dip.x-(x-Math.sign(x)*.44))<.01&&dip.z>z+1)
    assert.equal(cues('door').length,3)
    assert.equal(cues('latch').length,3)
    assert.ok(cues('shutter').length>2&&cues('shutter').every(f=>f.t>=7.85&&f.t<8.26))
    const count=events.length
    for(const t of [3.7,7.2,9,16,0])yard(t,b,hear)
    assert.equal(events.length,count)
  }
})

test('Без жителя у верхней лестницы слышен только кувшин у стены',()=>{
  const {yard}=createVillage(3,false)
  const events=[]
  for(let i=0;i<100;i++)yard(i/10,undefined,f=>events.push([f.name,f.stop]))
  assert.deepEqual(events,[['pour',false],['pour',true]])
})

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
