import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {Battle} from '../src/battle.js'
import {towers} from '../src/campaign.js'
import {View} from '../src/view.js'
import {createVillage} from '../src/village.js'
import {arrowLength} from '../src/arrow.js'
import {Instances} from '../src/instances.js'
import {createHero} from '../src/units.js'
import {Reel,Replay} from '../src/argun/replay.js'
import {Panorama} from '../src/argun/panorama.js'
import {ActionLens} from '../src/argun/portrait.js'
import {Volley} from '../src/argun/volley.js'
import {streak} from '../src/argun/powder.js'

// Exercise the real map, targeting and joint animation without a GPU.
function sceneOn(index=0){
  const forest=new Group()
  forest.name='forest'
  const view=Object.assign(Object.create(View.prototype),{
    reel:new Reel(),volley:new Volley(),painted:true,director:{active:false},
    w:1280,h:800,camera:new PerspectiveCamera(),renderer:{shadowMap:{}},options:{},
    scene:Object.assign(new Group(),{fog:{}}),actors:new Group(),instances:new Instances(),
    land:{scene:new Group().add(forest),stream(t){this.time=t},groundY:()=>.14,heroY:()=>.14},
    models:new Map(),allies:[],heroes:{idris:createHero('idris')},fx:[],buildings:[],
  })
  const b=view.b=new Battle(index,(k,d)=>view.event(k,d))
  if(b.hero)assert.ok(b.selectHero('idris'))
  view.scene.add(view.actors,view.instances)
  return view
}

function run(v,ticks){
  for(let i=0;i<ticks;i++){
    v.b.tick()
    v.animate(v.b.time)
    v.volley.update(v,v.time)
  }
}

function battle(){
  const v=sceneOn()
  v.b.build(0,'cannon')
  v.b.start()
  run(v,350)
  return v
}

test('В памяти остаются только последние секунды одной волны без перестройки башен',()=>{
  const v=sceneOn(),{reel,b}=v
  assert.equal(reel.scene(),undefined)
  b.start()
  run(v,20)
  assert.equal(reel.scene(),undefined)
  run(v,240)
  const scene=reel.scene()
  assert.ok(scene.frames.length<=96)
  assert.ok(b.time-scene.frames[0].time<=3.21)
  assert.equal(scene.subject.person,b.enemies[0])
  assert.ok(scene.end-scene.start>=2)
  const recent=scene.frames.at(-1)
  v.director.active=true
  reel.record(v,b.time+2)
  assert.equal(recent,reel.frames.at(-1))
  v.director.active=false
  assert.ok(b.build(0,'archer'))
  assert.equal(reel.frames.length,0)
  run(v,10)
  assert.equal(reel.frames.length,0)
  run(v,110)
  assert.ok(reel.scene())
  b.upgrade(0)
  assert.equal(reel.frames.length,0)
})

test('Выбранный всадник остаётся в кадре даже в первые мгновения после выхода на дорогу',()=>{
  const v=sceneOn(),{b,reel}=v
  b.wave=2
  b.build(0,'cannon')
  b.build(1,'archer')
  b.start()
  run(v,547)
  const soldier=b.enemies.find(p=>p.kind==='cavalry')
  assert.ok(soldier)
  const clip=reel.scene()
  assert.ok(clip.subject.target)
  let notice
  const d=Object.assign(Object.create(Panorama.prototype),{
    view:v,clip,soldier,shots:['march','field'],shot:0,
    gallery:{notice:text=>{notice=text},review(){}},
  })
  d.review(true)
  assert.ok(notice)
  assert.equal(d.clip,clip)
  assert.ok(!d.replay&&v.actors.visible)
  run(v,9)
  d.review(true)
  assert.equal(d.clip.subject.person,soldier)
  assert.ok(d.replay.duration>=.2&&d.replay.duration<.38)
  for(const u of [0,.5,1]){
    d.replay.time=d.replay.duration*u
    d.replay.sample()
    assert.ok(d.replay.models.has(soldier))
  }
  d.review(false)
  d.shot=1
  d.review(true)
  assert.ok(d.clip.subject.target)
  d.replay.dispose()
})

