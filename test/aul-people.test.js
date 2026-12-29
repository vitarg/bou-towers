import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AulBattle } from '../src/aul/battle.js'
import { height } from '../src/aul/map.js'
import { createPeople } from '../src/aul/people.js'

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
