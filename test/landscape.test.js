import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { Battle, route } from '../src/battle.js'
import { maps } from '../src/campaign.js'
import { View } from '../src/view.js'
import { watch } from '../src/stand/lookouts.js'
import { landscape } from '../src/landscape.js'

function mockCanvas(t) {
  const ctx = {
    createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient: () => ({addColorStop(){}}),
    putImageData(){}, scale(){}, translate(){}, fillRect(){},
  }
  globalThis.document = {createElement: () => ({getContext: () => ctx})}
  t.after(() => { delete globalThis.document })
}

test('На всех картах нормали совпадают с Three.js, а на паузе пена не обновляется', t => {
  mockCanvas(t)
  for (const index of maps.keys()) {
    const {scene, stream, yard} = landscape(new Battle(index))
    assert.ok(yard)
    assert.ok(scene.getObjectByName('villager'))
    const layers = scene.children.filter(o => o.isMesh && !o.isInstancedMesh && !o.geometry.isInstancedBufferGeometry)
    assert.ok(layers.length)
    for (const {geometry, material} of layers) {
      const {normal, position, color, uv} = geometry.attributes
      assert.equal((geometry.index??position).count % 3, 0)
      assert.equal(color.count, position.count)
      if (material.map) assert.equal(uv.count, position.count)
      geometry.deleteAttribute('normal')
      geometry.computeVertexNormals()
      assert.deepEqual(normal.array, geometry.attributes.normal.array)
    }

    const foam = scene.children.find(o => o.isInstancedMesh)
    stream(0)
    const version = foam.instanceMatrix.version
    stream(0)
    assert.equal(foam.instanceMatrix.version, version)
    stream(1/60)
    assert.equal(foam.instanceMatrix.version, version + 1)
  }
})

test('Житель спускается по ступеням, набирает воду и возвращается, не задевая кувшины', t => {
  mockCanvas(t)
  const {scene,yard} = landscape(new Battle(0))
  const person = scene.getObjectByName('villager').parent
  const jug = person.getObjectByName('water-jug')
  const water = jug.getObjectByName('jug-water')
  const held = new Vector3()
  yard(0)
  assert.equal(person.visible,false)
  for (let frame=60; frame<=900; frame++) {
    yard(frame/60)
    const {x,y,z} = person.position
    assert.ok(x > -1.9 && x < 0 && z < 1.25)
    assert.ok(Math.hypot(x+.44,z-1.698) > .51)
    for (const [px,pz] of [[.078,1.8],[-.925,1.665],[.328,.549]]) {
      assert.ok(Math.hypot(x-px,z-pz) > .3)
    }
    if (z > 0 && z < .99) {
      const step = Math.round((.89-z)/.195)
      assert.ok(Math.abs(y-(.127+.093*step)) < .05)
    }
  }
  yard(6.5)
  const stop = person.position.clone()
  assert.ok(person.visible && !water.visible)
  assert.ok(Math.hypot(stop.x+.44,stop.z-1.698) < .55)
  yard(7.4)
  jug.getWorldPosition(held)
  assert.ok(held.y < .54 && jug.rotation.x > 1)
  yard(8.3)
  assert.deepEqual(person.position,stop)
  assert.ok(water.visible && jug.getWorldPosition(held).y > .55)
  yard(14.5)
  assert.ok(person.position.x < -1.5 && person.position.z < -.8)
  yard(17)
  assert.equal(person.visible,false)
  assert.equal(yard(18),false)
  yard(26+6.5)
  assert.deepEqual(person.position,stop)
  assert.equal(water.visible,false)
  yard(0)
  assert.equal(person.visible,false)
})

test('На слиянии дорог обочина не перекрывает середину ни одного маршрута', t => {
  mockCanvas(t)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for (const [index,classic] of [[1,true],[1,false],[2,true],[2,false]]) {
    const battle = new Battle(index)
    const {scene} = landscape(battle,classic)
    const surfaces = scene.children.filter(o => o.material?.map)
    const [main,branch] = battle.map.paths
    const [x,z] = main.find(([a,b]) => branch.some(([u,v]) => u===a && v===b))
    for (const path of battle.roads) {
      let centre
      for (const p of path.samples) {
        const distance = Math.hypot(p.x-x,p.z-z)
        if (distance>2.4) continue
        ray.ray.origin.set(p.x,1,p.z)
        const [hit] = ray.intersectObjects(surfaces,false)
        // The procedural tint varies in brightness, but each strip keeps its hue.
        const hue = new Vector3().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a).normalize()
        centre ??= hue
        assert.ok(centre.distanceTo(hue)<.001, `${battle.map.name} (${p.x}, ${p.z})`)
        if (distance<.1) break
      }
      assert.ok(centre)
    }
  }
})

