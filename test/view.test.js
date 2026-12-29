import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import { DirectionalLight, Group, InstancedMesh, PerspectiveCamera, Texture, Vector3, WebGLRenderTarget } from 'three'
import { Battle, dist, step } from '../src/battle.js'
import { towers, units } from '../src/campaign.js'
import { Instances } from '../src/instances.js'
import { createHero } from '../src/units.js'
import { View } from '../src/view.js'
import { FrameBudget } from '../src/argun/quality.js'
import { Panorama } from '../src/argun/panorama.js'
import { draw } from '../src/effects.js'
import { Volley } from '../src/argun/volley.js'
import { smoke, flash, streak } from '../src/argun/powder.js'

// Use the real animations and instance buffers without creating a WebGL context.
function scene(index=2) {
  const view=Object.assign(Object.create(View.prototype),{
    renderer:{shadowMap:{},render(){}}, ctx:{clearRect(){}}, scale:32,
    land:{stream(){},groundY:()=>0,heroY:()=>0,markerY:()=>0},
    actors:new Group(), instances:new Instances(), models:new Map(),
    allies:[], heroes:{idris:createHero('idris')}, fx:[], buildings:[],
  })
  const b=view.b=new Battle(index,(type,data)=>view.event(type,data))
  if(b.hero){
    assert.ok(b.selectHero('idris'))
    b.moveHero({x:10,z:b.hero.z})
  }
  b.start()
  return view
}

test('Идрис на ходу стреляет из пистолета, вспышка остаётся у ствола',()=>{
  const view=scene(), {b}=view
  const sounds=[]
  b.emit=(name,data)=>{
    view.event(name,data)
    if(name==='assist') sounds.push(data.weapon)
  }
  b.walkHero(step)
  const {x,z,yaw}=b.hero
  b.spawn({kind:'infantry',path:0})
  const [enemy]=b.enemies
  Object.assign(enemy,{x,z:z+2.2})
  b.heroActions(step)
  view.render(null)
  assert.equal(b.hero.yaw,yaw)
  assert.equal(b.hero.speed,5.2)
  const flashes=view.fx.filter(f=>f.type==='fire')
  assert.equal(flashes.length,1)
  assert.equal(flashes[0].bullet,undefined)
  assert.deepEqual(sounds,['pistol'])
  assert.equal(enemy.max-enemy.hp,18)
  const {muzzle}=view.allies[0]
  const tip=muzzle.getWorldPosition(new Vector3())
  assert.ok(tip.distanceTo(flashes[0])<1e-6)
  const direction=muzzle.getWorldDirection(new Vector3())
  const toEnemy=new Vector3(enemy.x,view.targetY(enemy),enemy.z).sub(tip)
  assert.ok(direction.dot(toEnemy.normalize())>.99)
  view.animate(.075)
  assert.ok(muzzle.getWorldPosition(new Vector3()).y>flashes[0].y)
})

test('При возврате в Долину и перезапуске герой и обе метки исчезают',()=>{
  const view=scene()
  view.render(null)
  const {heroRing,destination,heroes}=view
  assert.ok(heroRing.visible && destination.visible)
  heroes.zelimkhan={reset(){}}
  Object.assign(view,{options:{},scenery(){},resize(){},reset(){},sites:{}})
  for(let i=0;i<2;i++){
    const b=new Battle(0,(type,data)=>view.event(type,data))
    view.load(b)
    view.render(null)
    b.start()
    b.tick()
    view.render(null)
    assert.equal(view.allies.length,0)
    assert.equal(heroes.idris.root.parent,null)
    assert.equal(heroRing.parent,null)
    assert.equal(destination.parent,null)
    assert.ok(view.models.size)
  }
})

test('Стадо пугает только первый пушечный залп в главе, перезапуск возвращает овец',()=>{
  const view=scene(0)
  view.heroes.zelimkhan={reset(){}}
  Object.assign(view,{sites:{},resize(){},reset(){}})
  const start=()=>view.load(new Battle(0,(type,data)=>view.event(type,data)))
  start()
  const {b}=view
  b.build(0,'rifle')
  b.build(1,'cannon')
  b.start()
  for(const id of [0,1,1]){
    const pad=b.pads[id]
    b.time+=4
    b.spawn({kind:'guard',path:0})
    Object.assign(b.enemies.at(-1),{x:pad.x,z:pad.z+2})
    b.attack(pad,4)
    assert.equal(view.scareAt,id?8:Infinity)
  }
  assert.equal(b.pads[1].tower.shots,2)
  start()
  assert.equal(view.scareAt,Infinity)
})

