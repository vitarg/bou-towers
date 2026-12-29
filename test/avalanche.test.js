import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Scene} from 'three'
import {sky} from '../src/argun/air.js'
import {peaks} from '../src/argun/peaks.js'
import {avalancheAge} from '../src/stand/avalanche.js'

test('Лавина сходит только в третьей главе, через пять секунд и ещё раз через 89',()=>{
  for(const index of [0,1]){
    const scene=new Scene()
    peaks(scene,index,sky(scene,false,new Color()))(8.5,0,.4)
    assert.equal(scene.getObjectByName('avalanche'),undefined)
  }
  assert.ok(avalancheAge(4.99)<0)
  assert.equal(avalancheAge(5),0)
  assert.equal(avalancheAge(8.5),3.5)
  assert.equal(avalancheAge(94),0)
})

test('Снег разгоняется от гребня до облаков, пыль рассеивается и повтор совпадает с игрой',()=>{
  const scene=new Scene(),update=peaks(scene,2,sky(scene,true,new Color()))
  const cloud=scene.getObjectByName('avalanche')
  const g=cloud.geometry,{origin,params}=g.attributes
  function frame(time){
    update(time,0,.4)
    assert.equal(cloud.visible,g.instanceCount>0)
    return Array.from({length:g.instanceCount},(_,i)=>[
      origin.getX(i),origin.getY(i),origin.getZ(i),origin.getW(i),params.getY(i),
    ])
  }
  assert.deepEqual(frame(4.9),[])
  const start=frame(6),middle=frame(8),end=frame(10)
  const front=snow=>Math.min(...snow.map(p=>p[1]))
  assert.ok(front(start)>21)
  assert.ok(front(start)>front(middle))
  assert.ok(front(middle)-front(end)>front(start)-front(middle))
  assert.ok(front(end)<12)
  const dust=frame(13)
  assert.ok(dust.length>0&&dust.every(p=>p[4]<.4))
  assert.deepEqual(frame(16),[])
  assert.deepEqual(frame(8),middle)
  const paused=origin.version
  update(8,0,.4)
  assert.equal(origin.version,paused)
  assert.deepEqual(frame(97),middle)
})
