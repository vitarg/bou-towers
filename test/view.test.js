import assert from 'node:assert/strict'
import test from 'node:test'
import { DirectionalLight, Group, PerspectiveCamera, Texture, Vector3, WebGLRenderTarget } from 'three'
import { Battle, dist, step } from '../src/battle.js'
import { units } from '../src/campaign.js'
import { Instances } from '../src/instances.js'
import { createHero } from '../src/units.js'
import { View } from '../src/view.js'

// Use the real animations and instance buffers without creating a WebGL context.
function scene() {
  const view=Object.assign(Object.create(View.prototype),{
    renderer:{shadowMap:{},render(){}}, ctx:{clearRect(){}}, area:{}, scale:32,
    land:{stream(){},groundY:()=>0,heroY:()=>0,markerY:()=>0},
    actors:new Group(), instances:new Instances(), models:new Map(),
    allies:[], heroes:{leyla:createHero('leyla')}, fx:[], buildings:[],
  })
  const b=view.b=new Battle(0,(type,data)=>view.event(type,data))
  b.selectHero('leyla',1)
  b.moveHero({x:10,z:b.hero.z})
  b.start()
  return view
}

test('Лёгкая графика уменьшает только карту и тени, а авто возвращает исходное разрешение',()=>{
  for(const [w,h,dpr,shadowSize,low] of [[1440,900,1,2048,.75],[390,844,1.5,1024,1],[3840,2160,.63,2048,.4725]]){
    const view=scene(), {renderer}=view
    const sun=new DirectionalLight()
    Object.assign(view,{w,h,dpr,sun,shadowSize,hud:{classList:{toggle(){}}}})
    let buffer
    renderer.setDrawingBufferSize=(...args)=>{buffer=args}
    view.setGraphics(false)
    assert.deepEqual(buffer,[w,h,dpr])
    assert.equal(sun.shadow.mapSize.x,shadowSize)
    sun.shadow.map=new WebGLRenderTarget(shadowSize,shadowSize)
    for(const light of [true,false,true,false]){
      renderer.shadowMap.needsUpdate=false
      view.setGraphics(light)
      const size=light?shadowSize/2:shadowSize
      assert.deepEqual(buffer.slice(0,2),[w,h])
      assert.ok(Math.abs(buffer[2]-(light?low:dpr))<1e-10)
      assert.deepEqual(sun.shadow.mapSize.toArray(),[size,size])
      assert.equal(sun.shadow.map.width,size)
      assert.equal(sun.shadow.map.height,size)
      assert.ok(renderer.shadowMap.needsUpdate)
    }
    sun.dispose()
  }
})

test('При потере WebGL общие ресурсы освобождаются один раз, герой и отряд остаются на месте',()=>{
  const view=scene(),{b,actors,instances}=view
  const sun=new DirectionalLight()
  sun.shadow.map=new WebGLRenderTarget(128,128)
  view.scene=new Group().add(actors,instances,sun)
  b.tick()
  view.render(null)
  const {heroRing}=view, batch=instances.children.find(m=>m.visible)
  const tex=new Texture()
  for(const mat of heroRing.material) mat.map=tex
  const targets=[batch,batch.geometry,heroRing.geometry,...heroRing.material,tex,sun.shadow.map]
  const released=[]
  const track=e=>released.push(e.target)
  for(const target of targets)target.addEventListener('dispose',track)
  const time=b.time,enemy=b.enemies[0],model=view.models.get(enemy)
  assert.ok(model)
  view.releaseContext()
  for(const target of targets)target.removeEventListener('dispose',track)
  assert.equal(released.length,targets.length)
  for(const target of targets)assert.ok(released.includes(target))
  assert.equal(b.time,time)
  assert.equal(heroRing.parent,actors)
  assert.equal(batch.parent,instances)
  b.tick()
  view.render(null)
  assert.equal(view.models.get(enemy),model)
  assert.equal(view.heroRing,heroRing)
  assert.equal(view.heroRing.material[0].map,tex)
})

test('Круг остаётся в плоскости земли под ногами героя между шагами и при смене масштаба',()=>{
  const view=scene(), {b}=view
  view.land.heroY=x=>.2+x*.05
  b.tick()
  for(const scale of [18,100]) {
    view.scale=scale
    view.render(null,step/2)
    const ring=view.heroRing
    assert.ok(ring?.parent)
    assert.deepEqual(ring.position,view.position(b.hero))
    assert.ok(ring.position.x>b.hero.x)
    assert.ok(ring.renderOrder<view.allies[0].root.renderOrder)
    ring.updateMatrixWorld()
    const edge=new Vector3()
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      edge.set(Math.cos(a),Math.sin(a),0).applyMatrix4(ring.matrixWorld)
      assert.ok(Math.abs(edge.y-ring.position.y)<1e-8)
      assert.ok(Math.abs(dist(edge,ring.position)-ring.scale.x)<1e-8)
    }
    assert.ok(ring.scale.x*scale>=12)
  }
})