test('После последнего попадания дым успевает рассеяться, следующая волна начинает свою запись',()=>{
  const v=sceneOn(),{reel,b}=v
  b.build(0,'cannon')
  b.build(1,'rifle')
  b.start()
  run(v,350)
  const p=b.enemies.at(-2)
  assert.equal(reel.scene(p).subject.person,p)
  while(b.state==='active'&&b.time<120)run(v,4)
  assert.equal(b.state,'ready')
  const end=b.time
  run(v,120)
  const clip=reel.scene()
  assert.ok(clip.subject.t<=end&&clip.end>end+1.05)
  const last=reel.frames.at(-1)
  run(v,45)
  assert.equal(reel.frames.at(-1),last)
  assert.ok(b.start())
  assert.equal(reel.scene(),undefined)
})

test('Если защита пропустила отряд, камера останавливается у ворот и не теряет бойца',()=>{
  const v=sceneOn(),{b}=v
  const {root,yard}=createVillage(2,true,true)
  v.land.yard=yard
  b.start()
  while(b.state==='active'&&b.time<100)run(v,4)
  assert.equal(b.state,'ready')
  const last=b.leaks.at(-1),end=b.time
  run(v,90)
  const clip=v.reel.scene()
  assert.equal(clip.subject.person,last)
  const wall=root.getObjectByName('gate-wall')
  const after=wall.instanceMatrix.array.slice()
  const shutters=root.getObjectByName('shutters')
  const open=shutters.instanceMatrix.array.slice()
  assert.ok(clip.end<=end&&end-clip.end<.15&&clip.end-clip.start>1.5)
  const r=new Replay(v,clip),lens=new ActionLens(v,r,false)
  assert.equal(r.impact,undefined)
  assert.equal(r.muzzle,undefined)
  const cam=new PerspectiveCamera()
  for(const time of [0,r.duration/2,r.duration]){
    r.time=time
    r.sample()
    assert.notDeepEqual(wall.instanceMatrix.array,after)
    assert.notDeepEqual(shutters.instanceMatrix.array,open)
    lens.compose(cam)
    assert.ok(r.models.has(last)&&cam.position.toArray().every(Number.isFinite))
  }
  r.dispose()
  assert.deepEqual(wall.instanceMatrix.array,after)
  assert.deepEqual(shutters.instanceMatrix.array,open)
})

test('Пистолет Идриса в повторе остаётся в руке и даёт одну вспышку',()=>{
  const v=sceneOn(2),{b}=v
  b.start()
  run(v,80)
  b.spawn({kind:'infantry',path:0})
  const e=b.enemies.at(-1)
  Object.assign(e,{x:b.hero.x+2,z:b.hero.z})
  b.heroActions(1/60)
  v.animate(b.time)
  run(v,6)
  const clip=v.reel.scene()
  assert.equal(clip.subject.kind,'hero')
  const r=new Replay(v,clip)
  assert.equal(r.muzzle,undefined)
  assert.ok(r.impact>=clip.subject.t-clip.start&&r.impact<=r.duration)
  r.time=clip.subject.t-clip.start
  r.sample()
  const shots=r.fx.filter(f=>f.type==='fire'&&f.kind==='hero')
  assert.equal(shots.length,1)
  assert.equal(shots[0].weapon,'pistol')
  assert.equal(r.allies.length,1)
  // The hero fires between the two recorded poses. Sample the muzzle again
  // after seeking backwards, before the next pose can pull it into recoil.
  r.time=r.duration
  r.sample()
  r.time=shots[0].t-clip.start
  r.sample()
  const barrel=r.allies[0].root.getObjectByName('idris-gun').children[0]
  assert.ok(barrel.getWorldPosition(new Vector3()).distanceTo(shots[0])<1e-5)
  assert.equal(r.allies[0].root.rotation.y,r.b.hero.yaw)
  assert.equal(r.b.shots.length,0)
  assert.notEqual(r.allies[0].root,v.allies[0].root)
  r.dispose()
})