for(const classic of [false,true])test(`Оба моста «Двух перевалов» в режиме «${classic?'Классика':'Кино'}» совпадают с высотой шага`, t => {
  mockCanvas(t)
  const battle = new Battle(1)
  const {scene, groundY, heroY, bridges} = landscape(battle,classic)
  assert.deepEqual(bridges.map(a=>a.material),['stone','wood'])
  const surfaces = scene.children.filter(o => o.isMesh && !o.isInstancedMesh)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for (const [k,start,end] of [[0,4.81,8.63],[1,2.22,6.29]]) {
    const path = battle.roads[k]
    // Both lanes at the joints and on the span, including the curved exits.
    for (const side of [-.31,.31]) {
      for (const s of [start-.2,start-.08,start+.01,(start+end)/2,end-.01,end+.07,end+.18]) {
        const {x,z} = path.at(s,side)
        const y = groundY(x,z)
        assert.equal(heroY(x,z),y)
        if (s>start && s<end) assert.ok(Math.abs(y-.15)<.01)
        ray.ray.origin.set(x,1,z)
        const [hit] = ray.intersectObjects(surfaces,false)
        assert.ok(Math.abs(hit.point.y-y)<.03, `route ${k}, s=${s}, side=${side}`)
      }
    }
  }
  // The vault clears the water in the middle and drops towards both banks.
  const underside = s => {
    const {x,z} = battle.roads[0].at(s)
    ray.ray.origin.set(x,-.62,z)
    ray.ray.direction.set(0,1,0)
    return ray.intersectObjects(surfaces,false)[0].point.y
  }
  const crown = underside(6.72)
  assert.ok(crown<0 && crown>-.25)
  for (const s of [5.92,7.52]) assert.ok(underside(s)<crown-.2)

  // The separate timber layer lets us count the tops of the boards
  // without the dark backing that fills the narrow seams underneath.
  if(classic)return
  const timber=scene.getObjectByName('timber')
  ray.ray.direction.set(0,-1,0)
  const {from,to}=bridges[1]
  for(const side of [-.68,.68]){
    let gap=0
    for(let s=from+.1;s<to-.1;s+=.01){
      const {x,z}=battle.roads[1].at(s,side)
      ray.ray.origin.set(x,1,z)
      const boards=ray.intersectObject(timber,false).filter(hit=>hit.point.y>.1345)
      gap=boards.length?0:gap+1
      assert.ok(boards.length<2&&gap<4,`Доски на повороте, s=${s}, side=${side}`)
    }
  }
})

test('В Долине Аргуна пена расходится по обе стороны опор и не задевает их', t => {
  mockCanvas(t)
  const {scene,stream} = landscape(new Battle(0))
  const foam = scene.children.find(o => o.isInstancedMesh)
  // The two posts facing the camera, just downstream of the deck.
  for (const [x,z] of [[-12.488,-4.972],[-11.381,-5.017]]) {
    const sides = new Set()
    for (let frame=0; frame<220; frame++) {
      stream(frame/10)
      const m = foam.instanceMatrix.array
      for (let i=0; i<m.length; i+=16) {
        const dx = m[i+12]-x, dz = m[i+14]-z
        if (Math.abs(dz)>.1 || Math.abs(dx)>.45) continue
        const halfWidth = (Math.abs(m[i])+Math.abs(m[i+8]))/2
        assert.ok(Math.abs(dx)-halfWidth>.08)
        sides.add(Math.sign(dx))
      }
    }
    assert.equal(sides.size,2)
  }
})

test('На изгибе реки пена плавно обходит камни без скачков в сторону', t => {
  mockCanvas(t)
  const {scene,stream} = landscape(new Battle(0))
  const foam = scene.children.find(o => o.isInstancedMesh)
  const m = foam.instanceMatrix.array
  stream(0)
  const previous = m.slice()
  for (let frame=1; frame<=1320; frame++) {
    stream(frame/60)
    for (let i=0; i<m.length; i+=16) {
      const z = m[i+14]
      if (z < -10.1 || z > -1.9) continue
      const sideways = Math.abs(m[i+12]-previous[i+12])
      assert.ok(sideways<.1, `jump of ${sideways} at z=${z}`)
    }
    previous.set(m)
  }
})

