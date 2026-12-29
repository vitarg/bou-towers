import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Mesh,Raycaster,Scene,Vector3} from 'three'
import {Aftermath} from '../src/aftermath.js'
import {precipitation} from '../src/argun/seasons.js'
import {paint} from '../src/argun/surfaces.js'
import {Volley} from '../src/argun/volley.js'

function field(weather=0){
  return {
    aftermath:new Aftermath(),options:{weather},director:{},painted:true,
    land:{groundY:x=>x>3?.15:.04},b:{shots:[]},fx:[],
  }
}
const blast=(x,t,surface='earth')=>({kind:'cannon',type:'blast',x,z:0,t,range:1.65,surface})
const guard={kind:'guard',id:1,x:-2,z:2,yaw:0}
function pose(batch,i=0){
  const matrix=new Matrix4()
  batch.getMatrixAt(i,matrix)
  return matrix
}

test('Дождь набирает силу и во время тревоги, жители продолжают сборы только после отбоя',()=>{
  const v=field(),weather=v.aftermath.weather
  const alerts=[{start:6,end:12}]
  weather.update(v,0)
  v.options.weather=1
  weather.update(v,3)
  assert.ok(weather.rain(3)<.05)
  assert.ok(weather.rain(6)>.2)
  assert.equal(weather.rain(12),1)
  for(const time of [6,9,13.8])assert.equal(weather.shelter(time,alerts),1/3)
  assert.equal(weather.shelter(20,alerts),1)
  v.options.weather=0
  weather.update(v,20)
  assert.equal(weather.shelter(26,alerts),1/3)
  assert.equal(weather.shelter(30,alerts),0)
  assert.equal(weather.shelter(9,alerts),1/3)
})

test('До волны можно посмотреть сборы на фото, на паузе сразу виден укрытый двор',()=>{
  const v=field(),weather=v.aftermath.weather
  weather.update(v,0)
  v.director.previous={weather:0}
  v.options.weather=1
  weather.update(v,30)
  weather.update(v,34.5)
  assert.equal(weather.shelter(34.5,[]),.5)
  v.options.weather=0
  weather.update(v,35)
  assert.equal(weather.shelter(35,[]),5/9)
  assert.equal(weather.shelter(40,[]),0)
  v.director.previous=null
  weather.update(v,40)
  v.director.previous={weather:0}
  v.options.weather=1
  v.b.paused=true
  weather.update(v,41)
  assert.equal(weather.shelter(41,[]),1)
  assert.equal(weather.rain(41),1)
  assert.deepEqual(weather.changes,[{t:0,choice:0}])
})

test('Дождь вблизи ворот набирает силу, при смене ракурса капли снова рассеяны по долине',()=>{
  const scene=new Scene(),rain=precipitation(scene),v=field(1)
  const drops=scene.getObjectByName('precipitation'),yard=drops.material.uniforms.yard.value
  v.b.map={village:[13,-4]}
  v.canvas={height:720}
  v.director={composition:'yard',camera:{}}
  rain(v,.04,0)
  const first=drops.geometry.instanceCount
  assert.ok(first>0&&yard.x>0)
  v.b.map.village[0]=-13
  rain(v,1,0)
  assert.ok(drops.geometry.instanceCount>first*20&&yard.x<0)
  rain(v,0,1)
  assert.equal(yard.x,0)
  v.director.composition='field'
  rain(v,1,0)
  assert.equal(yard.x,0)
})

test('Дождь наполняет воронку, не заливает щербины на мостах и оставляет землю мокрой',()=>{
  const v=field(),marks=v.aftermath
  for(const [x,surface] of [[0,'earth'],[4,'wood'],[6,'stone']])marks.hit(blast(x,1,surface))
  marks.update(v,3)
  assert.equal(marks.pools.count,0)
  v.options.weather=1
  marks.update(v,3)
  marks.update(v,4)
  assert.equal(marks.pools.count,1)
  assert.equal(marks.gouges.count,2)
  const partial=pose(marks.pools)
  marks.update(v,7)
  const full=pose(marks.pools)
  assert.ok(full.determinant()>partial.determinant())
  assert.ok(full.elements[13]>partial.elements[13])
  v.options.weather=0
  marks.update(v,7)
  marks.hit(blast(2,7.5))
  marks.update(v,10)
  assert.equal(marks.pools.count,2)
  assert.ok(pose(marks.pools).determinant()<pose(marks.pools,1).determinant())
  const rain=precipitation(new Scene())
  v.canvas={height:600}
  rain(v,0,0)
  assert.ok(paint.wetness.value>0&&paint.wetness.value<1)
  marks.visible=false
  rain(v,0,0)
  assert.equal(paint.wetness.value,0)
  marks.visible=true
  marks.update(v,24)
  assert.equal(marks.wetness,0)
  assert.equal(marks.pools.count,1)
  marks.update(v,30)
  assert.equal(marks.pools.count,0)
})

