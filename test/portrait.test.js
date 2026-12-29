import test from 'node:test'
import './load-towers.js'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from 'three'
import {Portrait} from '../src/argun/portrait.js'
import {Battle} from '../src/battle.js'

function setup(index=1,w=1280,h=800){
  const b=new Battle(index)
  const land={woodland:[],heroY:()=>.04}
  const camera=new PerspectiveCamera(38,w/h,.12,240)
  const lens=new Portrait({b,w,h,land,scene:{fog:{}}})
  function frame(){
    lens.compose(camera)
    camera.updateMatrixWorld()
    return y=>new Vector3(b.hero.x,y+.04,b.hero.z).project(camera)
  }
  lens.reset()
  return {b,land,lens,camera,frame}
}

test('В портрете видны голова и ноги героя, при повороте камеры герой остаётся на месте',()=>{
  for(const [w,h] of [[1280,800],[390,844],[844,390],[1920,865],[320,568]]){
    for(let map=1;map<3;map++){
      const {b,lens,frame}=setup(map,w,h)
      const before=[b.hero.x,b.hero.z,b.hero.yaw,b.time,b.gold]
      for(const [dx,dy] of [[0,0],[205,150],[-578,-320],[1555,0],[0,570]]){
        lens.pan(dx,dy)
        const point=frame()
        for(const y of [0,.96,1.78]){
          const p=point(y)
          assert.ok(Math.abs(p.x)<.47 && Math.abs(p.y)<.8 && p.z<1,JSON.stringify({p,w,h,dx,dy,y}))
        }
      }
      assert.deepEqual([b.hero.x,b.hero.z,b.hero.yaw,b.time,b.gold],before)
    }
  }
})

test('Камера обходит башню и ель, увеличение и возврат не меняют карту',()=>{
  const {b,land,lens,camera,frame}=setup()
  const position=(yaw,d)=>({x:b.hero.x+Math.sin(yaw)*d,z:b.hero.z+Math.cos(yaw)*d})
  const original=lens.yaw
  b.pads=[{...position(original,3.8),tower:{kind:'rifle'}}]
  lens.reset()
  assert.notEqual(lens.yaw,original)
  const alternate=lens.yaw
  land.woodland.push({...position(alternate,4.1),y:0,h:5})
  lens.reset()
  assert.notEqual(lens.yaw,original)
  assert.notEqual(lens.yaw,alternate)
  const p=frame()(.93),location=camera.position.clone()
  lens.zoomBy(9)
  frame()
  assert.ok(camera.fov>12&&camera.fov<20)
  lens.reset()
  assert.ok(p.distanceTo(frame()(.93))<1e-8)
  assert.ok(location.distanceTo(camera.position)<1e-8)
})