test('В повторе ядро исчезает при ударе, а обратная перемотка возвращает те же позы и дым',()=>{
  const v=battle(),{b}=v
  const scene=v.reel.scene(),hit=scene.subject
  assert.equal(hit.type,'blast')
  assert.ok(scene.start<hit.launch&&hit.t<scene.end)
  const live=()=>[b.time,b.gold,b.hp,b.kills,b.paused,b.shots.slice(),v.fx.slice(),
    ...b.enemies.map(p=>[p.hp,p.progress,v.position(p).toArray()]),v.buildings[0].muzzle.getWorldPosition(new Vector3())]
  const before=live(),r=new Replay(v,scene)
  assert.ok(!v.actors.visible&&!v.instances.visible)
  assert.equal(r.b.hero,null)
  const sample=t=>{
    r.time=t-scene.start
    r.sample()
    v.volley.update(r,r.clock)
    assert.ok(r.fx.every(f=>f.t<=r.clock))
    assert.notEqual(r.models.get(hit.target).root,v.models.get(hit.target)?.root)
    const {geometry:g}=v.volley.haze
    return [r.position(hit.target).toArray(),r.b.shots.length,g.attributes.origin.array.slice(0,g.instanceCount*4)]
  }
  sample(scene.start+r.muzzle)
  assert.ok(r.clock>hit.launch&&r.clock<hit.t)
  assert.equal(v.volley.iron.count,1)
  sample(scene.start+r.impact)
  assert.ok(r.clock>hit.t&&r.clock<=scene.end)
  assert.equal(v.volley.iron.count,0)
  assert.ok(v.volley.bits.count>0)
  const mid=sample((hit.launch+hit.t)/2)
  assert.equal(v.volley.iron.count,1)
  const strike=sample(hit.t+.07)
  assert.equal(v.volley.iron.count,0)
  assert.ok(v.volley.bits.count>0)
  assert.deepEqual(sample((hit.launch+hit.t)/2),mid)
  assert.deepEqual(sample(hit.t+.07),strike)
  r.dispose()
  assert.equal(v.land.time,b.time)
  assert.equal(r.layer.parent,null)
  assert.ok(v.instances.visible&&v.actors.visible)
  assert.deepEqual(live(),before)
})

test('Камера держит ядро в кадре до удара, неподвижный ракурс не летит за ним',()=>{
  const v=battle(),r=new Replay(v,v.reel.scene())
  const {subject:hit,start}=r.scene
  const moving=new ActionLens(v,r,false),still=new ActionLens(v,r,true)
  const camera=new PerspectiveCamera(),fixed=new PerspectiveCamera()
  for(const [w,h] of [[1280,800],[390,844]]){
    Object.assign(v,{w,h})
    let first
    for(let i=0;i<=12;i++){
      r.time=hit.launch-start+(hit.t-hit.launch)*i/12
      r.sample()
      moving.compose(camera)
      still.compose(fixed)
      camera.updateMatrixWorld()
      if(!first)first=fixed.position.clone()
      assert.deepEqual(fixed.position,first)
      v.volley.update(r,r.clock)
      const point=i===12?new Vector3(hit.x,hit.y,hit.z):
        new Vector3().fromArray(v.volley.iron.instanceMatrix.array,12)
      point.project(camera)
      assert.ok(point.toArray().every(n=>Math.abs(n)<1))
    }
    // Jump to the other fixed view. Seeking through the impact must
    // leave the camera where the player put it, even on a narrow phone.
    still.holdGun=true
    r.time=r.muzzle
    r.sample()
    still.compose(fixed)
    fixed.updateMatrixWorld()
    const muzzle=hit.from.clone().project(fixed)
    assert.ok(Math.max(Math.abs(muzzle.x),Math.abs(muzzle.y))<.9&&Math.abs(muzzle.z)<1)
    const origin=fixed.position.clone()
    assert.ok(origin.distanceTo(first)>1)
    r.time=r.impact
    r.sample()
    still.compose(fixed)
    assert.deepEqual(fixed.position,origin)
    still.holdGun=false
    still.compose(fixed)
    assert.deepEqual(fixed.position,first)
  }
  r.dispose()
})