for(const classic of [false,true])test(`В Долине Аргуна ноги идут по настилу и обоим съездам с моста, ${classic?'Классика':'Кино'}`, t => {
  mockCanvas(t)
  const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
  const battle = new Battle(0)
  const {scene, groundY, bridges} = landscape(battle,classic)
  assert.deepEqual(bridges.map(a=>a.material),['wood'])
  const surfaces = scene.children.filter(o => o.isMesh && !o.isInstancedMesh)
  const path = battle.roads[0]
  for(const side of [-.61,-.24,-.08,.31,.48,.61]){
    for(let s=4.83;s<9.01;s+=.064){
      const {x,z} = path.at(s,side)
      const target = groundY(x,z)
      ray.ray.origin.set(x,1,z)
      const [hit] = ray.intersectObjects(surfaces,false)
      assert.ok(Math.abs(hit.point.y-target)<.03,
        `s=${s}, side=${side}, walk=${target}, surface=${hit.point.y}`)
    }
  }
})

test('Уступы скал в долине не перекрывают течение Аргуна', t=>{
  mockCanvas(t)
  const ray=new Raycaster(new Vector3(0,20,0),new Vector3(0,-1,0),0,20.67)
  const b=new Battle(0)
  const crags=landscape(b).scene.getObjectByName('crags')
  const river=route(b.map.river)
  for(let s=0;s<river.length;s+=.145){
    const {x,z}=river.at(s)
    if(z< -22 || z>16)continue
    for(const u of [-.32,0,.32]) {
      ray.ray.origin.set(x+u,20,z)
      assert.equal(ray.intersectObject(crags).length,0,`русло ${x+u}, ${z}`)
    }
  }
})

test('В классических главах двор реагирует на бой без смены света и материалов гор', t=>{
  mockCanvas(t)
  for(const index of maps.keys()) {
    const b=new Battle(index)
    const {scene, setDusk, setDetail, yard}=landscape(b,true)
    assert.equal(setDusk,undefined)
    assert.equal(setDetail,undefined)
    assert.ok(yard)
    assert.ok(scene.getObjectByName('potter'))
    assert.equal(!!scene.getObjectByName('water-carrier'),index===0)
    for(const name of ['rapids','grass','crags','boughs','road-lanterns'])assert.equal(scene.getObjectByName(name),undefined)
    scene.traverse(o=>assert.equal(o.geometry?.attributes.strata,undefined))
    const [x,z]=b.map.village
    const camera=new PerspectiveCamera(34,420/870,.2,160)
    const v=Object.assign(Object.create(View.prototype),{camera,b,scene:{fog:{}},vertical:true,
      distance:68.5,center:new Vector3(x,0,z),hud:{classList:{toggle(){}}}})
    const terrain=scene.children.find(o=>o.material?.map)
    for (const zoom of [1.8,2.4,3.8]) {
      v.zoom=zoom
      v.move()
      for (const [dx,y,dz] of [[-.44,.48,1.7],[1.65,1.56,.73],[-1,.87,2.34]]) {
        const target=new Vector3(x+dx*Math.sign(x),y,z+dz).sub(camera.position)
        const ray=new Raycaster(camera.position,target.clone().normalize(),0,target.length())
        assert.equal(ray.intersectObject(terrain).length,0,`Склон закрыл аул, глава ${index+1}, масштаб ${zoom}`)
      }
    }
  }
})

for(const index of [0,1])test(`Кроны и трава возвращаются при смене качества без пересоздания карты, глава ${index+1}`, t=>{
  mockCanvas(t)
  const {scene,setDetail}=landscape(new Battle(index))
  const draws=()=>{
    let sum=0
    scene.traverse(o=>{
      if(!o.isMesh)return
      const g=o.geometry
      sum+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3*(o.count??1)
    })
    return sum
  }
  const grass=scene.getObjectByName('grass')
  const positions=grass.instanceMatrix.array
  const before=positions.slice(),total=draws()
  setDetail(true)
  const light=draws()
  assert.ok(light<total*.86)
  assert.ok(grass.count>0 && grass.count<grass.instanceMatrix.count)
  setDetail(true)
  assert.equal(draws(),light)
  setDetail(false)
  assert.equal(grass.count,grass.instanceMatrix.count)
  assert.equal(draws(),total)
  assert.deepEqual(positions,before)
})

