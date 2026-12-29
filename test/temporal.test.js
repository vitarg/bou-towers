import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Temporal} from '../src/argun/temporal.js'
import {Gallery} from '../src/argun/gallery.js'
import {Aftermath} from '../src/aftermath.js'
import {Fragments} from '../src/argun/fragments.js'
import {Instances} from '../src/instances.js'

function setup(camera=new T.PerspectiveCamera(54,1.6,.12,240)){
  const u={beauty:{value:null},unproject:{value:new T.Matrix4()}}
  const temporal=new Temporal(u)
  camera.setViewOffset(1280,800,48,-24,1280,800)
  const opaque=[],draws=[]
  const view={b:{paused:false},options:{weather:0},renderLevel:0,sceneryTime:0,
    director:{phase:.2,active:false,photo:false},film:{temporal},
    renderer:{
      renderLists:{get:()=>({opaque})},
      setRenderTarget(){},
      render(scene){
        for(const m of scene.children){
          const {fromWorld,toWorld}=m.geometry.attributes
          for(let i=0;i<m.geometry.instanceCount;i++)draws.push([fromWorld.array[i*16+12],toWorld.array[i*16+12]])
        }
      },
    }}
  const film={view,pass(){}}
  function frame(dt=1/60,still=false,width=1280){
    draws.length=0
    view.sceneryTime+=dt
    camera.updateMatrixWorld()
    temporal.begin(view,camera,width,800,still)
    u.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    temporal.accumulate(film,camera)
    temporal.end(camera)
    return u.useHistory.value
  }
  return {temporal,camera,u,view,frame,opaque,draws}
}

test('Камера аула смещает дальний и ближний план одинаково, метки остаются на месте',()=>{
  const {frame,camera,u,view}=setup(new T.OrthographicCamera(-12,12,7.5,-7.5,.1,95))
  const projection=camera.projectionMatrix.clone()
  delete view.director
  delete view.options
  view.phase=.5
  assert.equal(frame(),false)
  camera.position.x=.15
  assert.equal(frame(),true)
  assert.equal(u.stationary.value,false)
  for(const z of [-.9,.8]){
    const q=new T.Vector3(.13,.25,z).applyMatrix4(u.reprojection.value)
    assert.ok(Math.abs((q.x-.13)/2+u.jitter.value.x-.15/24)<1e-10)
    assert.ok(Math.abs((q.y-.25)/2+u.jitter.value.y)<1e-10)
    assert.ok(Math.abs(q.z-z)<1e-10)
  }
  assert.ok(camera.projectionMatrix.equals(projection))
  assert.ok(u.shutter.value>0)
})

test('Восемь проб симметричны, проекция для указателя и прицела не смещается',()=>{
  const {frame,camera,u}=setup()
  const original=camera.projectionMatrix.clone(),inverse=camera.projectionMatrixInverse.clone()
  assert.equal(frame(),false)
  const offsets=new Set(),sum=new T.Vector2()
  for(let i=0;i<8;i++){
    assert.ok(frame())
    assert.ok(u.stationary.value)
    const p=u.jitter.value.clone().multiply(new T.Vector2(1280,800))
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.5)
    offsets.add(p.toArray().join(','))
    sum.add(p)
    assert.ok(camera.projectionMatrix.equals(original))
    assert.ok(camera.projectionMatrixInverse.equals(inverse))
    assert.equal(camera.userData.stableProjection,undefined)
    // Project the same static point as the shader. Jitter alone must
    // never register as camera motion.
    const q=new T.Vector3(.13,.25,.7).applyMatrix4(u.reprojection.value)
    assert.ok(Math.hypot((q.x-.13)/2+u.jitter.value.x,(q.y-.25)/2+u.jitter.value.y)<1e-8)
  }
  assert.equal(offsets.size,8)
  assert.equal(sum.length(),0)
})