test('Два стрелка дают две вспышки, но в записи остаются один залп и одно попадание',()=>{
  const v=sceneOn(),{b}=v
  b.build(0,'rifle')
  b.upgrade(0)
  b.start()
  let before
  while(!b.shots.length&&b.time<18){
    before=v.buildings[0].crew.map(m=>m.muzzle.getWorldPosition(new Vector3()))
    run(v,1)
  }
  run(v,11)
  const clip=v.reel.scene(),hit=clip.subject
  assert.equal(hit.kind,'rifle')
  const r=new Replay(v,clip)
  r.time=hit.launch-clip.start+.03
  r.sample()
  const shots=r.fx.filter(f=>f.type==='fire'&&f.kind==='rifle')
  assert.equal(shots.length,2)
  assert.ok(shots.every(f=>f.pitch<0&&Number.isFinite(f.yaw)&&f.bullet===r.b.shots[0]))
  // The barrels already point downhill on the tick before the flash.
  assert.ok(shots.every((f,i)=>before[i].distanceTo(f)<.05))
  assert.equal(r.b.shots.length,1)
  assert.equal(r.cues.filter(f=>f.type==='fire').length,1)
  assert.equal(r.cues.filter(f=>f.type==='impact').length,1)
  const bullets=time=>{
    r.time=time
    r.sample()
    v.volley.update(r,r.clock)
    const {attributes:{tip},instanceCount}=v.volley.haze.geometry
    const points=[]
    for(let i=0;i<instanceCount;i++)if(tip.getW(i)===streak)points.push(new Vector3().fromBufferAttribute(tip,i))
    return points
  }
  const first=bullets(r.muzzle)
  assert.equal(first.length,2)
  assert.deepEqual(bullets(r.muzzle),first)
  const next=bullets(r.muzzle+.02)
  assert.ok(next.every((p,i)=>p.distanceTo(hit)<first[i].distanceTo(hit)))
  assert.deepEqual(bullets(r.muzzle-.02),[])
  assert.deepEqual(bullets(r.muzzle),first)
  Object.assign(v,{w:390,h:844})
  const lens=new ActionLens(v,r,false),camera=new PerspectiveCamera()
  for(const time of [r.muzzle,r.impact,r.muzzle]){
    r.time=time
    r.sample()
    lens.compose(camera)
    camera.updateMatrixWorld()
    for(const {x,y,z} of time===r.muzzle?[...shots,...first]:[hit]){
      const p=new Vector3(x,y,z).project(camera)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.9&&Math.abs(p.z)<1)
    }
  }
  r.dispose()
})

test('После залпа каждый стрелок опускает ружьё, подносит заряд и снова целится даже при перемотке',()=>{
  for(const upgraded of [false,true]){
    const v=sceneOn(),{b}=v
    b.build(0,'rifle')
    if(upgraded)b.upgrade(0)
    b.start()
    while(!b.shots.length&&b.time<18)run(v,1)
    const model=v.buildings[0],{time}=b.shots[0]
    const {delay}=towers.rifle.levels[Number(upgraded)]
    const pose=({arms,muzzle})=>{
      const hand=arms.getObjectByName('rifle-draw').localToWorld(new Vector3(0,.224,0))
      const charge=arms.getObjectByName('rifle-charge')
      return {hand:arms.worldToLocal(hand),tip:muzzle.getWorldPosition(new Vector3()),charge:charge.scale.x}
    }
    const at=u=>{
      run(v,Math.round((time+u*delay-b.time)*60))
      return model.crew.map(pose)
    }
    const shot=at(0),pouch=at(.28),loading=at(.4),loadedAt=b.time,ready=at(.77)
    for(const [i,start] of shot.entries()){
      assert.ok(pouch[i].tip.y<start.tip.y-.2)
      assert.ok(pouch[i].hand.distanceTo(start.hand)>.15)
      assert.ok(loading[i].hand.distanceTo(pouch[i].hand)>.2)
      assert.equal(loading[i].charge,1)
      assert.equal(ready[i].charge,0)
      assert.ok(ready[i].tip.y>pouch[i].tip.y+.1)
      assert.ok(ready[i].hand.distanceTo(start.hand)<1e-6)
    }
    const r=new Replay(v,v.reel.scene()),rig=v.reel.rigs.get(model)
    const lens=new ActionLens(v,r,false)
    for(const clock of [loadedAt,time,loadedAt]){
      r.time=clock-r.scene.start
      r.sample()
      const copy=node=>r.copies.get(rig).nodes[rig.nodes.indexOf(node)]
      for(const [i,{arms,muzzle}] of model.crew.entries()){
        const replay=pose({arms:copy(arms),muzzle:copy(muzzle)})
        const live=clock===time?shot[i]:loading[i]
        assert.ok(replay.hand.distanceTo(live.hand)<.01)
        assert.ok(replay.tip.distanceTo(live.tip)<.01)
        assert.equal(replay.charge,live.charge)
      }
    }
    assert.ok(!lens.showingGun)
    lens.holdGun=true
    assert.ok(lens.showingGun)
    lens.holdGun=false
    assert.ok(!lens.showingGun)
    r.dispose()
  }
})

