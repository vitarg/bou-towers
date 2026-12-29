import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {AulBattle} from '../src/aul/battle.js'
import {trackingCamera} from '../src/aul/camera.js'
import {BankReflection} from '../src/aul/reflections.js'
import {riverFlow} from '../src/aul/river.js'

function setup(){
  const scene=new T.Scene(),landscape=new T.Group()
  scene.add(landscape)
  const {uniforms}=riverFlow(()=>1,()=>-.1)
  landscape.userData.reflection=uniforms
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,95)
  const tracking=trackingCamera(camera)
  const renderer={
    extensions:{has:()=>false},
    shadowMap:{autoUpdate:false,needsUpdate:true},
    getClearColor:color=>color.set(0x224466),
    getClearAlpha:()=>1,
    setClearColor(color,alpha){this.color=color;this.alpha=alpha},
    getRenderTarget(){return this.target},
    setRenderTarget(target){this.target=target},
    passes:0,
    render(){this.passes++},
  }
  const view={b:new AulBattle(),scene,renderer,sceneryTime:0,renderLevel:0,sun:{shadow:{map:{}}}}
  const mirror=new BankReflection(view,landscape)
  function draw(){
    tracking.frame(view.b,1.6,1/60,true)
    mirror.render(camera,1440,900)
  }
  Object.assign(view.b.hero,{x:1,z:5})
  return {scene,view,renderer,mirror,landscape,camera,tracking,draw,u:uniforms}
}

test('В ауле отражённый луч попадает на тот же предмет при смене ракурса и высоты воды',()=>{
  const {view,camera,tracking,draw,u}=setup()
  for(const [x,y,z,water] of [[1,.53,7.44,-.1],[-7,1.32,5,.24]]){
    view.b.hero.x=x
    tracking.reset()
    for(const angle of ['обзор','вблизи']){
      if(angle==='обзор')tracking.toggle()
      else tracking.wheel(-160)
      draw()
      assert.equal(u.bankReady.value,true)
      const ray=camera.getWorldDirection(new T.Vector3())
      ray.y*=-1
      const part=new T.Vector3(x,y,z),point=part.clone().addScaledVector(ray,(water-y)/ray.y)
      const clip=u.bankClip.value
      const a=part.applyMatrix4(clip),b=point.applyMatrix4(clip)
      assert.ok(Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))<1)
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6)
      assert.ok(new T.Vector3(x,-.11,z).applyMatrix4(clip).z< -1)
    }
  }
})

test('Зеркало ждёт карты теней и обновляется при смене поля, затем освобождается в экономном режиме',()=>{
  const {view,renderer,mirror,draw,u}=setup()
  view.sun.shadow.map=null
  draw()
  assert.equal(renderer.passes,0)
  assert.equal(u.bankReady.value,false)
  view.sun.shadow.map={}
  draw()
  assert.equal(u.bankImage.value.type,T.UnsignedByteType)
  view.sceneryTime+=1/120
  draw()
  assert.equal(renderer.passes,1)
  view.b=new AulBattle()
  Object.assign(view.b.hero,{x:1,z:5})
  draw()
  assert.equal(renderer.passes,2)
  view.sceneryTime+=1/60
  draw()
  assert.equal(renderer.passes,3)
  let released=false
  mirror.target.addEventListener('dispose',()=>{released=true})
  view.renderLevel=2
  draw()
  assert.equal(renderer.passes,3)
  assert.ok(released)
  assert.equal(u.bankReady.value,false)
  assert.equal(u.bankImage.value,null)
})

test('После прерванного отражения видны земля и фон, восстановлены тени и цвет очистки',()=>{
  const {scene,landscape,renderer,draw,u}=setup()
  const main=renderer.target={},background=scene.background=new T.Color(0xefffff)
  renderer.render=()=>{
    assert.ok(!landscape.visible&&!renderer.shadowMap.needsUpdate)
    assert.equal(scene.background,null)
    assert.equal(renderer.alpha,0)
    throw Error('mirror interrupted')
  }
  assert.throws(draw,/mirror interrupted/)
  assert.equal(renderer.target,main)
  assert.equal(renderer.alpha,1)
  assert.equal(renderer.color.getHex(),0x224466)
  assert.equal(scene.background,background)
  assert.ok(landscape.visible&&renderer.shadowMap.needsUpdate)
  assert.equal(u.bankReady.value,false)
})