for(const index of [0,1])test(`Фонари на мостах и вдоль дороги освещают землю к сумеркам, глава ${index+1}`, t=>{
  mockCanvas(t)
  const {scene,lamps}=landscape(new Battle(index))
  const glass=scene.getObjectByName('road-lanterns')
  assert.equal(glass.count,index===1?12:7)
  assert.equal(lamps.bridge.length,index===1?4:2)
  assert.equal(glass.material.emissiveIntensity,0)
  const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'}
  lamps.illuminate(shader)
  const {lampField,lampPower}=shader.uniforms
  const {width,height,data}=lampField.value.image
  const matrix=new Matrix4()
  for(let i=0;i<glass.count;i++){
    glass.getMatrixAt(i,matrix)
    const p=new Vector3().setFromMatrixPosition(matrix)
    if(i<lamps.bridge.length)assert.ok(lamps.bridge[i].distanceTo(p)<1e-5)
    const u=Math.floor((p.x/40+.5)*width),v=Math.floor((p.z/40+.5)*height)
    assert.ok(data[v*width+u]>240)
  }
  assert.equal(data[0],0)
  assert.equal(data.at(-1),0)
  lamps.setDusk(1,12)
  assert.ok(lampPower.value>.95 && glass.material.emissiveIntensity>4)
  lamps.setDusk(0,12)
  assert.equal(lampPower.value,0)
  assert.equal(glass.material.emissiveIntensity,0)
  const cloth=lamps.tint(glass.material)
  assert.notEqual(cloth,glass.material)
  assert.equal(lamps.tint(glass.material),cloth)
  let freed=0
  cloth.addEventListener('dispose',()=>freed++)
  lamps.dispose()
  assert.equal(freed,1)
  assert.equal(lamps.palette.size,0)
})

test('След в воде поворачивает по течению и исчезает на мосту и на берегу', t=>{
  mockCanvas(t)
  const b=new Battle(1)
  const {wake,waterY,riverX,heroY,groundY}=landscape(b)
  const position=new Vector3()
  const allies=[{root:{position}}]
  const z=.5, x=riverX(z)
  position.set(x,heroY(x,z),z)
  assert.ok(waterY-position.y>.28 && waterY-position.y<.4)
  wake.update(allies,b.hero)
  assert.equal(wake.count.value,1)
  const wake0=wake.trails.value[0]
  assert.equal(wake0.x,x)
  assert.equal(wake0.y,z)
  assert.ok(wake0.w>0)
  const flow=(riverX(z+.16)-riverX(z-.16))/.32
  assert.ok(Math.abs(wake0.z/wake0.w-flow)<.001)
  b.hero.speed=5.2
  b.hero.yaw=Math.PI/2
  wake.update(allies,b.hero)
  assert.ok(wake0.z<0 && wake0.w>0)
  const bridge=b.roads[0].at(6.6)
  position.set(bridge.x,heroY(bridge.x,bridge.z),bridge.z)
  assert.equal(position.y,groundY(bridge.x,bridge.z))
  wake.update(allies,b.hero)
  assert.equal(wake.count.value,0)
  position.set(x+2,heroY(x+2,z),z)
  wake.update(allies,b.hero)
  assert.equal(wake.count.value,0)
})

test('У брода пена огибает все пять свай, у центральных расходится на два потока',t=>{
  mockCanvas(t)
  const {scene,stream}=landscape(new Battle(1))
  const foam=scene.children.find(o=>o.isInstancedMesh)
  const posts=[
    [-10.943,6.680],[-9.820,6.322],[-8.815,5.924],
    [-10.535,4.454],[-9.514,4.050],
  ]
  const sides=posts.map(()=>new Set())
  const m=foam.instanceMatrix.array
  for(let frame=0;frame<220;frame++){
    stream(frame/10)
    for(let i=0;i<m.length;i+=16){
      if(m[i+14]<3.9||m[i+14]>6.8)continue
      for(const [j,[x,z]] of posts.entries()){
        const dx=m[i+12]-x, dz=m[i+14]-z
        if(Math.abs(dz)>.1||Math.abs(dx)>.55)continue
        const halfWidth=(Math.abs(m[i])+Math.abs(m[i+8]))/2
        assert.ok(Math.abs(dx)-halfWidth>.08,`post ${j}, frame ${frame}`)
        sides[j].add(Math.sign(dx))
      }
    }
  }
  assert.deepEqual(sides.map(s=>s.size),[1,2,1,1,2])
})

