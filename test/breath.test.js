import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Group,PerspectiveCamera,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import './load-towers.js'
import {Battle} from '../src/battle.js'
import {createHero,createUnit} from '../src/units.js'
import {createTower} from '../src/towers.js'
import {createSentries} from '../src/stand/sentries.js'
import {Reel,Replay} from '../src/argun/replay.js'
import {breath} from '../src/stand/breath.js'

function setup(){
  const scene=new Scene(),camera=new PerspectiveCamera(),b=new Battle(2)
  camera.position.set(6,1,4)
  const view={b,scene,camera,options:{},allies:[],buildings:[],models:new Map(),fx:[],
    actors:new Group(),instances:new Group(),renderer:{shadowMap:{}},land:{stream(){}}}
  const draw=breath(scene),cloud=scene.getObjectByName('winter-breath')
  const g=cloud.geometry,{origin}=g.attributes
  function at(time,stage=view,cold=true){
    draw(stage,time,camera,cold)
    assert.equal(cloud.visible,g.instanceCount>0)
    return Array.from({length:g.instanceCount},(_,i)=>new Vector3().fromBufferAttribute(origin,i))
  }
  return {view,at}
}

test('Оба героя дышат до первой волны, на бегу чаще и со следом позади',async()=>{
  const file=await readFile(new URL('../art/zelimkhan/animated.glb',import.meta.url))
  const asset=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
  for(const kind of ['zelimkhan','idris']){
    const {view,at}=setup()
    const hero=view.allies[0]=createHero(kind,asset)
    const head=hero.root.getObjectByName(kind==='idris'?'idris-head':'head')
    hero.root.scale.setScalar(1.34)
    hero.animate(.1)
    const idle=at(.1)
    assert.ok(idle.length>0&&idle.every(p=>head.worldToLocal(p.clone()).z>.17))
    assert.deepEqual(at(.1),idle)
    assert.deepEqual(at(.1,view,false),[])
    assert.deepEqual(at(1.2),[])
    view.b.hero.speed=5.2
    hero.animate(1.2,5.2)
    assert.deepEqual(at(1.2),[]) // No instant burst when the speed changes.
    hero.animate(1.84,5.2)
    at(1.84)
    hero.root.position.z=.36*5.2
    hero.animate(2.2,5.2)
    const moving=at(2.2)
    assert.ok(moving.some(p=>head.worldToLocal(p.clone()).z<0))
    view.b.hero.speed=0
    assert.deepEqual(at(2.2),moving)
    assert.deepEqual(at(2.8),[])
    view.b=new Battle(2)
    assert.deepEqual(at(2.2),[])
  }
})

test('Обратная перемотка через остановку героя сохраняет выдох и не меняет живой кадр',()=>{
  const {view,at}=setup(),reel=new Reel()
  view.b.start()
  const hero=view.allies[0]=createHero('idris')
  const frames=[]
  for(const time of [1.84,1.98,2.1,2.25,2.45]){
    const speed=view.b.hero.speed=time<2.2?5.2:0
    hero.root.position.z=(Math.min(time,2.2)-1.84)*5.2
    hero.animate(time,speed)
    reel.record(view,time)
    frames.push({time,cloud:at(time)})
  }
  const replay=new Replay(view,{start:1.84,end:2.45,frames:reel.frames,effects:[],subject:{}})
  assert.ok(frames[2].cloud.length)
  for(const {time,cloud} of frames.reverse()){
    replay.time=time-replay.scene.start
    replay.sample()
    const shown=at(replay.clock,replay)
    assert.equal(shown.length,cloud.length)
    assert.ok(shown.every((p,i)=>p.distanceTo(cloud[i])<1e-5))
  }
  replay.dispose()
  assert.deepEqual(at(2.45),frames[0].cloud)
})

test('На мосту конь и всадник выдыхают по отдельности, перемотка возвращает те же облака',()=>{
  const {view,at}=setup(),{b,camera}=view
  camera.position.set(11.02,1.34,11.94)
  b.start()
  const reel=new Reel()
  while(b.time<3.7)b.tick()
  const person=b.enemies.find(p=>p.kind==='cavalry'),model=createUnit(person.kind,person.id)
  model.root.scale.setScalar(1.09)
  view.models.set(person,model)
  view.allies.push(createHero('idris'))
  let live
  for(const t of [3.8,4.25,4.6]){
    while(b.time<t-1e-6)b.tick()
    model.root.position.set(person.x,0,person.z)
    model.root.rotation.y=person.yaw
    model.animate(t,2.18)
    if(t===4.25)live=at(t)
    reel.record(view,t)
  }
  const replay=new Replay(view,reel.scene(person))
  const seek=t=>{
    replay.time=t-replay.scene.start
    replay.sample()
    return at(replay.clock,replay)
  }
  const both=seek(4.25)
  assert.ok(both.some(p=>p.y<1.17)&&both.some(p=>p.y>1.3))
  assert.equal(both.length,live.length)
  assert.ok(both.every((point,i)=>point.distanceTo(live[i])<1e-5))
  model.fell=4.5
  assert.deepEqual(seek(4.6),[])
  assert.deepEqual(seek(4.25),both)
  view.lowDetail=true
  const few=seek(4.25)
  assert.ok(few.length<both.length&&few.some(p=>p.y<1.17)&&few.some(p=>p.y>1.3))
  replay.dispose()
})

test('Пар виден у пехоты, дозорных и открытого гарнизона, но не из закрытого люка',()=>{
  const {at,view}=setup()
  const guard=createUnit('guard')
  view.models.set({id:0,kind:'guard'},guard)
  assert.ok(at(.2).length)
  guard.fell=.3
  assert.deepEqual(at(.31),[])
  const tower=createTower('rifle')
  view.buildings.push(tower)
  tower.startConstruction(1.7)
  assert.deepEqual(at(1.7),[])
  tower.animate(2.7,0,0)
  assert.ok(at(4.4).length)
  view.buildings.length=0
  view.sentries=createSentries({signals:{}})
  assert.ok(at(1.7).length)
})