test('Дозорный и огонь переходят к прошлой волне в повторе и возвращаются без новой тревоги',()=>{
  const view=scene(2),{b}=view
  let post,light
  view.sentries={update(...args){post=args}}
  view.land.signals={update(...args){light=args}}
  b.wave=1
  b.state='ready'
  b.time=16
  view.event('clear')
  view.animateScenery(16.25)
  assert.deepEqual(post,[16.25,1,false,.25,Infinity])
  assert.deepEqual(light,[1,16.25,.25])
  view.animateScenery(15)
  assert.deepEqual(post,[15,0,true,15,Infinity])
  assert.deepEqual(light,[0,15,Infinity])
  view.animateScenery(16.5)
  assert.deepEqual(light,[1,16.5,.5])
  b.time=16.5
  b.start()
  view.animateScenery(16.75)
  assert.deepEqual(post,[16.75,1,true,.25,.5])
  assert.deepEqual(light,[1,16.75,.75])
})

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

test('Повтор и облёт сохраняют адаптивное качество, снимок временно возвращает полное',()=>{
  const view=scene(),{renderer}=view
  const sun=new DirectionalLight(),budget=new FrameBudget()
  const director=Object.assign(Object.create(Panorama.prototype),{
    view,active:true,photo:true,replay:{time:1,paused:false},gallery:{notice(){}},
  })
  const canvas={toBlob(done){done(null)}}
  Object.assign(view,{w:390,h:844,dpr:1.5,sun,shadowSize:1024,budget,director,canvas,hud:{classList:{toggle(){}}}})
  renderer.setDrawingBufferSize=(w,h,ratio)=>{
    canvas.width=Math.floor(w*ratio)
    canvas.height=Math.floor(h*ratio)
  }
  view.setGraphics(false)
  assert.ok(director.playing&&director.hold)
  for(let i=0;i<80;i++)view.pace(1/24)
  const quality=()=>[canvas.width,canvas.height,sun.shadow.mapSize.x,view.renderLevel,budget.level]
  const light=[421,911,512,2,2]
  assert.deepEqual(quality(),light)
  director.replay.paused=true
  assert.ok(!director.playing)
  director.replay=null
  director.photo=false
  director.flight={time:2,paused:false}
  assert.ok(director.playing)
  view.setGraphics(false)
  assert.deepEqual(quality(),light)
  let captured
  view.film={look:0,render(){captured=quality()}}
  director.still(new PerspectiveCamera())
  assert.deepEqual(captured,[1109,2400,1024,0,2])
  assert.deepEqual(quality(),light)
  director.flight.paused=true
  assert.ok(!director.playing)
  view.setGraphics(true)
  director.still(new PerspectiveCamera())
  assert.deepEqual(captured,[1109,2400,512,0,2])
  assert.deepEqual(quality(),[390,844,512,0,2])
  sun.dispose()
})

test('При потере WebGL общие ресурсы освобождаются один раз, герой и отряд остаются на месте',()=>{
  const view=scene(),{b,actors,instances}=view
  const sun=new DirectionalLight()
  sun.shadow.map=new WebGLRenderTarget(128,128)
  view.scene=new Group().add(actors,instances,sun)
  b.tick()
  view.render(null)
  const {heroRing,destination}=view, batch=instances.children.find(m=>m.visible)
  const tex=new Texture()
  heroRing.material.map=destination.material.map=tex
  const targets=[batch,batch.geometry,heroRing.geometry,heroRing.material,destination.geometry,destination.material,tex,sun.shadow.map]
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
  assert.equal(view.heroRing.material.map,tex)
  assert.equal(view.destination,destination)
})