test('У водопада вода и брызги идут в такт реке, а след в заводи разворачивается к устью',t=>{
  mockCanvas(t)
  const b=new Battle(1)
  const {scene,falls,stream,waterY,heroY,wake,bridges}=landscape(b)
  const curtain=scene.getObjectByName('falls')
  const spray=scene.getObjectByName('spindrift')
  const pool=scene.getObjectByName('plunge-pool')
  const clock=curtain.material.uniforms.seconds
  for(const water of [curtain,pool,scene.getObjectByName('rapids')]){
    const {index,attributes}=water.geometry
    assert.ok(index.count>4*attributes.position.count,water.name)
    assert.ok(index.array.every(i=>i<attributes.position.count),water.name)
  }
  assert.equal(spray.material.uniforms.seconds,clock)
  const {geometry:g}=spray
  assert.ok(g.isInstancedBufferGeometry&&g.instanceCount>0)
  for(const key of ['source','jet','identity']){
    assert.equal(g.attributes[key].count,g.instanceCount)
    assert.ok(g.attributes[key].array.every(Number.isFinite))
  }
  for(const layer of [pool,scene.getObjectByName('rapids')]){
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    layer.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.riverTime,clock)
    assert.equal(shader.uniforms.trails,wake.trails)
  }
  stream(1.25)
  assert.equal(clock.value,1.25)
  assert.equal(falls.y,waterY)
  const position=new Vector3()
  for(const [x,z] of [[-2,-7.2],[-5.7,-8]]){
    position.set(x,heroY(x,z),z)
    assert.ok(position.y<waterY)
    wake.update([{root:{position}}],b.hero)
    assert.equal(wake.count.value,1)
    const trail=wake.trails.value[0]
    if(x===-2)assert.ok(trail.w>.5)
    else assert.ok(trail.z<-.5)
  }
  assert.deepEqual(bridges.map(a=>a.material),['stone','wood'])
  for(const [i,{from,to}] of bridges.entries()){
    const {x,z}=b.roads[i].at((from+to)/2)
    position.set(x,heroY(x,z),z)
    wake.update([{root:{position}}],b.hero)
    assert.equal(wake.count.value,0)
  }
})

test('Скалы не прячут героя на доступном берегу, ветви не закрывают начальный кадр',t=>{
  mockCanvas(t)
  const {scene,heroY,woodland}=landscape(new Battle(1))
  const cliff=scene.getObjectByName('crags')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(let x=-8;x<=7;x+=.25)for(const z of [-8,-7.5,-7]){
    ray.ray.origin.set(x,14,z)
    const [hit]=ray.intersectObject(cliff,false)
    if(hit)assert.ok(hit.point.y<heroY(x,z)+1.3,`rock at ${x}, ${z}`)
  }
  for(const {x,z,h} of woodland){
    if(z<8)continue
    for(const [cx,cz] of [[-11.31,11.76],[-10.81,13.12],[-9.24,10.74]]){
      assert.ok(Math.hypot(x-cx,z-cz)>.28*h+.38,`tree at ${x}, ${z}`)
    }
  }
})

for(const classic of [false,true])test(`На Рубеже высота обоих мостов совпадает с досками и камнем на двух полосах, ${classic?'Классика':'Кино'}`,t=>{
  mockCanvas(t)
  const b=new Battle(2)
  const land=landscape(b,classic)
  assert.deepEqual(land.bridges.map(b=>b.material),['stone','wood'])
  const surfaces=classic?land.scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh)
    :['arch','timber','joinery','track'].map(k=>land.scene.getObjectByName(k))
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function check(){
    for(const [k,{from,to}] of land.bridges.entries()){
      for(const side of [-.31,.31])for(const s of [from-.17,from+.04,(from+to)/2,to-.04,to+.17]){
        const {x,z}=b.roads[k].at(s,side)
        const y=land.groundY(x,z)
        assert.equal(land.heroY(x,z),y)
        ray.ray.origin.set(x,1,z)
        const [hit]=ray.intersectObjects(surfaces,false)
        assert.ok(hit&&Math.abs(hit.point.y-y)<.03,`road ${k} at ${s}, offset ${side}`)
      }
    }
  }
  check()
  const {from,to}=land.bridges[1],s=(from+to)/2
  // Both ends carry the high cable. The hanging section clears the deck.
  const [a,c]=[from+.129,to-.129].map(d=>b.roads[1].at(d,1.04))
  const height=t=>{
    ray.ray.origin.set(a.x+(c.x-a.x)*t,2,a.z+(c.z-a.z)*t)
    return ray.intersectObjects(surfaces,false)[0].point.y
  }
  assert.ok(height(0)>1.3&&height(1)>1.3)
  const centre=height(.5)
  assert.ok(centre>.6&&centre<.8)
  if(classic)return
  const rider={...b.roads[1].at(s,.31),path:1,kind:'cavalry'}
  const {x,z}=rider
  const {crossing}=land
  crossing.update(b,0)
  crossing.hoof(s)
  assert.ok(crossing.update(b,.06))
  assert.ok(land.groundY(x,z)<.14)
  b.enemies.push(rider)
  crossing.update(b,1)
  assert.ok(land.groundY(x,z)<.12)
  check()
  const positions=surfaces[1].geometry.attributes.position
  const stamp=positions.version
  assert.ok(!crossing.update(b,1))
  assert.equal(positions.version,stamp)
  assert.ok(positions.updateRanges[0].count<positions.array.length)
  crossing.update(new Battle(2),0)
  assert.equal(land.groundY(x,z),.15)
})

