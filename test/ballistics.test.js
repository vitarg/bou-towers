import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import {Vector3,Vector4} from 'three'
import {maps,units} from '../src/campaign.js'
import {route} from '../src/battle.js'
import {createUnit} from '../src/units.js'
import {createTower} from '../src/towers.js'
import {contact,footing,rise,spentArrow,strike,train} from '../src/argun/ballistics.js'
import {flight,Volley} from '../src/argun/volley.js'
import {flashes} from '../src/stand/salvo.js'
import {atTick,makeRoom,lanePoint} from '../src/argun/columns.js'

const floor=(x,z)=>.16+.1*z
const road=route([[0,-10],[0,0],[0,10]])

function arrow(surface='earth',rear=false){
  const guard=createUnit('guard')
  guard.animate(1,1.08)
  guard.root.position.y=floor(0,0)
  const target={...road.at(10),kind:'guard',progress:10,path:0,offset:0,id:1}
  const land={groundY:floor,bridges:[{from:6,to:14,material:surface}]}
  const view={land,b:{roads:[road],time:1},models:new Map([[target,guard]]),targetY:()=>.79}
  const from=new Vector3(0,4,rear?-5:5)
  const hit=strike(view,{from,target,time:.77,tower:{kind:'archer'}})
  return {hit,land,guard}
}

test('Стрела встречает выступ щита спереди, с тыла попадает в доспех',()=>{
  const {hit,guard,land}=arrow()
  const boss=guard.shield.localToWorld(new Vector3(0,0,.11))
  assert.ok(boss.distanceTo(hit)<.025)
  assert.ok(hit.arrow.glance)
  const face=new Vector3().setFromMatrixColumn(guard.shield.matrixWorld,2)
  face.y=0
  assert.ok(hit.arrow.incoming.dot(face)<0&&hit.arrow.final.dot(face)>0)
  const tip=new Vector3(),axis=new Vector3()
  spentArrow(tip,axis,hit,0,land)
  assert.deepEqual(tip.toArray(),[hit.x,hit.y,hit.z])
  spentArrow(tip,axis,hit,hit.arrow.air,land)
  assert.ok(tip.distanceTo(hit.arrow.end)<1e-8)
  spentArrow(tip,axis,hit,1.5,land)
  assert.ok(tip.y<floor(tip.x,tip.z)&&axis.y<-.3)
  const rear=arrow('earth',true).hit
  assert.ok(!rear.arrow.glance)
  assert.equal(rear.y,.79)
  assert.ok(rear.arrow.air<hit.arrow.air)
})

test('Оба лучника направляют стрелу с тетивы по касательной к полёту',()=>{
  const tower=createTower('archer',true)
  const pad={x:1.04,z:4.15,tower:{kind:'archer',yaw:0}}
  tower.root.position.set(pad.x,.259,pad.z)
  const {hit,guard,land}=arrow()
  const target=hit.target
  const view={land,models:new Map([[target,guard]]),targetY:()=>.79}
  const {pitch,yaw,range}=train(tower,{pads:[pad]},pad,1,target,view.models)
  const starts=[]
  for(const shots of [1,2]){
    tower.animate(1,yaw,0,shots,null,pitch,range)
    const bow=tower.crew[shots%2].root.getObjectByName('arrow')
    const tip=bow.getWorldPosition(new Vector3())
    const aim=bow.getWorldDirection(new Vector3())
    tower.animate(1,yaw,1,shots,null,pitch,range)
    assert.equal(bow.visible,false)
    const from=tower.muzzle.getWorldPosition(new Vector3())
    assert.ok(tip.distanceTo(from)<1e-8)
    const shot={from,pitch,target,tower:pad.tower}
    const mark=contact(new Vector3(),new Vector3(),view,shot,target)
    const h=rise(shot,mark)
    const next=flight(new Vector3(),from,mark,mark.y,.00001,h)
    assert.ok(next.sub(from).normalize().angleTo(aim)<.0001)
    starts.push(tip)
  }
  assert.ok(starts[0].distanceTo(starts[1])>.4)
})