function checkGroundRing(ring,view) {
  assert.equal(ring.parent,view.actors)
  assert.ok(ring.visible && ring.material.depthTest && !ring.material.depthWrite)
  ring.updateMatrixWorld()
  const points=ring.geometry.attributes.position
  for(let i=0;i<points.count;i++){
    const p=new Vector3().fromBufferAttribute(points,i).applyMatrix4(ring.matrixWorld)
    const gap=p.y-view.land.markerY(p.x,p.z)
    assert.ok(gap>0 && gap<.05)
  }
}

test('Круг повторяет склон под ногами героя между шагами и при смене масштаба',()=>{
  const view=scene(), {b}=view
  view.land.heroY=view.land.markerY=(x,z)=>.2+x*.05-z*.17
  b.tick()
  for(const scale of [18,100]) {
    view.scale=scale
    view.render(null,step/2)
    const ring=view.heroRing
    checkGroundRing(ring,view)
    assert.equal(dist(ring.position,view.position(b.hero)),0)
    assert.ok(ring.position.x>b.hero.x)
    assert.ok(ring.scale.x*scale>=12)
    assert.ok(ring.scale.x>view.destination.scale.x)
  }
})

test('Метка движения повторяет склон, скрывается в фоторежиме и исчезает у цели',()=>{
  const view=scene(), {b}=view
  view.land.markerY=(x,z)=>.16*x-.24*z
  view.render(null)
  const ring=view.destination, {goal}=b.hero
  checkGroundRing(ring,view)
  assert.equal(dist(goal,ring.position),0)
  const initial=ring.scale.x
  for(let i=0;i<20;i++)b.tick()
  view.render(null)
  assert.ok(ring.scale.x<initial)
  checkGroundRing(ring,view)
  view.director={active:true,light(){}}
  view.render(null)
  assert.ok(!ring.visible && !view.heroRing.visible)
  view.director.active=false
  b.moveHero({x:b.hero.x+.2,z:b.hero.z})
  view.render(null)
  assert.ok(ring.visible && dist(b.hero.goal,ring.position)===0)
  for(let i=0;i<3;i++)b.tick()
  view.render(null)
  assert.ok(!ring.visible && view.heroRing.visible)
})

test('На обходном пути герой движется к повороту, а метка остаётся на дальнем берегу',()=>{
  const view=scene(), {b}=view
  const goal={x:15,z:3}
  b.moveHero(goal)
  b.tick()
  const h=b.hero, next=h.path[0]
  assert.notDeepEqual(next,goal)
  const before=dist(h,next)
  view.render(null,step/2)
  assert.ok(Math.abs(dist(view.position(h),next)-(before-h.speed*step/2))<1e-8)
  assert.equal(dist(view.destination.position,goal),0)
  assert.equal(dist(h,next),before)
})

test('На краю моста кольца героя и цели не вытягиваются от настила до воды',()=>{
  const view=scene()
  view.land.markerY=x=>x<0 ? -.69 : .15
  for(const x of [-.1,.1,2]){
    Object.assign(view.b.hero,{x,z:1})
    view.b.moveHero({x,z:0})
    view.b.tick()
    view.render(null)
    for(const ring of [view.heroRing,view.destination]){
      const {index,drawRange,attributes}=ring.geometry
      assert.ok(drawRange.count>0)
      assert.equal(drawRange.count===index.count,x===2)
      for(let i=0;i<drawRange.count;i++){
        const y=ring.position.y+attributes.position.getY(index.getX(i))
        assert.ok(Math.abs(y-view.land.markerY(x))<.05)
      }
    }
  }
})

test('Круг под стоящим героем следует за прогибом подвесного моста',()=>{
  const view=scene(), {b,land}=view
  b.moveHero(b.hero)
  let deck=.15
  land.heroY=land.markerY=()=>deck
  view.render(null)
  const ring=view.heroRing, height=ring.position.y
  const points=ring.geometry.attributes.position, version=points.version
  b.tick()
  view.render(null)
  assert.equal(points.version,version)
  land.crossing={update(){deck-=.06;return true}}
  b.tick()
  view.render(null)
  assert.ok(Math.abs(height-ring.position.y-.06)<1e-8)
  checkGroundRing(ring,view)
})

