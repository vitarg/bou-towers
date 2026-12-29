import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createHero, unitMaterials } from '../src/units.js'
import { Battle, step } from '../src/battle.js'
import { Instances } from '../src/instances.js'
import { View } from '../src/view.js'
import { bulletTrail } from '../src/argun/ballistics.js'

async function loadAsset(name) {
  const file = await readFile(new URL(`../art/zelimkhan/${name}.glb`,import.meta.url))
  return new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
}

async function loadHero() {
  return createHero('zelimkhan',await loadAsset('animated'),await loadAsset('shalta'))
}

test('После экспорта из Blender у Зелимхана остаются все движения и цвета экипировки', async () => {
  const {scene,animations}=await loadAsset('animated')
  const dagger=await loadAsset('shalta')
  for (const name of ['Idle','Run','Sprint','ShootRifle','ShootPistol','RunShootPistol','Boat','Victory']) {
    const clip=animations.find(action=>action.name===name)
    assert.ok(clip?.duration>0 && clip.validate(),name)
  }
  for (const root of [scene,dagger.scene]) root.traverse(part=>{
    if (!part.isMesh) return
    const {position,color}=part.geometry.attributes
    assert.equal(color?.count,position.count,part.name)
    assert.ok(part.material.vertexColors,part.name)
  })
})

test('На поясе Зелимхана пистолет и кинжал висят по разные стороны пряжки', async () => {
  const hero=await loadHero()
  const belt=hero.root.getObjectByName('pelvis')
  const dagger=hero.root.getObjectByName('Shalta')
  const pistol=hero.root.getObjectByName('weapon_pistol')
  const onBelt=(part,point)=>belt.worldToLocal(part.localToWorld(point))
  for (const [time,speed] of [[0,0],[.2,5.2],[.5,5.2],[.8,8.4]]) {
    hero.animate(time,speed)
    const hilt=onBelt(dagger,new Vector3(0,.14,0))
    const tip=onBelt(dagger,new Vector3(0,-.36,0))
    assert.ok(hilt.z>.10 && hilt.y>dagger.position.y)
    assert.ok(tip.x>dagger.position.x && tip.y<0)
    assert.ok(onBelt(pistol,new Vector3()).x<0)
    assert.ok(onBelt(pistol,new Vector3(0,.32,.071)).x<0)
  }
})

test('Зелимхан дышит, бежит в темпе игры и замирает на паузе', async () => {
  const hero = await loadHero()
  const position = name=>hero.root.getObjectByName(name).getWorldPosition(new Vector3())
  const head = position('head'), foot = position('footL')
  hero.animate(.5,0)
  assert.ok(head.distanceTo(position('head'))>.001)
  hero.animate(3,0)
  assert.ok(head.distanceTo(position('head'))<1e-5)
  hero.animate(3.14,5.2)
  const run = position('footL')
  assert.ok(foot.distanceTo(run)>.1)
  hero.animate(3.14,5.2)
  assert.deepEqual(position('footL'),run)
  hero.animate(3.74,5.2)
  assert.ok(run.distanceTo(position('footL'))<1e-5)
  hero.animate(3.85,10.4)
  assert.ok(run.distanceTo(position('footL'))>.1)
  hero.animate(4.1,0)
  assert.ok(foot.distanceTo(position('footL'))<1e-5)
})

test('Боевые анимации сменяются при движении, завершении действия и перезапуске', async () => {
  const hero = await loadHero()
  const visible = ()=>['Pistol','Rifle'].filter(name=>hero.root.getObjectByName(name).visible)
  assert.deepEqual(visible(),[])
  hero.attack(1,3.5,false)
  hero.animate(1.3,0)
  assert.deepEqual(visible(),['Rifle'])
  hero.animate(2,0)
  assert.deepEqual(visible(),[])
  hero.attack(2,1.5,false)
  hero.animate(2.1,0)
  assert.deepEqual(visible(),['Pistol'])
  hero.animate(2.2,15.6)
  assert.deepEqual(visible(),[])
  hero.attack(3,3.5,true)
  hero.animate(3.1,0)
  assert.deepEqual(visible(),['Pistol'])
  hero.reset()
  assert.deepEqual(visible(),[])
})

