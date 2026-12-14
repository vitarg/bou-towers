import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { Battle, dist, step } from '../src/battle.js'
import { units } from '../src/campaign.js'
import { Instances } from '../src/instances.js'
import { createHero } from '../src/units.js'
import { View } from '../src/view.js'

// Use the real animations and instance buffers without creating a WebGL context.
function scene() {
  const view=Object.assign(Object.create(View.prototype),{
    renderer:{shadowMap:{},render(){}}, ctx:{clearRect(){}}, area:{},
    land:{stream(){},groundY:()=>0,heroY:()=>0},
    actors:new Group(), instances:new Instances(), models:new Map(),
    allies:[], heroes:{leyla:createHero('leyla')}, fx:[],
  })
  const b=view.b=new Battle(0,(type,data)=>view.event(type,data))
  b.selectHero('leyla',1)
  b.moveHero({x:10,z:b.hero.z})
  b.start()
  return view
}

test('За 60 шагов боя на 120 Гц герой и отряд проходят 120 разных положений',()=>{
  const view=scene(), {b}=view
  const hero=new Set(), enemy=new Set()
  for(let i=0;i<60;i++) {
    b.tick()
    const e=b.enemies[0], before={...e}, x=b.hero.x
    for(const dt of [0,step/2]) {
      view.render(null,dt)
      const expected=b.roads[e.path].at(e.progress+units[e.kind].speed*dt,e.offset)
      assert.ok(dist(view.position(e),expected)<1e-8)
      assert.ok(Math.abs(view.position(b.hero).x-x-b.hero.speed*dt)<1e-8)
      hero.add(view.position(b.hero).x)
      enemy.add(view.position(e).x)
    }
    assert.deepEqual(e,before)
    assert.equal(b.hero.x,x)
  }
  assert.equal(hero.size,120)
  assert.equal(enemy.size,120)
  assert.ok(Math.abs(b.time-1)<1e-8)
})

test('Между шагами боя герой останавливается у цели, а павший противник не движется дальше',()=>{
  const view=scene(), {b}=view
  b.tick()
  const e=b.enemies[0]
  b.moveHero({x:b.hero.x+.01,z:b.hero.z})
  b.damage(e,e.hp)
  view.render(null,step/2)
  assert.ok(dist(view.position(b.hero),b.hero.goal)<1e-8)
  assert.equal(dist(view.position(e),e),0)
})
