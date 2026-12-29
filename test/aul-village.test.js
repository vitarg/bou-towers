import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Matrix4, Vector3 } from 'three'
import { AulBattle } from '../src/aul/battle.js'
import { height } from '../src/aul/map.js'
import { createVillage } from '../src/aul/village.js'

function village() {
  const scene=new Group(),game=new AulBattle()
  const draw=createVillage(scene,game.sites)
  draw(game,1)
  return {game,draw,find:name=>scene.getObjectByName(name)}
}

test('Днём у колодца набирают воду и поливают грядки, на паузе работа замирает',()=>{
  const {game,draw,find}=village()
  const carrier=find('water-carrier'), grower=find('grower'), head=find('sheep-head')
  const lip=person=>person.getObjectByName('water-jug').localToWorld(new Vector3(0,.085,0))
  const first=grower.position.x, grazing=head.instanceMatrix.array.slice()
  game.time=1.1
  draw(game,1)
  const water=lip(carrier)
  assert.ok(Math.hypot(water.x-10.98,water.z-5.84)<.38)
  assert.notDeepEqual(head.instanceMatrix.array,grazing)
  game.time=3.45
  draw(game,1)
  assert.ok(grower.position.x>first+1 && lip(grower).z<-4.5)
  game.time=4
  draw(game,1)
  const pour=lip(carrier), version=head.instanceMatrix.version
  assert.ok(pour.x<10.55 && pour.y>.45)
  draw(game,1)
  assert.deepEqual(lip(carrier),pour)
  assert.equal(head.instanceMatrix.version,version)
  draw(game,1,true)
  assert.deepEqual(head.instanceMatrix.array,grazing)
  assert.equal(grower.position.x,first)
})

test('К сумеркам овцы уходят по склону, двор пустеет до рассвета',()=>{
  const {game,draw,find}=village()
  const shins=find('sheep-shin'), matrix=new Matrix4(), hoof=new Vector3()
  const yard=find('water-carrier').parent
  const from=find('grower').position.x
  game.startNight()
  for(let i=0;i<100;i++){
    game.tick()
    draw(game,1-game.phaseTime/2)
    for(let n=0;n<shins.count;n++){
      shins.getMatrixAt(n,matrix)
      hoof.set(0,-1,0).applyMatrix4(matrix)
      assert.ok(hoof.x>10 && hoof.x<12.5 && hoof.z>1.12 && hoof.z<4.7)
      const gap=hoof.y-height(hoof.x,hoof.z)
      assert.ok(gap>-.001 && gap<.13)
    }
  }
  assert.ok(hoof.x>11.8 && find('grower').position.x>from+1)
  while(game.phase==='dusk')game.tick()
  draw(game,0)
  assert.ok(!yard.visible)
  game.changePhase('dawn')
  draw(game,.6)
  assert.ok(yard.visible)
})

test('Мастер работает после постройки и усиления ворот, при новой партии не остаётся',()=>{
  const {game,draw,find}=village()
  const gate=game.sites.find(s=>s.kind==='gate')
  const mason=find('mason'), mallet=find('mallet')
  const strike=()=>mallet.localToWorld(new Vector3(0,0,.19))
  Object.assign(game.hero,{x:gate.x,z:gate.z})
  assert.ok(!mason.visible)
  for(const time of [0,2]) {
    game.time=time
    assert.ok(game.buy(gate))
    draw(game,1)
    assert.ok(mason.visible && mason.position.z<gate.z-1)
    const low=strike()
    game.time+=.32
    draw(game,1)
    assert.ok(strike().y>low.y+.4)
    if(!time){
      game.time=1.8
      draw(game,1)
      assert.ok(!mason.visible)
    }
  }
  draw(new AulBattle(),1)
  assert.ok(!mason.visible)
})