function coverageScene(t) {
  const arcs=[]
  const ctx={
    save(){},restore(){},setTransform(){},setLineDash(){},beginPath(){},moveTo(){},lineTo(){},
    clearRect(){arcs.length=0},arc(x,z,r){arcs.push([x,z,r])},clip(){},fill(){},stroke(){},
  }
  ctx.canvas={getContext:()=>ctx}
  globalThis.document={createElement:()=>ctx.canvas}
  t.after(()=>{delete globalThis.document})
  const view=scene(0)
  view.scene=new Group()
  view.zoom=1
  return {view,arcs}
}

test('Стрелки лежат на дороге за героем и исчезают при выборе башни и во время волны',t=>{
  const {view}=coverageScene(t), {b,land}=view
  land.chimneys=[]
  let deck=.15
  land.groundY=(x,z)=>deck+.03*x-.06*z
  b.state='ready'
  draw(view,{},0)
  const signs=view.signs, points=signs.geometry.attributes.position
  assert.equal(signs.parent,view.scene)
  assert.ok(signs.visible && signs.material.depthTest && !signs.material.depthWrite)
  function checkSurface(){
    for(let i=0;i<points.count;i++){
      const gap=points.getY(i)-land.groundY(points.getX(i),points.getZ(i))
      assert.ok(gap>0 && gap<.05)
    }
  }
  checkSurface()
  const version=points.version
  draw(view,{},step/2)
  assert.equal(points.version,version)
  land.crossing={update(){deck-=.08;return true}}
  draw(view,{},step)
  checkSurface()
  draw(view,{selected:b.pads[0]},step)
  assert.ok(!signs.visible)
  view.scale=95
  draw(view,{},step)
  assert.ok(signs.visible)
  checkSurface()
  b.start()
  draw(view,{},0)
  assert.ok(!signs.visible)
})

test('Радиус башни повторяет рельеф и прогиб моста без растяжения до воды',t=>{
  const {view}=coverageScene(t), {land,b}=view
  const pad=b.pads[0], coverage={pad,valid:true,range:towers.rifle.levels[0].range}
  let deck=.15
  land.markerY=(x,z)=>x<pad.x-1 ? -.69 : x<pad.x ? deck : .06*(x-pad.x)
  land.crossing={influence:x=>x>=pad.x-1 && x<pad.x,update:()=>false}
  view.render(coverage)
  const {area}=view, {attributes,index,drawRange}=area.geometry
  assert.equal(area.parent,view.scene)
  assert.ok(area.visible && area.material.depthTest && !area.material.depthWrite)
  assert.equal(dist(area.position,pad),0)
  const p=attributes.position
  function checkSurface(){
    for(let i=0;i<p.count;i++){
      const gap=p.getY(i)+area.position.y-land.markerY(pad.x+p.getX(i),pad.z+p.getZ(i))
      assert.ok(gap>0 && gap<.05)
    }
  }
  checkSurface()
  assert.ok(drawRange.count>0 && drawRange.count<index.count)
  for(let i=0;i<drawRange.count;i+=3){
    const y=p.getY(index.getX(i))
    assert.ok(Math.abs(y-p.getY(index.getX(i+1)))<.35 && Math.abs(y-p.getY(index.getX(i+2)))<.35)
  }
  const version=p.version
  view.render({...coverage})
  assert.equal(p.version,version)
  land.crossing.update=()=>{deck-=.06;return true}
  b.tick()
  view.render(coverage)
  checkSurface()
  view.render(null)
  assert.ok(!area.visible)
})

