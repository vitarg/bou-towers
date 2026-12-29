import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,OrthographicCamera,Vector3} from 'three'
import {AulBattle} from '../src/aul/battle.js'
import {createBuildings} from '../src/aul/buildings.js'
import {trackingCamera} from '../src/aul/camera.js'
import {riverFlow} from '../src/aul/river.js'

function millScene(){
  const game=new AulBattle(),scene=new Group()
  const mill=game.sites.find(s=>s.kind==='mill')
  game.sites=[mill]
  const build=createBuildings(scene,game.sites)
  const rotor=scene.getObjectByName('waterwheel')
  const {uniforms,update}=riverFlow(()=>1,()=>-.1)
  function draw(time){
    game.time=time
    build(game,1)
    update(game,time,rotor)
  }
  return {game,mill,rotor,draw,uniforms}
}

test('Отражение стены следует за срезом стройки, а ось опускается при разрушении мельницы',()=>{
  const {mill,rotor,draw,uniforms}=millScene()
  const {millWall,wheel,wheelAngle,wheelLocal}=uniforms
  draw(0)
  assert.equal(millWall.value.w,0)
  assert.equal(wheel.value.z,0)
  Object.assign(mill,{built:true,hp:mill.maxHp})
  draw(1)
  draw(1.23)
  const partial=millWall.value.w
  assert.ok(partial>0&&partial<1.43)
  draw(2)
  assert.ok(millWall.value.w>1.43)
  assert.equal(wheel.value.z,1)
  assert.ok(wheelAngle.value>0)
  assert.equal(wheelAngle.value,rotor.rotation.z)
  const axle=new Vector3().applyMatrix4(wheelLocal.value.clone().invert())
  mill.hp=0
  draw(2.2)
  draw(2.55)
  assert.equal(wheel.value.z,0)
  assert.ok(millWall.value.w>0&&millWall.value.w<1.43)
  draw(3)
  assert.equal(millWall.value.w,0)
  assert.ok(new Vector3().applyMatrix4(wheelLocal.value.clone().invert()).y<axle.y)
  const spoke=new Vector3(0,.54,.16)
  const local=rotor.localToWorld(spoke.clone()).applyMatrix4(wheelLocal.value)
  assert.ok(local.distanceTo(spoke)<1e-6)
})

test('Лучи в обзоре и при приближении пересекают ту же спицу на разных участках воды',()=>{
  const {game,mill,rotor,draw,uniforms}=millScene()
  Object.assign(mill,{built:true,hp:mill.maxHp})
  draw(0)
  draw(.4)
  const camera=new OrthographicCamera(-1,1,1,-1,.1,95)
  const tracking=trackingCamera(camera)
  const spoke=new Vector3(0,.34,.16)
  const world=rotor.localToWorld(spoke.clone())
  const level=uniforms.contact.value.z
  function onWater(){
    tracking.frame(game,1.6,1/60,true)
    camera.updateMatrixWorld()
    // Read the same row of the view matrix as the orthographic shader.
    const m=camera.matrixWorldInverse.elements
    const reflected=new Vector3(-m[2],m[6],-m[10])
    const p=world.clone().addScaledVector(reflected,(level-world.y)/reflected.y)
    const mirrored=world.clone()
    mirrored.y=2*level-world.y
    const a=mirrored.project(camera),b=p.clone().project(camera)
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6)
    const local=uniforms.wheelLocal.value
    const origin=p.clone().applyMatrix4(local),dir=reflected.transformDirection(local)
    const hit=origin.addScaledVector(dir,(.16-origin.z)/dir.z)
    assert.ok(hit.distanceTo(spoke)<1e-6)
    return p.z
  }
  tracking.toggle()
  const wide=onWater()
  tracking.wheel(-160)
  assert.ok(onWater()>wide+.2)
})