test('Уступ над Обходом можно выбрать и найти героя на нём после поворота поля',t=>{
  mockCanvas(t)
  const b=new Battle(2),land=landscape(b)
  const x=13.96,z=5.28,y=land.heroY(x,z)
  assert.ok(y>1.72)
  const cameras=[]
  Object.assign(b.hero,{x,z})
  for(const [w,h] of [[1280,800],[390,844]]){
    const v=Object.assign(Object.create(View.prototype),{
      b,land,w,h,vertical:h>w,painted:true,zoom:2.55,distance:h>w?75:40.5,
      center:new Vector3(-7,0,-3),camera:new PerspectiveCamera(34,w/h,.2,240),
      scene:{fog:{}},hud:{classList:{toggle(){}}},
    })
    v.move()
    v.findHero()
    const [u,r]=v.screen(x,y+1,z)
    assert.ok(Math.hypot(u-w/2,r-h/2)<.01)
    assert.equal(v.zoom,2.55)
    for(const zoom of [1,2.55,3.8]){
      v.zoom=zoom
      v.move()
      const a=v.mapPoint(...v.screen(x,y-.02,z))
      assert.ok(Math.hypot(a.x-x,a.z-z)<.004)
      cameras.push(v.camera.position.clone())
    }
  }
  const ray=new Raycaster()
  for(const eye of cameras){
    ray.set(eye,new Vector3(x,y-.02,z).sub(eye).normalize())
    const [hit]=ray.intersectObject(land.scene.getObjectByName('crags'),false)
    assert.ok(Math.abs(hit.point.y-y+.02)<.002)
  }
})

test('Семь огней загораются по одному. Вода, флаги и звук следуют за временем карты',t=>{
  mockCanvas(t)
  const b=new Battle(2),{scene,signals,stream}=landscape(b)
  const u=scene.getObjectByName('signal-fire').material.uniforms
  assert.equal(watch.length,b.map.waves.length)
  const active=()=>Array.from(u.power.value).filter(k=>k===1).length
  for(let i=0;i<watch.length;i++){
    signals.update(i,i*12,i?0:Infinity)
    assert.equal(active(),Math.max(1,i))
    signals.update(i,i*12+1,1)
    assert.equal(active(),i+1)
  }
  signals.update(0,0,Infinity)
  assert.equal(active(),1)
  const [x,z,y]=watch[0]
  const camera=new PerspectiveCamera()
  camera.position.set(x-1,y,z+1)
  camera.updateMatrixWorld()
  const close=signals.listen(camera)
  assert.ok(close.pan>.4&&close.level>.3)
  camera.position.z+=30
  camera.updateMatrixWorld()
  assert.ok(signals.listen(camera).level<close.level*.15)
  const floes=scene.getObjectByName('drift').instanceMatrix
  const flags=scene.getObjectByName('standards').geometry.attributes.position
  stream(5)
  const saved=[floes.version,flags.version]
  stream(5)
  assert.deepEqual([floes.version,flags.version],saved)
  stream(6)
  assert.deepEqual([floes.version,flags.version],saved.map(n=>n+1))
  assert.ok(flags.array.every(Number.isFinite))
  assert.ok(floes.array.every(Number.isFinite))
})
