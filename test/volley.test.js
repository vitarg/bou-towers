import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Vector3,Vector4,PerspectiveCamera} from 'three'
import {flashes} from '../src/stand/salvo.js'
import {Silhouettes,sheltered} from '../src/stand/silhouettes.js'
import {marchAngle,onMarch,pickSoldier} from '../src/stand/march.js'
import {flight,Volley} from '../src/argun/volley.js'
import {flash,smoke,soil,streak} from '../src/argun/powder.js'

test('Стрела выходит из башни и достигает цели с учётом высоты берега',()=>{
  const muzzle=new Vector3(3,3.54,2),enemy=new Vector3(6,.15,9)
  const p=new Vector3()
  for(const height of [.74,1.29]) for(const rise of [.45,1]){
    assert.deepEqual(flight(p,muzzle,enemy,height,0,rise),muzzle)
    assert.equal(flight(p,muzzle,enemy,height,.5,rise).y,(height+muzzle.y)*.5+rise)
    assert.deepEqual(flight(p,muzzle,enemy,height,1,rise),new Vector3(enemy.x,height,enemy.z))
  }
})

test('У выстрела одна поза на паузе, после рассеивания дыма в кадре нет частиц',()=>{
  const volley=new Volley()
  const from=new Vector3(-2,3.47,1),target={x:1,z:5}
  const shot={from,target,tower:{kind:'archer'},time:12,flight:.23}
  const view={
    b:{shots:[shot]},
    fx:[{type:'blast',t:12,range:1.65,x:2,y:.6,z:0}],
    position:subject=>subject, targetY:()=>.83,
  }
  const time=12.115,pose=new Matrix4()
  volley.update(view,time)
  assert.equal(volley.darts.count,1)
  volley.darts.getMatrixAt(0,pose)
  const front=new Vector3().setFromMatrixPosition(pose)
  const tip=flight(new Vector3(),from,target,.83,.5,.45)
  assert.ok(front.distanceTo(tip)<1e-5)
  const g=volley.haze.geometry
  const snapshot=()=>['origin','params','tip'].flatMap(key=>
    Array.from(g.attributes[key].array.slice(0,g.instanceCount*4)))
  const data=snapshot()
  assert.ok(g.instanceCount>16)
  assert.ok(data.every(Number.isFinite))
  volley.update(view,time)
  assert.deepEqual(snapshot(),data)
  view.b.shots.length=0
  volley.update(view,12.549)
  assert.equal(volley.darts.count,0)
  assert.ok(g.instanceCount>0)
  volley.update(view,13.2)
  assert.equal(g.instanceCount,0)
  assert.equal(view.fx.length,0)
  assert.ok(volley.children.every(o=>!o.visible))
})

test('Вспышка начинается у среза и сохраняет наклон ствола, когда дым уже отделился',()=>{
  const volley=new Volley(),g=volley.haze.geometry
  const {origin,tip}=g.attributes
  for(const kind of ['rifle','cannon','hero']){
    const f={type:'fire',kind,x:2,y:3,z:-1,yaw:Math.PI/2,pitch:-.5,t:0}
    const view={b:{shots:[]},fx:[f]}
    volley.update(view,.035)
    const at=i=>new Vector3().fromBufferAttribute(origin,i)
    const indices=Array.from({length:g.instanceCount},(_,i)=>i)
    const core=indices.find(i=>tip.getW(i)===flash)
    assert.ok(at(core).equals(f))
    const axis=new Vector3().fromBufferAttribute(tip,core)
    assert.ok(axis.distanceTo(new Vector3(Math.cos(.5),-Math.sin(.5),0))<1e-6)
    volley.update(view,.32)
    assert.ok(g.instanceCount>0)
    for(let i=0;i<g.instanceCount;i++){
      assert.equal(tip.getW(i),smoke)
      assert.ok(at(i).x>f.x)
    }
  }
})

test('На сухих досках сапоги не пылят, под дождём капли поднимаются и падают',()=>{
  const volley=new Volley(),g=volley.haze.geometry
  const {origin,tip}=g.attributes
  const contact={type:'step',t:1,x:0,y:.3,z:2,speed:1.6,yaw:0,surface:'wood'}
  const view={b:{shots:[]},fx:[contact],options:{weather:0}}
  volley.update(view,1.05)
  assert.equal(g.instanceCount,0)
  contact.surface='earth'
  volley.update(view,1.05)
  assert.equal(g.instanceCount,1)
  assert.equal(tip.getW(0),soil)
  view.lowDetail=true
  volley.update(view,1.05)
  assert.equal(g.instanceCount,0)
  view.lowDetail=false
  view.options.weather=1
  const directions=new Set()
  for(let i=1;i<=20;i++){
    volley.update(view,1+i/100)
    for(let j=0;j<g.instanceCount;j++)if(tip.getW(j)===streak){
      assert.ok(origin.getY(j)>=contact.y && tip.getY(j)>=contact.y)
      directions.add(Math.sign(tip.getY(j)-origin.getY(j)))
    }
  }
  assert.ok(directions.has(1)&&directions.has(-1))
  volley.update(view,1.31)
  assert.equal(g.instanceCount,0)
})