test('Метка движения повторяет склон, скрывается в фоторежиме и исчезает у цели',()=>{
  const view=scene(), {b}=view
  view.land.markerY=(x,z)=>.16*x-.24*z
  view.render(null)
  const ring=view.destination, {goal}=b.hero
  assert.equal(ring.parent,view.actors)
  assert.ok(ring.visible && ring.material.depthTest && !ring.material.depthWrite)
  assert.equal(dist(goal,ring.position),0)
  const initial=ring.scale.x
  for(let i=0;i<20;i++)b.tick()
  view.render(null)
  assert.ok(ring.scale.x<initial)
  ring.updateMatrixWorld()
  const points=ring.geometry.attributes.position
  for(let i=0;i<points.count;i++){
    const p=new Vector3().fromBufferAttribute(points,i).applyMatrix4(ring.matrixWorld)
    const gap=p.y-view.land.markerY(p.x,p.z)
    assert.ok(gap>0 && gap<.05)
  }
  view.director={active:true,light(){}}
  view.render(null)
  assert.ok(!ring.visible)
  view.director.active=false
  b.moveHero({x:b.hero.x+.2,z:b.hero.z})
  view.render(null)
  assert.ok(ring.visible && dist(b.hero.goal,ring.position)===0)
  for(let i=0;i<3;i++)b.tick()
  view.render(null)
  assert.ok(!ring.visible && view.heroRing.visible)
})

test('На краю моста кольцо не вытягивается от настила до воды',()=>{
  const view=scene()
  view.land.markerY=x=>x<0 ? -.69 : .15
  for(const x of [-.1,.1,2]){
    view.b.moveHero({x,z:0})
    view.render(null)
    const {index,drawRange,attributes}=view.destination.geometry
    assert.ok(drawRange.count>0)
    assert.equal(drawRange.count===index.count,x===2)
    for(let i=0;i<drawRange.count;i++){
      const y=attributes.position.getY(index.getX(i))
      assert.ok(Math.abs(y-view.land.markerY(x))<.05)
    }
  }
})

test('Поиск героя сохраняет масштаб, движение и время умений при обеих ориентациях камеры',()=>{
  const view=scene(), {b}=view
  b.useSkill(0)
  b.tick()
  const {x,z,goal,cooldowns}=b.hero
  const before={...b.hero,goal:{...goal},cooldowns:[...cooldowns]}
  for(const [w,h] of [[1440,900],[390,844],[844,390]]) {
    Object.assign(view,{
      w,h,vertical:h>w,zoom:3.6,distance:40,center:new Vector3(-8,0,6),
      scene:{fog:{}},hud:{classList:{toggle(){}}},camera:new PerspectiveCamera(34,w/h,.2,160),
    })
    view.move()
    view.findHero()
    const [u,v]=view.screen(x,1,z)
    assert.ok(Math.abs(u-w/2)<.01 && Math.abs(v-h/2)<.01)
    assert.equal(view.zoom,3.6)
    assert.deepEqual(b.hero,before)
  }
  b.tick()
  assert.ok(b.hero.x>x && b.hero.cooldowns[0]<before.cooldowns[0])
})

test('Быстрая продажа и повторная постройка убирают старую башню и её пыль',()=>{
  const view=scene(), {b}=view
  b.build(0,'archer')
  const first=view.buildings[0]
  view.render(null)
  b.upgrade(0)
  const upgraded=view.buildings[0]
  assert.equal(first.root.parent,null)
  assert.equal(view.fx.length,1)
  assert.ok(view.fx[0].y>2)
  b.sell(0)
  assert.equal(upgraded.root.parent,null)
  assert.equal(view.buildings[0],null)
  assert.equal(view.fx.length,1)
  assert.equal(view.fx[0].action,'sell')
  assert.ok(view.fx[0].y<1)
  b.build(0,'archer')
  assert.equal(view.fx.length,1)
  assert.equal(view.fx[0].action,'build')
  assert.equal(view.buildings[0].crew.length,1)
  assert.equal(b.gold,185)
})

test('Стрелки и пушка попадают в общую отрисовку только после стройки и исчезают при продаже',()=>{
  for(const kind of ['rifle','cannon']){
    const view=scene(), {b}=view
    b.build(0,kind)
    view.render(null)
    const first=view.buildings[0]
    assert.ok(first.root.parent && !first.crew[0].root.visible)
    assert.equal(view.instances.children.length,0)
    b.time=1
    view.render(null)
    view.render(null,step/2)
    assert.equal(first.root.parent,null)
    assert.ok(view.instances.children.some(m=>m.visible))
    b.upgrade(0)
    view.render(null)
    assert.ok(view.instances.children.every(m=>!m.visible))
    assert.equal(view.fx.length,1)
    assert.equal(view.fx[0].action,'upgrade')
    assert.ok(view.fx[0].y>1.8)
    const upgraded=view.buildings[0]
    b.sell(0)
    b.build(0,kind)
    view.render(null)
    assert.equal(view.fx.length,1)
    assert.equal(view.fx[0].action,'build')
    assert.equal(upgraded.root.parent,null)
    assert.equal(view.buildings[0].root.parent,view.actors)
  }
})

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