test('Предпросмотр дальности учитывает улучшение, постройку и продажу соседней башни',t=>{
  const {view,arcs}=coverageScene(t), {b}=view
  const [pad,other]=b.pads
  const [base,upgrade]=towers.rifle.levels
  const coverage={pad,range:base.range,valid:true}
  view.render(coverage)
  const {map}=view.area.material, version=map.version
  assert.deepEqual(arcs,[[pad.x,pad.z,base.range]])
  view.render({...coverage})
  assert.equal(map.version,version)
  view.render({...coverage,valid:false})
  assert.ok(map.version>version)
  view.render({...coverage,upgrade})
  assert.ok(arcs.some(([,,r])=>r===upgrade.range))
  for(const level of towers.archer.levels){
    if(other.tower)b.upgrade(other.id)
    else b.build(other.id,'archer')
    view.render(coverage)
    assert.deepEqual(arcs,[[pad.x,pad.z,base.range],[other.x,other.z,level.range]])
  }
  b.sell(other.id)
  view.render(coverage)
  assert.deepEqual(arcs,[[pad.x,pad.z,base.range]])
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

test('Камни плавно светлеют и темнеют, после покупки и открытия меню подсветка сразу гаснет',()=>{
  const view=scene(0), {pads}=view.b
  view.sites=new InstancedMesh(undefined,undefined,pads.length)
  view.siteLight=pads.map(()=>0)
  const light=pad=>view.sites.instanceColor.getX(pad.id)
  const [a,b]=pads
  view.highlightSite(a,.09)
  const half=light(a)
  assert.ok(half>1)
  assert.equal(light(b),1)
  view.highlightSite(a,.1)
  assert.ok(light(a)>half)
  assert.equal(view.highlightSite(a,.1),false)
  view.highlightSite(b,.12)
  assert.equal(light(a),half)
  assert.ok(light(b)>half)
  view.highlightSite(null,.25)
  assert.equal(light(a),1)
  assert.equal(light(b),1)
  view.highlightSite(a,.2)
  view.highlightSite(null,null)
  assert.equal(light(a),1)
  view.highlightSite(b,.2)
  assert.ok(view.b.build(b.id,'archer'))
  view.highlightSite(b,.01)
  assert.equal(light(b),1)
})

test('Пустую площадку можно выбрать за край каменного круга, но не за землю над ним',()=>{
  const view=scene(), {b}=view
  for(const [w,h,zoom] of [[1440,900,1],[390,844,1],[844,390,1],[1440,900,2.4]]){
    Object.assign(view,{
      w,h,vertical:h>w,compact:w<900,zoom,distance:h>w?70:40,center:new Vector3(0,0,-.45),
      scene:{fog:{}},hud:{classList:{toggle(){}}},camera:new PerspectiveCamera(34,w/h,.2,160),
    })
    view.move()
    for(const pad of b.pads){
      const [x,y]=view.screen(pad.x,.3,pad.z), size=view.unit(pad.x,.3,pad.z)
      assert.equal(view.pick(x+size,y),pad)
      assert.notEqual(view.pick(x,y-Math.max(24,1.3*size)),pad)
    }
  }
})

test('Кольцо оставляет выбранный круг в центре и помещается между кнопками при повороте и приближении',()=>{
  const view=scene()
  for(const [w,h,zoom] of [[1440,900,1],[390,844,1],[844,390,1],[1440,900,3.8],[390,844,2.4]]){
    const radius=h<400?96:116
    Object.assign(view,{
      w,h,vertical:h>w,compact:w<900,zoom,distance:h>w?70:40,
      mapTop:60,mapBottom:h-76,mapLeft:10,mapRight:w-10,
      scene:{fog:{}},hud:{classList:{toggle(){}}},camera:new PerspectiveCamera(34,w/h,.2,160),
    })
    for(const pad of view.b.pads) {
      view.center=new Vector3(0,0,-.45)
      view.move()
      const [x,y]=view.frameSite(pad,radius)
      const [cx,cy]=view.screen(pad.x,.26,pad.z)
      assert.ok(Math.hypot(x-cx,y-cy)<.01)
      assert.ok(x-radius>=view.mapLeft && x+radius<=view.mapRight)
      assert.ok(y-radius>=view.mapTop && y+radius<=view.mapBottom)
      assert.equal(view.pick(x,y),pad)
    }
  }
})

test('Быстрая продажа и повторная постройка убирают старую башню и её пыль',()=>{
  const view=scene(0), {b}=view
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

test('У каждого стрелка свой короткий след от дула, а у залпа одно попадание',()=>{
  for (const level of [0,1]) {
    const view=scene(0), {b}=view, pad=b.pads[0]
    b.build(0,'rifle')
    if(level)b.upgrade(0)
    b.spawn({kind:'guard',path:0})
    const [enemy]=b.enemies
    Object.assign(enemy,{x:pad.x+2,z:pad.z+(level?-5:5)})
    b.attack(pad,step)
    const {crew}=view.buildings[0]
    const flashes=view.fx.filter(f=>f.type==='fire')
    assert.equal(flashes.length,level+1)
    for (const [i,{muzzle}] of crew.entries()) {
      const tip=muzzle.getWorldPosition(new Vector3())
      assert.ok(tip.distanceTo(flashes[i])<1e-6)
      assert.equal(flashes[i].bullet,b.shots[0])
      const toEnemy=new Vector3(enemy.x,view.targetY(enemy),enemy.z).sub(tip)
      assert.ok(muzzle.getWorldDirection(new Vector3()).dot(toEnemy.normalize())>.99)
    }
    const volley=new Volley()
    view.position(enemy).set(enemy.x,0,enemy.z)
    volley.update(view,.03)
    const {attributes,instanceCount}=volley.haze.geometry
    const kinds=Array.from({length:instanceCount},(_,i)=>attributes.tip.getW(i))
    assert.equal(kinds.filter(k=>k===flash).length,crew.length)
    assert.ok(kinds.includes(smoke))
    const trails=kinds.flatMap((k,i)=>k===streak?[i]:[])
    assert.equal(trails.length,crew.length)
    const target=new Vector3(enemy.x,view.targetY(enemy),enemy.z)
    for(const [i,index] of trails.entries()){
      const tail=new Vector3().fromBufferAttribute(attributes.origin,index)
      const tip=new Vector3().fromBufferAttribute(attributes.tip,index)
      const from=new Vector3().copy(flashes[i])
      assert.ok(tip.distanceTo(from.clone().lerp(target,.5))<1e-5)
      assert.ok(tail.distanceTo(from)>0 && tail.distanceTo(tip)<from.distanceTo(tip))
    }
    assert.equal(b.shots.length,1)
    b.impact(b.shots[0])
    assert.equal(view.fx.filter(f=>f.type==='impact').length,1)
    assert.equal(enemy.max-enemy.hp,towers.rifle.levels[level].damage)
    view.animate(.1)
    for(const [i,{muzzle}] of crew.entries()) {
      assert.ok(muzzle.getWorldPosition(new Vector3()).y>flashes[i].y)
    }
  }
})

test('Стрелки и пушка попадают в общую отрисовку только после стройки и исчезают при продаже',()=>{
  for(const kind of ['rifle','cannon']){
    const view=scene(0), {b}=view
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

test('На повороте пыль и след у копыта совпадают с касанием склона',()=>{
  const view=scene(0),{b}=view
  const strikes=[]
  Object.assign(view,{camera:new PerspectiveCamera(),painted:true,director:{active:false},
    options:{footfall:(type,surface)=>{assert.equal(type,'hoof');strikes.push(surface)}}})
  view.land.groundY=(x,z)=>.16+.024*(x+8)-.01*z
  view.land.bridges=[{from:6,to:9,material:'wood'}]
  b.spawn({kind:'cavalry',path:0})
  const [horse]=b.enemies,model=view.models.get(horse)
  const feet=model.meshes.filter(m=>m.name==='hoof')
  for(let n=0;n<360;n++){
    b.time=n*step
    horse.progress=4+b.time*units.cavalry.speed
    model.road.at(horse.progress,horse.offset,horse)
    const count=view.fx.length
    view.animate(b.time)
    for(const f of view.fx.slice(count)){
      assert.equal(f.type,'hoof')
      assert.ok(b.time-f.t>=0&&b.time-f.t<=step)
      assert.equal(f.y,view.land.groundY(f.x,f.z))
      const soles=feet.map(m=>m.localToWorld(new Vector3(0,-.0335,0)))
      assert.ok(soles.some(p=>p.distanceTo(f)<.03))
    }
    const before=view.fx.length
    view.animate(b.time)
    assert.equal(view.fx.length,before)
  }
  assert.ok(strikes.includes('wood')&&strikes.includes('earth'))
  assert.deepEqual(strikes,view.fx.map(f=>f.surface))
})