test('При повороте вспышка остаётся на срезе выбранного ствола, попадание — у цели', async () => {
  const model = await loadHero()
  const origin = {kind:'zelimkhan',x:3,z:-4,speed:0}
  const view = Object.assign(Object.create(View.prototype),{
    b:{hero:origin,time:0}, heroes:{zelimkhan:model}, fx:[],
    actors:new Group(), allies:[], models:new Map(), renderer:{shadowMap:{}},
    land:{heroY:()=>.42,groundY:()=>.15},
  })
  for (const [weapon,distance,support,yaw,speed=0] of [
    ['Rifle',3,0,1],['Pistol',2,0,-2],['Pistol',3,1,.3],['Pistol',3,0,-1.2,5.2],
  ]) {
    Object.assign(origin,{yaw:speed?0:yaw,support,speed})
    const target = {kind:'infantry',x:origin.x+distance*Math.sin(yaw),z:origin.z+distance*Math.cos(yaw)}
    view.models.set(target,{})
    view.b.time++
    const hitEvent = {origin,target}
    view.event('assist',hitEvent)
    assert.equal(hitEvent.weapon,weapon.toLowerCase())
    const [flash,hit] = view.fx.splice(0)
    assert.equal(flash.type,'fire')
    assert.equal(hit.type,'impact')
    assert.deepEqual([hit.x,hit.y,hit.z],[target.x,view.targetY(target),target.z])
    assert.equal(hit.launch,flash.t)
    const flight=hit.t-flash.t
    assert.ok(flight>0 && flight<.1)
    const start=bulletTrail(view,flash,flight*.2)
    const middle=bulletTrail(view,flash,flight*.65)
    assert.ok(start.tail.distanceTo(flash)<1e-6)
    assert.ok(middle.tail.distanceTo(flash)>0 && middle.tip.distanceTo(hit)<start.tip.distanceTo(hit))
    const fade=bulletTrail(view,flash,flight*1.1)
    assert.ok(fade.tip.distanceTo(hit)<1e-6 && fade.opacity<middle.opacity)
    assert.equal(bulletTrail(view,flash,flight*1.5),undefined)
    model.root.updateMatrixWorld(true)
    const barrel = model.root.getObjectByName(weapon+'_2')
    const positions = barrel.geometry.attributes.position
    barrel.geometry.computeBoundingBox()
    const tip = new Vector3()
    let count = 0
    for (let i=0;i<positions.count;i++) {
      if (positions.getZ(i)<barrel.geometry.boundingBox.max.z-.001) continue
      tip.add(barrel.getVertexPosition(i,new Vector3()))
      count++
    }
    barrel.localToWorld(tip.divideScalar(count))
    assert.ok(tip.distanceTo(flash)<.005)
    if(speed){
      assert.equal(origin.yaw,0)
      assert.ok(Math.abs(flash.yaw-yaw)<.1)
      model.animate(view.b.time+.04,speed)
      const pistol=model.root.getObjectByName('Pistol')
      assert.ok(pistol.visible)
      const foot=model.root.getObjectByName('footL')
      const position=foot.getWorldPosition(new Vector3())
      model.animate(view.b.time+.04,speed)
      assert.deepEqual(foot.getWorldPosition(new Vector3()),position)
      model.animate(view.b.time+.16,speed)
      assert.ok(foot.getWorldPosition(new Vector3()).distanceTo(position)>.1)
      model.animate(view.b.time+.7,speed)
      assert.ok(!pistol.visible)
      assert.equal(model.root.children[0].rotation.y,0)
    }
  }
})

test('Урон Зелимхана учитывается сразу, подсветка и падение начинаются при подлёте пули',async()=>{
  const view=Object.assign(Object.create(View.prototype),{
    heroes:{zelimkhan:await loadHero()},actors:new Group(),instances:new Instances(),
    allies:[],models:new Map(),fx:[],buildings:[],renderer:{shadowMap:{}},
    land:{stream(){},heroY:()=>.04,groundY:()=>.04},
  })
  const b=view.b=new Battle(1,(type,data)=>view.event(type,data))
  b.start()
  b.spawn({kind:'infantry',path:0})
  const [enemy]=b.enemies, model=view.models.get(enemy)
  Object.assign(enemy,{x:b.hero.x-3,z:b.hero.z,hp:18})
  b.heroActions(step)
  const hit=view.fx.find(f=>f.type==='impact')
  assert.equal(enemy.hp,0)
  assert.equal(b.kills,1)
  assert.equal(model.fell,hit.t)
  assert.equal(view.fx.find(f=>f.type==='text').t,hit.t)
  view.animate((hit.launch+hit.t)/2)
  assert.equal(model.meshes[0].material,unitMaterials[0])
  view.animate(hit.t)
  assert.equal(model.meshes[0].material,unitMaterials[6])
})

test('На крупном плане снаряжение остаётся в руках и на поясе при смене поз', async () => {
  const hero=await loadHero()
  const kit=()=>['Rifle','Pistol'].map(name=>hero.root.getObjectByName(name).visible)
  assert.ok(hero.equipment(true))
  assert.deepEqual(kit(),[true,true])
  hero.animate(.3,5.2)
  assert.deepEqual(kit(),[true,true])
  hero.attack(1,1.3,false)
  hero.animate(1.2)
  assert.deepEqual(kit(),[true,true])
  assert.equal(hero.equipment(true),false)
  assert.ok(hero.equipment(false))
  assert.deepEqual(kit(),[false,true])
  hero.animate(2)
  assert.deepEqual(kit(),[false,false])
})