test('У помоста есть границы, на камне стрела ложится, а в доску вонзается',()=>{
  for(const material of ['wood','stone']){
    const {hit,land}=arrow(material)
    for(const s of [6,14])assert.equal(footing(land,0,s),material)
    for(const s of [5.99,14.01])assert.equal(footing(land,0,s),'earth')
    assert.equal(footing(land,1,7),'earth')
    const tip=new Vector3(),axis=new Vector3()
    spentArrow(tip,axis,hit,1.5,land)
    if(material==='stone'){
      assert.ok(tip.y>floor(tip.x,tip.z)&&Math.abs(axis.y)<.06)
    }else assert.ok(tip.y<floor(tip.x,tip.z)&&axis.y<-.3)
  }
})

test('При обгоне конница расходится с пехотой, попадание следует за видимой целью',()=>{
  const rank=['infantry','cavalry','infantry'].map((kind,i)=>({
    kind,id:i,path:0,pace:1,offset:[-.31,-.19,.31][i],
  }))
  const models=new Map(rank.map(p=>[p,{road,pose:{}}]))
  const view={land:{groundY:floor},b:{time:2},models}
  for(let k=0;k<=120;k++){
    const t=k/30
    for(const p of rank){
      p.progress=10+(t-2)*(p.kind==='cavalry'?2.18:1.25)
      road.at(p.progress,p.offset,p)
    }
    const before=structuredClone(rank)
    makeRoom(rank,models,1/30)
    assert.deepEqual(rank,before)
    const [left,horse,right]=rank.map(p=>atTick(p,models))
    for(const at of [left,horse,right])assert.ok(Math.abs(at.x)<=.71)
    if(k===60){
      assert.ok(horse.x-left.x>.58&&right.x-horse.x>.58)
      const target=rank[1]
      const hit=strike(view,{from:new Vector3(3,3,8),splash:1.65,target,tower:{kind:'cannon'}})
      assert.ok(Math.abs(hit.x-horse.x)<1e-8)
      assert.notEqual(hit.x,target.x)
      assert.equal(hit.y,floor(hit.x,hit.z)+.14)
    }
  }
})

test('Угол ствола совпадает с касательной полёта и растёт за соседней башней',()=>{
  const pad={x:0,z:0,tower:{yaw:0,kind:'cannon'}}
  const target=new Vector3(0,.14,7)
  const gun=createTower('cannon')
  gun.root.position.y=.259
  const b={pads:[pad]}
  const pitch=()=>train({},b,pad,0,target).pitch
  const clear=pitch()
  b.pads.push({x:0,z:3,tower:{kind:'archer'}})
  const theta=pitch()
  assert.ok(theta>clear)
  gun.animate(0,0,1,1,null,theta)
  const from=gun.muzzle.getWorldPosition(new Vector3())
  const h=rise({from,pitch:theta,splash:1.65},target)
  const at=t=>flight(new Vector3(),from,target,target.y,t,h)
  assert.ok(at((4.28-from.z)/(7-from.z)).y>=4.33)
  b.pads[1].tower.level=1
  assert.ok(pitch()>theta)
  const p=at(.00001)
  assert.ok(Math.abs((p.y-from.y)/(p.z-from.z)-Math.tan(theta))<.0001)
  assert.deepEqual(at(1),target)
})

test('Все четыре копыта касаются земли в те же моменты при редких кадрах и на паузе не стучат',()=>{
  function steps(hz){
    const rider=createUnit('cavalry',17)
    const prints=[]
    for(let i=0;i<=hz;i++){
      const time=i/hz
      const contact=(x,z,age)=>prints.push([+(time-age).toFixed(6),x,z])
      rider.animate(time,2.39,0,0,contact)
      rider.animate(time,2.39,0,0,contact)
      assert.ok(prints.length<=4)
    }
    rider.animate(1.7,2.39,0,1,()=>assert.fail('Упавший всадник не скачет'))
    return prints.sort(([a],[b])=>a-b)
  }
  const exact=steps(60)
  assert.equal(exact.length,4)
  assert.equal(new Set(exact.map(([,x,z])=>[x,z].join())).size,4)
  assert.deepEqual(steps(4),exact)
})