test('Снег растёт на лицевой стороне брошенного щита, узор и выпуклая середина видны',()=>{
  const v=field(2),marks=v.aftermath
  marks.drop(guard,2)
  marks.update(v,2.67)
  assert.equal(marks.snowcaps.count,0)
  marks.update(v,5)
  const early=pose(marks.snowcaps)
  marks.update(v,10)
  const full=pose(marks.snowcaps),face=pose(marks.shields)
  assert.ok(full.determinant()>early.determinant())
  const shield=new Mesh(marks.shields.geometry,marks.shields.material)
  const cap=new Mesh(marks.snowcaps.geometry,marks.snowcaps.material)
  shield.matrixWorld.copy(face)
  cap.matrixWorld.copy(full)
  const normal=new Vector3(0,0,-1).transformDirection(face)
  const first=(x,y)=>new Raycaster(new Vector3(x,y,1).applyMatrix4(face),normal)
    .intersectObjects([shield,cap],false)[0].object
  assert.equal(first(-.12,-.15),cap)
  assert.equal(first(0,0),shield)
  assert.equal(first(0,.15),shield)
  v.options.weather=0
  marks.update(v,10)
  marks.update(v,14)
  assert.ok(pose(marks.snowcaps).determinant()<full.determinant())
  marks.update(v,21)
  assert.equal(marks.snowcaps.count,0)
  assert.equal(marks.shields.count,1)
})

test('Пауза, перемотка и временная погода для фото не меняют следы в бою',()=>{
  const v=field(1),marks=v.aftermath
  marks.hit(blast(0,0))
  marks.drop(guard,0)
  marks.update(v,1)
  const partial=pose(marks.pools)
  v.options.weather=0
  marks.update(v,4)
  marks.update(v,10)
  const live=pose(marks.pools),changes=structuredClone(marks.weather.changes)
  v.director.previous={weather:0}
  const replay={view:v,land:v.land}
  marks.update(replay,1)
  assert.deepEqual(pose(marks.pools),partial)
  marks.update(replay,1)
  assert.deepEqual(pose(marks.pools),partial)
  v.options.weather=2
  marks.update(replay,9)
  assert.equal(marks.pools.count,0)
  assert.equal(marks.snowcaps.count,1)
  v.options.weather=1
  marks.update(v,10)
  assert.equal(marks.snowcaps.count,0)
  assert.ok(pose(marks.pools).determinant()>live.determinant())
  v.options.weather=0
  v.director.previous=null
  marks.update(v,10)
  assert.deepEqual(pose(marks.pools),live)
  assert.deepEqual(marks.weather.changes,changes)
})

test('Комья летят только от удара копыта по сырой земле, в лёгкой графике их меньше',()=>{
  const v=field(1),volley=new Volley()
  const hoof={type:'hoof',x:1,y:.04,z:2,yaw:0,speed:2.1}
  v.aftermath.update(v,0)
  v.options.weather=0
  v.aftermath.update(v,5)
  function count(surface,t=6,age=.11){
    v.fx=[{...hoof,surface,t}]
    v.aftermath.update(v,t+age)
    volley.update(v,t+age)
    return volley.bits.count
  }
  for(const surface of ['stone','wood'])assert.equal(count(surface),0)
  const n=count('earth'),flying=pose(volley.bits)
  assert.ok(n>0&&flying.elements[13]>hoof.y&&flying.elements[14]<hoof.z)
  assert.equal(count('earth'),n)
  assert.deepEqual(pose(volley.bits),flying)
  v.lowDetail=true
  const few=count('earth')
  assert.ok(few>0&&few<n)
  assert.equal(count('earth',6,.7),0)
  assert.equal(count('earth',22),0)
  assert.ok(volley.haze.visible)
})

test('Брызги зависят от погоды в момент шага, при смене погоды для снимка бой остаётся сухим',()=>{
  const v=field(),volley=new Volley()
  const hoof={type:'hoof',x:1,y:.04,z:2,yaw:0,speed:2.1,surface:'earth',t:4}
  v.aftermath.update(v,0)
  v.options.weather=1
  v.aftermath.update(v,4.05)
  const replay={view:v,land:v.land,b:v.b,options:v.options}
  const sample=()=>{
    replay.fx=[hoof]
    v.aftermath.update(replay,4.12)
    volley.update(replay,4.12)
    return volley.bits.count
  }
  assert.equal(sample(),0)
  v.options.weather=0
  v.aftermath.update(v,4.05)
  v.director.previous={weather:0}
  v.options.weather=1
  assert.ok(sample()>0)
  hoof.surface='wood'
  assert.equal(sample(),0)
  hoof.surface='earth'
  v.options.weather=0
  assert.equal(sample(),0)
  assert.equal(v.aftermath.weather.changes.length,1)
})

test('В лёгкой графике вода и снег остаются только у видимых предметов, в классике их нет',()=>{
  const v=field(1),marks=v.aftermath
  for(let i=0;i<6;i++)marks.hit(blast(-i,0))
  for(let i=0;i<4;i++)marks.drop({...guard,x:-i},0)
  marks.update(v,4)
  v.options.weather=2
  marks.update(v,4)
  marks.update(v,12)
  assert.equal(marks.pools.count,6)
  assert.equal(marks.snowcaps.count,4)
  v.renderLevel=2
  marks.update(v,12)
  assert.equal(marks.pools.count,3)
  assert.equal(marks.pools.count,marks.craters.count)
  assert.equal(marks.snowcaps.count,2)
  assert.equal(marks.snowcaps.count,marks.shields.count)
  v.painted=false
  marks.update(v,12)
  assert.equal(marks.pools.count+marks.snowcaps.count,0)
})

test('Число записей о погоде ограничено, перезапуск очищает все следы',()=>{
  const v=field(),marks=v.aftermath
  for(let i=0;i<500;i++){
    v.options.weather=i%3
    marks.update(v,i)
  }
  assert.ok(marks.weather.changes.length<=96)
  marks.hit(blast(0,500))
  marks.update(v,510)
  assert.equal(marks.pools.count,1)
  marks.clear()
  assert.equal(marks.weather.changes.length,0)
  assert.equal(marks.wetness,0)
  assert.ok(marks.children.every(mesh=>!mesh.visible&&!mesh.count))
})