test('В повторе стрелки обходят углы балкона при поздней смене цели',()=>{
  const v=sceneOn(),{b}=v,pad=b.pads[0]
  b.build(0,'rifle')
  b.upgrade(0)
  b.start()
  run(v,87)
  // Suddenly give both rifles a target behind the tower.
  b.spawn({kind:'guard',path:0})
  Object.assign(b.enemies.at(-1),{x:pad.x-2,z:pad.z-4})
  b.attack(pad,1/60)
  const shots=v.fx.filter(f=>f.type==='fire'),time=b.time
  assert.equal(shots.length,2)
  run(v,12)
  const r=new Replay(v,v.reel.scene())
  const model=v.buildings[0],rig=v.reel.rigs.get(model)
  let previous
  for(let k=-36;k<=0;k++){
    r.time=time-r.scene.start+k/60
    r.sample()
    const {nodes}=r.copies.get(rig)
    const feet=model.crew.map(({root},i)=>{
      const person=nodes[rig.nodes.indexOf(root)]
      const p=person.getWorldPosition(new Vector3())
      assert.ok(Math.max(Math.abs(p.x-pad.x),Math.abs(p.z-pad.z))<1)
      if(previous)assert.ok(p.distanceTo(previous[i])<.32)
      return p
    })
    previous=feet
    if(!k)for(const [i,{arms,muzzle}] of model.crew.entries()){
      const point=nodes[rig.nodes.indexOf(arms)].localToWorld(muzzle.position.clone())
      assert.ok(point.distanceTo(shots[i])<1e-4)
    }
  }
  r.dispose()
})

test('В вертикальном кадре видны и спуск тетивы, и отскок стрелы от щита',()=>{
  const v=sceneOn(),{b}=v
  v.w=390
  v.h=844
  b.build(0,'archer')
  b.build(1,'cannon')
  b.wave=3
  b.start()
  run(v,396)
  const scene=v.reel.scene(),hit=scene.subject
  assert.ok(hit.arrow.glance)
  const r=new Replay(v,scene),lens=new ActionLens(v,r,false)
  const camera=new PerspectiveCamera()
  for(const time of [r.muzzle,r.impact,r.muzzle]){
    r.time=time
    r.sample()
    lens.compose(camera)
    camera.updateMatrixWorld()
    v.volley.update(r,r.clock)
    assert.equal(v.volley.darts.count,1)
    const tip=new Vector3().fromArray(v.volley.darts.instanceMatrix.array,12).project(camera)
    assert.ok(Math.abs(tip.x)<.84&&Math.abs(tip.y)<.8&&tip.z<1)
    if(time===r.muzzle)assert.ok(r.clock>hit.launch&&r.clock<hit.t)
    else assert.ok(r.clock>=hit.t&&r.clock<hit.t+hit.arrow.air)
  }
  r.dispose()
})

