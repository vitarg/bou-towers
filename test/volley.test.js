import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Vector3} from 'three'
import {flight,Volley} from '../src/argun/volley.js'

test('Стрела выходит из башни и достигает цели с учётом высоты берега',()=>{
  const muzzle=new Vector3(3,3.54,2),enemy=new Vector3(6,.15,9)
  const p=new Vector3()
  for(const height of [.74,1.29]) for(const rise of [.45,1]){
    assert.deepEqual(flight(p,muzzle,enemy,height,0,rise),muzzle)
    assert.equal(flight(p,muzzle,enemy,height,.5,rise).y,(height+muzzle.y)*.5+rise)
    assert.deepEqual(flight(p,muzzle,enemy,height,1,rise),new Vector3(enemy.x,height,enemy.z))
  }
})

test('У выстрела одна поза на паузе, после рассеивания дыма в кадре нет частиц',()=>{
  const volley=new Volley()
  const from=new Vector3(-2,3.47,1),target={x:1,z:5}
  const shot={from,target,tower:{kind:'archer'},time:12,flight:.23}
  const view={
    b:{shots:[shot]},
    fx:[{type:'blast',t:12,range:1.65,x:2,y:.6,z:0}],
    position:subject=>subject, targetY:()=>.83,
  }
  const time=12.115,pose=new Matrix4()
  volley.update(view,time)
  assert.equal(volley.darts.count,1)
  volley.darts.getMatrixAt(0,pose)
  const front=new Vector3().setFromMatrixPosition(pose)
  const tip=flight(new Vector3(),from,target,.83,.5,.45)
  assert.ok(front.distanceTo(tip)<1e-5)
  const g=volley.haze.geometry
  const snapshot=()=>['origin','params','tip'].flatMap(key=>
    Array.from(g.attributes[key].array.slice(0,g.instanceCount*4)))
  const data=snapshot()
  assert.ok(g.instanceCount>16)
  assert.ok(data.every(Number.isFinite))
  volley.update(view,time)
  assert.deepEqual(snapshot(),data)
  view.b.shots.length=0
  volley.update(view,12.549)
  assert.equal(volley.darts.count,0)
  assert.ok(g.instanceCount>0)
  volley.update(view,13.2)
  assert.equal(g.instanceCount,0)
  assert.equal(view.fx.length,0)
  assert.ok(volley.children.every(o=>!o.visible))
})