test('С моста не летит сухая пыль, дождь и снег дают брызги от копыт',()=>{
  const volley=new Volley()
  const contact={type:'hoof',x:1,y:.14,z:-1,t:2,yaw:1.45,speed:2.18,surface:'wood'}
  const view={options:{},b:{shots:[]},fx:[contact]}
  const count=weather=>{
    view.options.weather=weather
    volley.update(view,2.12)
    return volley.haze.geometry.instanceCount
  }
  assert.equal(count(0),0)
  assert.ok(count(1)>2&&count(2)>2)
  contact.surface='earth'
  assert.ok(count(0)>0)
  volley.update(view,3.8)
  assert.ok(!volley.haze.visible)
})

test('При плотном залпе осколки и дым помещаются в свои буферы, вспышки выбираются по силе',()=>{
  const volley=new Volley(),{bits,haze}=volley
  const fx=Array.from({length:24},(_,i)=>({type:'blast',t:1,x:i,y:.3,z:0,range:1.65,surface:'wood'}))
  const view={land:{heroY:floor},b:{shots:[]},fx}
  volley.update(view,1.06)
  assert.equal(bits.count,bits.instanceMatrix.count)
  assert.equal(haze.geometry.instanceCount,haze.geometry.attributes.origin.count)
  assert.ok(bits.instanceMatrix.array.every(Number.isFinite))
  const paused=bits.instanceMatrix.array.slice()
  volley.update(view,1.06)
  assert.deepEqual(bits.instanceMatrix.array,paused)
  const most=bits.count
  view.fx=fx.slice(0,2)
  volley.update(view,1.06)
  const few=bits.count
  view.lowDetail=true
  volley.update(view,1.06)
  assert.ok(most>few&&few>bits.count&&bits.count>0)
  const lights=[new Vector4(),new Vector4()]
  const rifle={type:'fire',kind:'rifle',t:1.06,x:79,y:2,z:5}
  assert.equal(flashes(lights,[fx[0],rifle,rifle],1.06),2)
  assert.equal(lights[0].x,0)
  assert.equal(lights[1].x,79)
  volley.update(view,3)
  assert.equal(bits.count,0)
  assert.equal(haze.geometry.instanceCount,0)
})

test('На каждом повороте обе стороны строя движутся вперёд без рывков',()=>{
  for(const map of maps)for(const path of map.paths){
    const road=route(path)
    for(const lane of [-.715,.715]){
      let last=lanePoint(road,0,lane)
      for(let s=.02;s<road.length;s+=.02){
        const p=lanePoint(road,s,lane)
        const forward=(p.x-last.x)*Math.sin(p.yaw)+(p.z-last.z)*Math.cos(p.yaw)
        assert.ok(forward>.006)
        assert.ok(Math.cos(p.yaw-last.yaw)>.999)
        last=p
      }
    }
  }
})

test('Два отряда выходят рядом и оставляют место герою на дороге',()=>{
  const column=['guard','infantry'].map((kind,id)=>({kind,path:0,pace:1,id,offset:.31}))
  const models=new Map(column.map(p=>[p,{road,pose:{}}]))
  const hero=road.at(4,.59)
  for(let i=0;i<=150;i++){
    for(const p of column){
      p.progress=units[p.kind].speed*i/30
      road.at(p.progress,p.offset,p)
    }
    makeRoom(column,models,1/30,hero)
    const [a,b]=column.map(p=>atTick(p,models))
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.39)
    for(const p of [a,b]){
      assert.ok(Math.hypot(p.x-hero.x,p.z-hero.z)>.42)
      assert.ok(Math.abs(p.x)<.72)
    }
  }
})
