import assert from 'node:assert/strict'
import test from 'node:test'
import { OrthographicCamera, Vector3 } from 'three'
import { AulBattle } from '../src/aul/battle.js'
import { trackingCamera } from '../src/aul/camera.js'
import { height } from '../src/aul/map.js'

test('Обзор держит в кадре обе дороги, ворота и всадника на краю карты',()=>{
  const game=new AulBattle(), camera=new OrthographicCamera(-1,1,1,-1,.1,95)
  const tracking=trackingCamera(camera)
  for(const ratio of [390/844,844/390,16/9])for(const x of [-11,9.55]){
    Object.assign(game.hero,{x,z:5})
    tracking.reset()
    assert.ok(tracking.toggle())
    tracking.frame(game,ratio,0,false)
    camera.updateMatrixWorld()
    const points=[game.hero,...game.sites.filter(s=>ratio>1 || s.kind==='gate')]
    for(const {x,z} of points){
      for(const h of [0,2.4]){
        const p=new Vector3(x,height(x,z)+h,z).project(camera)
        assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1,`Вне кадра ${ratio} (${x},${z})`)
      }
    }
  }
})

test('Камера помнит приближение, не двигается на паузе и убирает толчок при сниженной анимации',()=>{
  const game=new AulBattle(), camera=new OrthographicCamera()
  const {frame,wheel,toggle,reset}=trackingCamera(camera)
  const original=frame(game,1.6,0,false)
  wheel(-120)
  const close=frame(game,1.6,1,true)
  assert.ok(close<original)
  toggle()
  assert.equal(frame(game,1.6,0,false),close)
  assert.ok(frame(game,1.6,1,true)>original)
  toggle()
  assert.equal(frame(game,1.6,1,true),close)
  const still=camera.position.clone()
  game.time=.04
  game.hero.lastCharge=0
  frame(game,1.6,.04,false)
  assert.ok(camera.position.y>still.y)
  frame(game,1.6,.04,true)
  assert.ok(still.distanceTo(camera.position)<1e-8)
  reset()
  assert.equal(frame(game,1.6,0,false),original)
})
