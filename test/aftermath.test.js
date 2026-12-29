import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Vector3} from 'three'
import {Aftermath} from '../src/aftermath.js'
import {strike} from '../src/argun/ballistics.js'
import {spentLife,Volley} from '../src/argun/volley.js'
import {route} from '../src/battle.js'
import {createUnit} from '../src/units.js'

const classic={land:{groundY:()=>.04},painted:false}
const arrow=(x,t)=>({kind:'archer',type:'impact',x,y:.67,z:0,t,from:new Vector3(3,4,2)})
const blast=(x,t,surface)=>({kind:'cannon',type:'blast',x,z:0,t,range:1.65,yaw:0,surface})
function pose(mesh,i=0){
  const matrix=new Matrix4()
  mesh.getMatrixAt(i,matrix)
  return matrix
}

test('В «Кино» стрела остаётся в точке приземления без второго древка или скачка при перемотке',()=>{
  const road=route([[0,-8],[0,0],[0,8]])
  const target={...road.at(8),progress:8,offset:0,kind:'infantry',id:1,path:0}
  const stage={b:{time:2,roads:[road],shots:[]},land:classic.land,models:new Map(),targetY:()=>.67}
  const hit=strike(stage,{target,from:new Vector3(-2,4,4),tower:{kind:'archer'},time:1.77})
  const marks=new Aftermath(),volley=new Volley()
  marks.hit(hit)
  function sample(age){
    stage.fx=[hit]
    volley.update(stage,hit.t+age)
    marks.update(stage,hit.t+age)
    assert.equal(volley.darts.count+marks.arrows.count,age<0?0:1)
  }
  sample(-.01)
  sample(spentLife-.001)
  const stopped=pose(volley.darts)
  sample(spentLife+.001)
  assert.deepEqual(pose(marks.arrows),stopped)
  sample(120)
  assert.deepEqual(pose(marks.arrows),stopped)
  sample(.45)
  assert.equal(marks.arrows.count,0)
  // Classic's short canvas flash can expire before switching back to cinema.
  stage.painted=false
  stage.fx=[]
  marks.update(stage,hit.t+.6)
  assert.equal(marks.arrows.count,1)
  stage.painted=true
  marks.update(stage,hit.t+.7)
  assert.equal(marks.arrows.count,1)
  sample(-.01)
})

test('При смене стиля след ядра и наклон стрелы учитывают материал нового настила',()=>{
  const marks=new Aftermath()
  const stage={b:{index:2},painted:false,land:{groundY:()=>.15}}
  marks.hit({...arrow(2,1),target:{path:0}})
  marks.hit(blast(3,1,'earth'))
  marks.update(stage,5)
  assert.equal(marks.craters.count,0)
  assert.equal(marks.gouges.count,1)
  assert.ok(pose(marks.arrows).elements[13]<.15)
  stage.painted=true
  stage.land={groundY:x=>x>2?.04:.15,bridges:[{material:'stone'}]}
  marks.update(stage,5)
  assert.equal(marks.craters.count,1)
  assert.equal(marks.gouges.count,0)
  assert.ok(pose(marks.arrows).elements[13]>.15)
  assert.ok(Math.abs(pose(marks.arrows).elements[9])<.05)
})

test('Щит на дороге появляется только после падения гвардейца и совпадает со щитом в его руке',()=>{
  const marks=new Aftermath()
  const person={kind:'guard',id:1,x:1,z:2,yaw:0,offset:0}
  marks.drop({...person,kind:'infantry'},1)
  marks.drop({...person,kind:'officer'},1)
  marks.hit({...arrow(2,1),kind:'rifle'})
  marks.hit({...arrow(2,1),kind:'hero'})
  assert.equal(marks.history.length,0)
  marks.drop(person,2,{x:2,z:5,yaw:0})
  marks.update(classic,2.67)
  assert.equal(marks.shields.count,0)
  marks.update(classic,3)
  assert.equal(marks.shields.count,1)
  assert.equal(marks.shields.geometry,createUnit('guard').shield.geometry)
  const m=pose(marks.shields)
  assert.ok(new Vector3(0,0,1).transformDirection(m).y>.9)
  assert.ok(Math.abs(m.elements[14]-5.24)<.001)
})

test('Ядро оставляет воронку на земле, а на мостах щербину, которая опускается вместе с досками',()=>{
  const marks=new Aftermath()
  let dip=0
  const stage={land:{groundY:x=>x<0?.04:.15-dip}}
  marks.hit(blast(-2,1,'earth'))
  marks.hit(blast(2,2,'wood'))
  marks.hit(blast(4,3,'stone'))
  marks.update(stage,.99)
  assert.equal(marks.craters.count+marks.gouges.count,0)
  marks.update(stage,2.5)
  assert.equal(marks.craters.count,1)
  assert.equal(marks.gouges.count,1)
  const y=pose(marks.gouges).elements[13]
  dip=.055
  marks.update(stage,2.6)
  assert.ok(Math.abs(pose(marks.gouges).elements[13]-y+dip)<1e-6)
  marks.update(stage,45)
  assert.equal(marks.craters.count,1)
  assert.equal(marks.gouges.count,2)
  marks.hit(blast(6,46))
  marks.update(stage,47)
  assert.equal(marks.gouges.count,3)
})

test('При перемотке более позднее попадание не закрывает раннее, а между волнами следы редеют',()=>{
  const marks=new Aftermath()
  marks.hit(blast(0,2,'earth'))
  marks.hit(blast(.1,4,'earth'))
  for(let i=0;i<5;i++)marks.hit(arrow(i,6+i))
  marks.update(classic,60)
  assert.equal(marks.craters.count,1)
  assert.equal(marks.arrows.count,5)
  assert.ok(pose(marks.craters).elements[12]>.09)
  marks.update(classic,3)
  assert.equal(marks.arrows.count,0)
  assert.equal(pose(marks.craters).elements[12],0)
  marks.wave(60)
  marks.update(classic,61)
  assert.equal(marks.arrows.count+marks.craters.count,3)
  marks.wave(80)
  marks.update(classic,81)
  assert.ok(marks.children.every(mesh=>!mesh.visible))
})

test('Плотный залп ограничен, на слабом устройстве объектов меньше, при перезапуске дорога чиста',()=>{
  const marks=new Aftermath()
  for(let i=0;i<300;i++)marks.hit(arrow(i*.5,i*.05))
  assert.ok(marks.history.length<=128)
  marks.update(classic,20)
  const n=marks.arrows.count
  assert.ok(n>0&&n<=16)
  marks.update({...classic,lowDetail:true},20)
  assert.equal(marks.arrows.count,n/2)
  marks.clear()
  assert.equal(marks.history.length,0)
  assert.ok(marks.children.every(mesh=>!mesh.visible&&!mesh.count))
})
