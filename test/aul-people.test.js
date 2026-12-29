import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AulBattle } from '../src/aul/battle.js'
import { height } from '../src/aul/map.js'
import { createPeople, meleeDelay } from '../src/aul/people.js'

const assets=await Promise.all(['animated','shalta'].map(async name=>{
  const file=await readFile(new URL(`../art/zelimkhan/${name}.glb`,import.meta.url))
  return new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
}))

test('Обе стороны рубят перед собой и возвращают саблю сбоку, пауза сохраняет позу',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  battle.guards=[{...battle.guards[0],x:0,z:0,yaw:0,lastAttack:0}]
  battle.enemies=[{...battle.guards[0],x:3}]
  function tips(time) {
    battle.time=time
    pose(battle)
    return ['guard','infantry'].map((name,i)=>{
      const sword=scene.getObjectByName(name).getObjectByName('mount-sabre-arm')
      // Last bevel of the curved blade in art/models/mounted.py.
      const tip=sword.localToWorld(new Vector3(.1865,.638,.338))
      return tip.sub(new Vector3(i*3,height(i*3,0),0))
    })
  }
  const ready=tips(0), raised=tips(.033), contact=tips(.1)
  assert.deepEqual(tips(.1),contact)
  const low=tips(.16), outside=tips(.33)
  for (let i=0;i<2;i++) {
    assert.ok(raised[i].y>ready[i].y+.15 && raised[i].x<ready[i].x && raised[i].z<ready[i].z)
    assert.ok(Math.abs(contact[i].x)<.13 && contact[i].z>.85 && contact[i].y>.65)
    assert.ok(low[i].x<0 && low[i].y<contact[i].y)
    assert.ok(outside[i].x>.45 && outside[i].y<contact[i].y)
  }
})

test('Тяжёлый боец дольше замахивается и успевает ответить после встречного удара',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const enemy={...battle.guards[0],x:0,z:0,yaw:0,heavy:true,lastAttack:0}
  battle.enemies=[enemy]
  battle.guards=[]
  pose.hit(enemy,.1)
  function tip(time) {
    battle.time=time
    pose(battle)
    const sword=scene.getObjectByName('mount-sabre-arm')
    return sword.localToWorld(new Vector3(.1865,.638,.338)).sub(new Vector3(0,height(0,0),0))
  }
  const ready=tip(0), raised=tip(meleeDelay({})), contact=tip(meleeDelay(enemy))
  assert.ok(raised.y>ready.y+.23 && raised.z<0)
  assert.ok(Math.abs(contact.x)<.12 && contact.z>1 && contact.y>.65 && contact.y<1.1)
  assert.deepEqual(tip(.22),contact)
  assert.ok(tip(.3).y<contact.y-.25 && tip(.56).x>.7)
})

test('Бойцы закрывают грудь щитом, отшатываются и держат рукоять при падении на любой бок',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  battle.guards=battle.guards.slice(0,2).map((g,i)=>({...g,x:i*2,z:0,yaw:0}))
  battle.enemies=battle.guards.map(g=>({...g,x:g.x+4,heavy:true}))
  const fighters=[...battle.guards,...battle.enemies]
  const positions=time=>{
    battle.time=time
    pose(battle)
    return scene.getObjectsByProperty('name','buckler').map(shield=>{
      const arm=shield.parent.getObjectByName('guard-arm')
      const hand=arm.localToWorld(new Vector3(-.048,-.079,.163))
      const grip=shield.localToWorld(new Vector3(0,0,-.068))
      assert.ok(hand.distanceTo(grip)<1e-6)
      return shield.getWorldPosition(new Vector3())
    })
  }
  const ready=positions(0)
  assert.equal(ready.length,4)
  for(const fighter of fighters)pose.hit(fighter,.22)
  const block=positions(.22), recoil=positions(.28)
  for(const [i,p] of block.entries()) {
    assert.ok(p.x>ready[i].x+.1 && p.y>ready[i].y+.12 && recoil[i].z<p.z-.03)
  }
  for(const fighter of fighters) {
    pose.hit(fighter,.55)
    fighter.hp=0
  }
  battle.enemies=battle.guards=[]
  positions(.33)
  assert.ok(scene.getObjectsByProperty('name','guard').every(body=>body.parent.parent.visible))
  const down=positions(1.17)
  assert.deepEqual(positions(1.17),down)
  for(const point of down)assert.ok(point.y>=height(point.x,point.z))
})

test('При таране нет упреждающего блока, боец теряет равновесие и выпрямляется',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const enemy={...battle.guards[0],x:0,z:0,yaw:0,heavy:true}
  battle.guards=[]
  battle.enemies=[enemy]
  pose(battle)
  const shield=scene.getObjectByName('buckler'), ready=shield.getWorldPosition(new Vector3())
  pose.hit(enemy,.1,false)
  enemy.staggerUntil=.38
  pose(battle)
  assert.deepEqual(shield.getWorldPosition(new Vector3()),ready)
  battle.time=.22
  pose(battle)
  assert.ok(shield.parent.rotation.x<-.2 && shield.parent.rotation.z>.12)
  battle.time=.4
  pose(battle)
  assert.ok(Math.abs(shield.parent.rotation.x)<.03 && Math.abs(shield.parent.rotation.z)<.03)
})