test('Смена кадра, погоды, игры, разрешения и снимок не смешиваются с прошлым изображением',()=>{
  const {frame,view,u,camera,temporal}=setup()
  frame()
  const cut=(advance=()=>frame())=>{
    assert.equal(advance(),false)
    assert.equal(u.jitter.value.length(),0)
    assert.equal(u.shutter.value,0)
    assert.equal(u.history.value,null)
  }
  for(const change of [()=>view.b={},()=>view.options.weather++,()=>camera.position.x+=4,
    ()=>camera.rotateY(.6),()=>view.director.shot=1,()=>view.director.phase+=.33,
    ()=>view.renderLevel++,()=>temporal.reset()]){
    view.director.active=true
    frame()
    assert.ok(frame())
    change()
    cut()
  }
  cut(()=>frame(-.1))
  cut(()=>frame(.25))
  cut(()=>frame(0,true))
  cut()
  cut(()=>frame(1/60,false,900))
  temporal.dispose()
  assert.equal(u.history.value,null)
  assert.equal(u.velocities.value,null)
})

test('Фото, пауза и ручная перемотка не размываются, повтор и бой после фото снова движутся',()=>{
  const {frame,view,u}=setup(),d=view.director
  d.active=d.photo=true
  frame()
  frame()
  assert.equal(u.shutter.value,0)
  d.active=false
  frame()
  frame()
  assert.ok(u.shutter.value>0)
  view.b.paused=true
  frame()
  assert.equal(u.shutter.value,0)
  d.active=true
  d.view=view
  d.replay={paused:false,time:2,duration:4}
  frame()
  frame()
  assert.ok(u.shutter.value>0)
  Gallery.prototype.cruise.call({d,showTime(){}},2.05)
  assert.equal(frame(.05),false)
  assert.equal(u.shutter.value,0)
  d.replay=null
  d.flight={time:1,paused:false}
  frame(0)
  d.flight.time+=1/60
  assert.ok(frame(0))
  assert.ok(u.shutter.value>0)
})

test('Перестановка бойцов и смена материала при попадании не путают векторы движения',()=>{
  const {frame,opaque,draws,temporal}=setup()
  const group=new Instances(),shape=new T.BoxGeometry(),base=new T.MeshStandardMaterial()
  const units=[3,7,12].map(x=>{
    const mesh=new T.Mesh(shape,base)
    mesh.position.x=x
    return {root:mesh,meshes:[mesh]}
  })
  function render(...models){
    for(const m of models)group.collect(m)
    group.flush()
    opaque.length=0
    for(const object of group.children)if(object.visible)opaque.push({object,material:object.material})
    frame()
  }
  const [first,second,third]=units
  render(first,second)
  first.root.position.x=4
  first.root.material=base.clone()
  render(third,second,first)
  assert.deepEqual(draws,[[3,4]])
  render(second,third)
  first.root.position.x=42
  render(first,third)
  assert.deepEqual(draws,[])
  assert.equal(temporal.motion.batches.size,1)
  for(let i=0;i<121;i++)frame()
  assert.equal(temporal.motion.batches.size,0)
  assert.equal(shape.attributes.position.count,24)
  assert.ok(shape.index)
})

test('Добавленная стрела не сдвигает старые следы, осколок сохраняет ключ до приземления',()=>{
  const {opaque,draws,frame}=setup(),marks=new Aftermath()
  const stage={land:{groundY:()=>.04},painted:false}
  opaque.push({object:marks.arrows,material:marks.arrows.material})
  for(const x of [3,7,12]){
    marks.hit({kind:'archer',type:'impact',x,y:.67,z:0,t:0,from:new T.Vector3(1,4,2)})
    marks.update(stage,1)
    frame()
    assert.deepEqual(draws,[])
  }
  marks.clear()
  assert.equal(marks.arrows.motionKeys.length,0)
  const bits=new Fragments(),hit={x:1,y:.3,z:2,t:0,range:1.65}
  bits.scatter(stage,hit,.03,false)
  const keys=bits.motionKeys.slice()
  bits.count=0
  bits.scatter(stage,hit,.04,true)
  for(let i=0;i<bits.count;i++)assert.equal(bits.motionKeys[i],keys[i])
})
