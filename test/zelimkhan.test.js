import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createHero } from '../src/units.js'
import { View } from '../src/view.js'

async function loadHero() {
  const file = await readFile(new URL('../art/zelimkhan/animated.glb',import.meta.url))
  const model = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
  return createHero('zelimkhan',model)
}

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
    actors:new Group(), allies:[], renderer:{shadowMap:{}},
    land:{heroY:()=>.42,groundY:()=>.15},
  })
  for (const [weapon,distance,support,yaw] of [['Rifle',3,0,1],['Pistol',2,0,-2],['Pistol',3,1,.3]]) {
    Object.assign(origin,{yaw,support})
    const target = {kind:'infantry',x:origin.x+distance*Math.sin(yaw),z:origin.z+distance*Math.cos(yaw)}
    view.b.time++
    const hitEvent = {origin,target}
    view.event('assist',hitEvent)
    assert.equal(hitEvent.weapon,weapon.toLowerCase())
    const [flash,hit] = view.fx.splice(0)
    assert.equal(flash.type,'fire')
    assert.equal(flash.to,undefined)
    assert.equal(hit.type,'impact')
    assert.deepEqual([hit.x,hit.y,hit.z],[target.x,view.targetY(target),target.z])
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
  }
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