test('Строительная пыль поднимается за кладкой и осыпается при улучшении',()=>{
  const volley=new Volley(),g=volley.haze.geometry
  const {origin}=g.attributes
  const site={type:'dust',action:'build',deck:3.2,t:0,x:2,y:.3,z:-1}
  const view={b:{shots:[]},fx:[site]}
  const heights=t=>{
    volley.update(view,t)
    return Array.from({length:g.instanceCount},(_,i)=>origin.getY(i))
  }
  assert.ok(Math.max(...heights(.1))<1)
  assert.ok(Math.max(...heights(.47))>2.65)
  site.action='upgrade'
  site.y=3.7
  const start=heights(.1)
  assert.ok(Math.min(...start)>Math.max(...heights(.53)))
  assert.deepEqual(heights(.1),start)
  assert.deepEqual(heights(.8),[])
  view.fx=[{...site,y:.3,action:'sell'}]
  heights(.1)
  assert.ok(volley.bits.count>0)
  const stone=new Matrix4()
  volley.bits.getMatrixAt(0,stone)
  const high=stone.elements[13]
  heights(.26)
  volley.bits.getMatrixAt(0,stone)
  assert.ok(stone.elements[13]<high)
  heights(.4)
  assert.equal(volley.bits.count,0)
})

test('Орудийный огонь освещает место выстрела и разрыва только на время вспышки',()=>{
  const slots=[new Vector4(),new Vector4()]
  const shot={type:'fire',kind:'cannon',t:2,x:12,y:1,z:5}
  const hit={type:'blast',t:2.1,x:4,y:.64,z:2}
  const bow={...shot,kind:'archer'}
  assert.equal(flashes(slots,[shot,hit,bow],1),0)
  assert.equal(flashes(slots,[shot,hit,bow],2),1)
  assert.deepEqual(slots[0].toArray(),[12,1,5,.7])
  assert.equal(flashes(slots,[shot,hit,bow],2.1),2)
  assert.deepEqual(slots[0].toArray(),[4,.64,2,1])
  assert.ok(slots[1].w>0&&slots[1].w<.7)
  assert.equal(flashes(slots,[shot,hit,bow],2.7),0)
  assert.equal(flashes(slots,[shot,hit,hit,bow],2.1),slots.length)
})

test('В бою за башней виден силуэт, в фоторежиме и при свободном обзоре он исчезает',()=>{
  const p=new Vector3(3,.13,2),cam=new PerspectiveCamera()
  cam.position.set(3,10,12)
  const pad={id:0,x:3,z:4,tower:null}
  const pads=[pad]
  assert.ok(!sheltered(p,cam.position,pads))
  pad.tower={kind:'rifle'}
  assert.ok(sheltered(p,cam.position,pads))
  assert.ok(!sheltered(new Vector3(3,0,6),cam.position,pads))
  assert.ok(!sheltered(new Vector3(8,0,2),cam.position,pads))
  const uniforms={}
  const silhouettes=new Silhouettes(uniforms,pads)
  let calls=0
  const view={
    director:{active:false},camera:cam,b:{state:'active',pads},
    renderer:{setRenderTarget(){},render(){calls++}},
    models:new Map([[1,{root:{position:p,updateMatrixWorld(){}},meshes:[]}]]),
  }
  silhouettes.render(view,600,300,cam)
  assert.equal(calls,1)
  assert.equal(uniforms.concealed.value,1)
  assert.equal(silhouettes.mask.width,600)
  for(const settings of [{director:{active:true}},{director:{active:false},renderLevel:2},{renderLevel:0,models:new Map()}]){
    Object.assign(view,settings)
    silhouettes.render(view,600,300,cam)
    assert.equal(uniforms.concealed.value,0)
    assert.equal(calls,1)
  }
  silhouettes.dispose()
})

test('В ракурсе «В строю» камера находит всадника на мосту и слушается прямого выбора пехотинца',()=>{
  const foot={kind:'infantry',x:7,z:-4,path:0,progress:6}
  const rider={kind:'cavalry',x:11,z:7,path:1,progress:2}
  const v={
    b:{enemies:[foot,rider]},
    land:{bridges:[{from:4,to:8},{from:1,to:5}],groundY:()=>.15},
    position:p=>p,unit:()=>16,screen:(x,y,z)=>[x*16,z*16-y*12],
  }
  assert.equal(onMarch(v),rider)
  assert.equal(pickSoldier(v,112,-72),foot)
  assert.equal(pickSoldier(v,176,98),rider)
  assert.equal(pickSoldier(v,0,0),undefined)
  v.b.enemies=[]
  assert.equal(onMarch(v),undefined)
})

test('Всадник и пехотинец видны в три четверти, пока на пути камеры нет стены',()=>{
  const cost=()=>0
  const rider=marchAngle(-1.36,true,cost)
  const foot=marchAngle(-1.53,false,cost)
  assert.ok(rider<-.26&&rider>-.66)
  assert.ok(foot<-.65&&foot>-.98)
  const wall=a=>a>-.8?1.24:0
  const free=marchAngle(-1.36,true,wall)
  assert.ok(free<=-.8&&free> -1.34)
  assert.equal(marchAngle(1.36,true,cost),-rider)
})
