import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import './load-towers.js'
import { AulBattle } from '../src/aul/battle.js'
import { createBuildings } from '../src/aul/buildings.js'

function purchase(kind) {
  const game=new AulBattle(), root=new Group()
  const site=game.sites.find(s=>s.kind===kind && s.lane==='ford')
  const draw=createBuildings(root,game.sites)
  const at=time=>{game.time=time;draw(game,1)}
  Object.assign(game.hero,{x:site.x-.8,z:5,speed:5})
  at(0)
  assert.ok(game.buy(site))
  at(0)
  return {game,root,site,draw,at,model:root.getObjectByName(site.id)}
}

test('Створки не дёргаются при остановке всадника и закрываются за ним по времени боя',()=>{
  const {game,model,at}=purchase('gate')
  const [left,right]=model.children[0].children
  at(1)
  const open=left.rotation.y
  assert.ok(open>1.5)
  game.hero.speed=0
  at(1.05)
  assert.equal(left.rotation.y,open)
  game.hero.x=3
  at(1.07)
  const closing=left.rotation.y
  assert.ok(closing>0 && closing<open)
  assert.equal(right.rotation.y,-closing)
  at(1.07)
  assert.equal(left.rotation.y,closing)
  at(2)
  assert.ok(left.rotation.y<.001)
})

test('Стрелок перезаряжает ружьё даже при пропуске кадра выстрела и успевает выстрелить при обвале',()=>{
  const {site,model,at}=purchase('tower')
  const muzzle=model.getObjectByName('aul-muzzle')
  const charge=model.getObjectByName('rifle-charge')
  at(1)
  muzzle.userData.aim=new Vector3(-2,.8,5)
  site.lastAttack=2
  at(2.07)
  const shot=muzzle.userData.shotPoint.clone()
  assert.ok(shot.y>2 && shot.distanceTo(muzzle.getWorldPosition(new Vector3()))>.01)
  at(2.5)
  assert.equal(charge.scale.x,1)
  assert.deepEqual(muzzle.userData.shotPoint,shot)
  site.hp=0
  site.lastAttack=3.4
  site.yaw=-Math.PI/2-.5
  muzzle.userData.aim=new Vector3(-1,.8,4)
  at(3.43)
  assert.ok(muzzle.userData.shotPoint.distanceTo(shot)>.1)
})

test('Мельница строится и обрушивается постепенно, колесо останавливается по инерции и сбрасывается при повторе',()=>{
  const {game,site,model,at,draw}=purchase('mill')
  const [solid,lot,ruin]=model.children
  const wheel=model.getObjectByName('waterwheel')
  assert.equal(wheel.position.y,.44)
  assert.ok(lot.visible)
  at(.24)
  const level=solid.children[0].material.clippingPlanes[0]
  const start=level.constant
  at(1)
  assert.ok(level.constant>start && !lot.visible)
  const angle=wheel.rotation.z
  site.hp=0
  at(1)
  assert.equal(wheel.position.y,.44)
  at(1.3)
  const falling=wheel.position.y
  assert.ok(falling<.44 && falling>.24 && wheel.rotation.z>angle)
  assert.ok(solid.visible && ruin.visible && ruin.children[0].position.y>0)
  const paused=wheel.rotation.z
  at(1.3)
  assert.equal(wheel.rotation.z,paused)
  at(2)
  assert.equal(wheel.position.y,.24)
  assert.ok(!solid.visible && ruin.visible && !ruin.children[0].position.y)
  game.dawn()
  at(2)
  at(2.3)
  assert.ok(wheel.position.y>.24 && wheel.position.y<.44)
  draw(new AulBattle(),1)
  assert.ok(lot.visible && !solid.visible && !ruin.visible)
  assert.equal(wheel.rotation.z,0)
  assert.equal(wheel.position.y,.44)
})