test('При перемотке между двумя кадрами стрела сходит с тетивы ровно один раз',()=>{
  for(const upgraded of [false,true]){
    const v=sceneOn(),{b}=v
    b.build(0,'archer')
    if(upgraded)b.upgrade(0)
    b.wave=3
    b.start()
    // Keep every seventh tick. The handoff happens between recorded poses.
    for(let i=0;i<426;i++){
      b.tick()
      if(i%7===0){
        v.animate(b.time)
        v.volley.update(v,b.time)
      }
    }
    const scene=v.reel.scene(),r=new Replay(v,scene)
    const launches=scene.effects.filter(f=>f.shot&&f.t>scene.start&&f.t<scene.end)
    assert.ok(launches.length>=2)
    assert.ok(launches.some(f=>!scene.frames.some(frame=>frame.time===f.t)))
    const crew=v.buildings[0].crew.length
    const sample=time=>{
      r.time=time-scene.start
      r.sample()
      return r.layer.getObjectsByProperty('name','arrow').filter(o=>o.visible)
    }
    for(const f of launches){
      const inHand=sample(f.t-1e-6)
      const shaft=inHand.find(o=>o.getWorldPosition(new Vector3()).distanceTo(f.shot.from)<.001)
      assert.ok(shaft)
      assert.equal(r.b.shots.length,0)
      assert.equal(shaft.geometry,v.volley.darts.geometry)
      const nock=shaft.localToWorld(new Vector3(0,0,-arrowLength))
      const string=shaft.parent.getObjectByName('bowstring')
      assert.ok(nock.distanceTo(string.localToWorld(new Vector3(0,0,-.239)))<.001)
      const flying=sample(f.t+1e-6)
      assert.equal(shaft.visible,false)
      assert.equal(flying.length,crew-1)
      assert.equal(r.b.shots.length,1)
      assert.equal(r.b.shots[0],f.shot)
      assert.ok(sample(f.t-1e-6).includes(shaft))
    }
    r.dispose()
  }
})

test('У моста флаг стоит сбоку от обоих лучников и не пересекает выстрелы',()=>{
  const v=sceneOn(),{b}=v
  b.build(0,'archer')
  b.upgrade(0)
  b.start()
  const model=v.buildings[0],pole=model.banner.getWorldPosition(new Vector3())
  assert.ok(pole.x<b.pads[0].x-.7)
  const shots=new Set()
  for(let i=0;i<800;i++){
    run(v,1)
    for(const shot of b.shots){
      assert.deepEqual(model.banner.getWorldPosition(new Vector3()),pole)
      const {x,z}=v.position(shot.target),dx=x-shot.from.x,dz=z-shot.from.z
      const u=Math.min(1,Math.max(0,((pole.x-shot.from.x)*dx+(pole.z-shot.from.z)*dz)/(dx*dx+dz*dz)))
      assert.ok(Math.hypot(pole.x-shot.from.x-u*dx,pole.z-shot.from.z-u*dz)>.18)
      shots.add(shot)
    }
  }
  assert.ok(shots.size>12)
})

test('Звук повтора учитывает положение камеры и не дублирует залп при остановке и перемотке',()=>{
  const v=battle(),calls=[],steps=[]
  v.options.replaySound=(f,pan,level)=>{
    if(f?.type==='step')steps.push(f)
    else calls.push({type:f?.type,pan,level})
  }
  const scene=v.reel.scene(),hit=scene.subject
  const r=new Replay(v,scene)
  const camera=new PerspectiveCamera()
  camera.position.copy(hit.from)
  camera.position.x-=1
  const listen=t=>{
    const previous=r.time
    r.time=t-scene.start
    r.sample()
    r.listen(previous,camera)
  }
  listen(hit.launch+.01)
  const count=steps.length
  assert.ok(count>0 && steps.every(f=>f.surface==='earth'))
  listen(hit.launch+.01)
  listen(hit.launch)
  assert.equal(steps.length,count)
  assert.deepEqual(calls.map(c=>c.type),['fire'])
  assert.ok(calls[0].pan>0&&calls[0].level>0)
  camera.position.set(hit.x+8,hit.y,hit.z)
  listen(hit.t+.01)
  assert.equal(calls[1].type,'blast')
  assert.ok(calls[1].level<calls[0].level)
  r.dispose()
  assert.equal(calls.at(-1).type,undefined)
})