test('Сапоги стоят на склоне, выбывший сосед не сбивает шаг уцелевшего бойца',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  battle.enemies=battle.guards.map(g=>({...g,yaw:Math.PI/2}))
  pose(battle)
  for (const foot of scene.getObjectsByProperty('name','infantry-foot')) {
    foot.geometry.computeBoundingBox()
    const sole=foot.localToWorld(new Vector3(0,foot.geometry.boundingBox.min.y,0))
    assert.ok(Math.abs(sole.y-height(sole.x,sole.z))<.001)
  }
  const survivor=scene.getObjectsByProperty('name','infantry')[1]
  battle.enemies[1].speed=1.25
  battle.time=.15
  pose(battle)
  const leg=survivor.parent.getObjectByName('infantry-foot')
  const step=leg.getWorldPosition(new Vector3())
  battle.enemies.shift()
  pose(battle)
  assert.ok(survivor.parent.parent.visible)
  assert.deepEqual(leg.getWorldPosition(new Vector3()),step)
})

test('После смертельного удара боец остаётся до касания клинка и падает на плечо',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const enemy={...battle.guards[0]}
  battle.enemies=[enemy]
  pose(battle)
  const model=scene.getObjectByName('infantry').parent.parent
  const head=()=>model.getObjectByName('infantry-head').getWorldPosition(new Vector3())
  const standing=head()
  pose.hit(enemy,.1)
  enemy.hp=0
  battle.enemies=[]
  pose(battle)
  assert.ok(model.visible)
  assert.deepEqual(head(),standing)
  battle.time=.67
  pose(battle)
  assert.ok(model.visible && head().y<standing.y-.3)
  const down=head()
  pose(battle)
  assert.deepEqual(head(),down)
  battle.time=.8
  pose(battle)
  assert.equal(model.visible,false)
})

test('После выстрела с коня ствол поднимается, затем плавно переходит на вторую цель',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const start=pose(battle).clone()
  battle.phase='night'
  Object.assign(battle.hero,{x:0,z:0,yaw:0})
  battle.enemies=[3,-4].map(x=>({...battle.guards[0],x,z:0,hp:32}))
  function aim(age) {
    battle.time=1+age
    battle.hero.cooldown=10-age
    return pose(battle).clone()
  }
  battle.time=1
  const ready=pose(battle).clone()
  assert.ok(battle.shoot())
  const flash=aim(0)
  assert.ok(flash.distanceTo(ready)<1e-5 && flash.x>.8)
  const barrel=scene.getObjectByName('weapon_rifle')
  assert.deepEqual(flash,barrel.localToWorld(new Vector3(0,.803,.057)))
  const kick=aim(.05)
  assert.ok(kick.y>flash.y+.14 && kick.x<flash.x)
  assert.deepEqual(aim(.05),kick)
  assert.ok(aim(.16).y<kick.y)
  const held=aim(.2)
  assert.ok(held.x>.8 && held.distanceTo(aim(.22))<.15)
  assert.ok(aim(.75).x<-.8)
  assert.deepEqual(pose(new AulBattle()),start)
})

test('На склоне копыта опираются на землю при любом курсе, крен не сдвигает опору',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const feet=scene.getObjectsByProperty('name','hoof')
  const soles=()=>feet.map(foot=>foot.localToWorld(new Vector3(0,-.0335,0)))
  assert.equal(feet.length,4)
  for(const yaw of [0,.83,Math.PI/2,Math.PI,-2]) {
    Object.assign(battle.hero,{x:8.8,z:2.7,yaw,lean:0})
    pose(battle)
    const rest=soles()
    for(const foot of rest)assert.ok(Math.abs(foot.y-height(foot.x,foot.z))<.0001)
    battle.hero.lean=.16
    pose(battle)
    assert.deepEqual(soles(),rest)
  }
  const marks=[]
  for(let i=1;i<=60;i++) {
    battle.time=i/60
    Object.assign(battle.hero,{x:8.8,z:4.7-battle.time*5,yaw:Math.PI,speed:5})
    pose(battle,(x,z,age)=>marks.push({x,z,age}))
    for(const foot of soles())assert.ok(foot.y>=height(foot.x,foot.z)-.001)
  }
  assert.ok(marks.length>=8 && marks.every(m=>Math.abs(m.x-8.8)<.2 && m.age>=0 && m.age<.017))
  pose(battle,()=>assert.fail('На паузе новых следов нет'))
})

test('На разгоне всадник подаётся вперёд, на повороте внутрь, после тарана откидывается',()=>{
  const scene=new Group(), pose=createPeople(scene,...assets), battle=new AulBattle()
  const horse=scene.getObjectByName('officer-horse'), head=horse.getObjectByName('head')
  const at=(time,changes)=>{
    Object.assign(battle.hero,changes)
    battle.time=time
    pose(battle)
    return head.getWorldPosition(new Vector3())
  }
  const rest=horse.worldToLocal(at(0,{yaw:0}))
  const run=horse.worldToLocal(at(.18,{speed:5}))
  assert.ok(run.z>rest.z+.09)
  const left=at(.29,{lean:.16}), right=at(.29,{lean:-.16})
  assert.ok(right.x-left.x>.3)
  const forward=horse.worldToLocal(at(.47,{lean:0,run:1.6}))
  const back=horse.worldToLocal(at(.56,{run:0,lastCharge:.49}))
  assert.ok(back.z<forward.z-.04)
})
