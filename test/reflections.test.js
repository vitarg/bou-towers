import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Reflections} from '../src/argun/reflections.js'
import {rapids,wakes} from '../src/argun/rapids.js'
import {clipScenery} from '../src/argun/visibility.js'
import {lake} from '../src/passes/lake.js'

function fixture(){
  const scene=new T.Scene(),group=new T.Group(),waterY=-.69
  const wake=wakes(()=>0,waterY),time={value:0}
  const land={scene:group,wake,waterY}
  const camera=new T.PerspectiveCamera(54,1,.12,240)
  camera.position.set(1,3,7)
  camera.lookAt(0,0,0)
  const renderer={
    shadowMap:{enabled:true,autoUpdate:false,needsUpdate:true},
    extensions:{has:()=>true},
    target:null,passes:0,
    setRenderTarget(target){this.target=target},
    getRenderTarget(){return this.target},
    render(scene,lens){
      scene.onBeforeRender(this,scene,lens)
      this.passes++
    },
  }
  const view={scene,land,camera,renderer,renderLevel:0,sun:{shadow:{map:{}}},
    b:{},director:{phase:0},options:{weather:0},zoom:1}
  scene.add(group)
  const lamps={bridge:[new T.Vector3(-1,.7,-1),new T.Vector3(1,.7,1)],amount:{value:0}}
  const river=new T.Mesh(new T.PlaneGeometry(3,10).rotateX(-Math.PI/2).translate(0,waterY,0),
    rapids({vertexColors:true},time,lamps,wake))
  river.name='rapids'
  group.add(river)
  lake(group,waterY,time,[[-2,-7,1]],wake)
  const pool=group.getObjectByName('plunge-pool')
  for(const name of ['ground','ridges','trunks','timber']){
    const mesh=new T.Mesh(new T.BoxGeometry(1,1,1))
    mesh.name=name
    group.add(mesh)
  }
  const forest=new T.Group()
  forest.name='forest'
  const tree=new T.InstancedMesh(new T.BoxGeometry(.4,1,.4),new T.MeshBasicMaterial(),2)
  tree.name='boughs'
  tree.geometry.userData.lightCount=18
  for(let i=0;i<2;i++){
    tree.setMatrixAt(i,new T.Matrix4().makeTranslation(i*100,.5,0))
    tree.setColorAt(i,new T.Color(0x779944))
  }
  forest.add(tree)
  group.add(forest)
  clipScenery(scene)
  const reflections=new Reflections(view)
  return {view,renderer,camera,reflections,river,pool,u:wake.mirror}
}

test('Один кадр отражает мост в обеих поверхностях и отсекает всё ниже воды даже при повороте камеры',()=>{
  const {reflections,renderer,camera,river,pool,u}=fixture()
  for(const surface of [river,pool]){
    assert.equal(surface.material.ior,1.333)
    const shader={...T.ShaderLib.physical,uniforms:{}}
    surface.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.mirrorMap,u.mirrorMap)
    assert.equal(shader.uniforms.mirrorClip,u.mirrorClip)
    assert.match(shader.fragmentShader,/outgoingLight=waterLight\(/)
  }
  camera.setViewOffset(720,1260,43,-55,720,1260)
  camera.rotateZ(.18)
  const projection=camera.projectionMatrix.clone()
  reflections.render(camera,720,1260)
  assert.equal(renderer.passes,1)
  assert.equal(u.mirrorReady.value,true)
  assert.ok(camera.projectionMatrix.equals(projection))
  const y=u.waterLevel.value
  const bridge=new T.Vector3(0,.37,0)
  const eye=camera.position.clone()
  eye.y=2*y-eye.y
  assert.deepEqual(reflections.camera.position,eye)
  const onWater=eye.clone().lerp(bridge,(y-eye.y)/(bridge.y-eye.y))
  const a=bridge.clone().project(reflections.camera)
  const b=onWater.clone().applyMatrix4(u.mirrorClip.value)
  assert.ok(Math.abs(a.x-b.x)<1e-6&&Math.abs(a.y-b.y)<1e-6)
  assert.ok(Math.abs(b.z+1)<1e-6)
  assert.ok(a.z>-1&&a.z<1)
  assert.ok(onWater.setY(y-.01).project(reflections.camera).z< -1)
})

test('На низком ракурсе между отражениями настила и седла нет разрыва на границе кадра',()=>{
  const {camera,reflections,u}=fixture()
  camera.position.set(-.7,-.15,5.3)
  camera.lookAt(.53,.05,0)
  camera.fov=66
  camera.aspect=1.6
  camera.updateProjectionMatrix()
  reflections.render(camera,1440,900)
  const level=u.waterLevel.value
  let last=0
  for(const height of [.13,.7,1.3,1.7]){
    const object=new T.Vector3(.3,height,0)
    const image=object.clone().setY(2*level-height)
    const water=camera.position.clone().lerp(image,(camera.position.y-level)/(camera.position.y-image.y))
    const screen=image.project(camera)
    assert.ok(screen.y<last&&screen.y> -1)
    last=screen.y
    const reflection=object.project(reflections.camera)
    assert.ok(Math.max(Math.abs(reflection.x),Math.abs(reflection.y),Math.abs(reflection.z))<1)
    const uv=water.applyMatrix4(u.mirrorClip.value)
    assert.ok(Math.hypot(uv.x-reflection.x,uv.y-reflection.y)<1e-6)
  }
})

test('При ошибке зеркала восстанавливаются тени, цель вывода, сетка берега и видимость объектов',()=>{
  const {view,renderer,camera,reflections,river,pool,u}=fixture()
  const ground=view.scene.getObjectByName('ground'),geometry=ground.geometry
  const forest=view.scene.getObjectByName('forest')
  const screen=renderer.target={}
  forest.visible=false
  renderer.shadowMap.autoUpdate=true
  renderer.render=(scene,lens)=>{
    scene.onBeforeRender(renderer,scene,lens)
    assert.notEqual(renderer.target,screen)
    assert.notEqual(ground.geometry.index,geometry.index)
    assert.equal(ground.geometry.attributes.position,geometry.attributes.position)
    assert.equal(renderer.shadowMap.needsUpdate,false)
    assert.equal(renderer.shadowMap.autoUpdate,false)
    assert.equal(river.visible||pool.visible,false)
    assert.ok(scene.getObjectByName('timber').visible)
    throw new Error('test render')
  }
  assert.throws(()=>reflections.render(camera,1440,900),/test render/)
  assert.equal(renderer.target,screen)
  assert.equal(ground.geometry,geometry)
  assert.equal(renderer.shadowMap.needsUpdate,true)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  assert.ok(river.visible&&pool.visible&&!forest.visible)
  assert.equal(u.mirrorReady.value,false)
})

test('У воды отражаются только попавшие в кадр деревья, а на общей карте и при экономии отдельного леса нет',()=>{
  const {view,renderer,camera,reflections}=fixture()
  const lens=camera.clone()
  const forest=view.scene.getObjectByName('forest')
  const trunks=view.scene.getObjectByName('trunks')
  let trees=true
  renderer.render=scene=>{
    assert.ok(!forest.visible)
    assert.equal(trunks.visible,trees)
    assert.equal(reflections.canopy.parent===scene,trees)
    if(trees){
      const crown=reflections.canopy.children[0]
      assert.equal(crown.count,1)
      assert.equal(crown.geometry.drawRange.count,18)
      assert.equal(crown.geometry.attributes.position,forest.children[0].geometry.attributes.position)
    }
  }
  reflections.render(lens,1200,800)
  assert.equal(reflections.canopy.parent,null)
  trees=false
  view.renderLevel=1
  reflections.render(lens,1200,800)
  view.renderLevel=0
  reflections.render(camera,1200,800)
  assert.ok(forest.visible&&trunks.visible)
  assert.equal(forest.children[0].count,2)
})

test('Экономия кадров не задерживает смену ракурса, размера и возврат из лёгкого режима',()=>{
  const {view,renderer,camera,reflections,u}=fixture()
  view.renderLevel=2
  const draw=()=>reflections.render(camera,1200,800)
  draw()
  draw()
  assert.equal(renderer.passes,1)
  camera.position.x+=.1
  draw()
  assert.equal(renderer.passes,2)
  reflections.render(camera,800,1200)
  assert.equal(renderer.passes,3)
  const old=u.mirrorMap.value
  assert.ok(old.image.width<old.image.height)
  view.lowDetail=true
  draw()
  assert.equal(u.mirrorMap.value,null)
  assert.equal(u.mirrorReady.value,false)
  view.lowDetail=false
  draw()
  assert.equal(renderer.passes,4)
  assert.notEqual(u.mirrorMap.value,old)
  reflections.dispose()
  draw()
  assert.equal(renderer.passes,5)
  camera.lookAt(1,4,50)
  draw()
  assert.equal(renderer.passes,5)
  assert.equal(u.mirrorReady.value,false)
})

test('После смены размера тени зеркало сначала обновляет её карту глубины',()=>{
  const {view,renderer,camera,reflections}=fixture()
  view.sun.shadow.needsUpdate=true
  const updates=[]
  renderer.render=()=>{
    updates.push(renderer.shadowMap.needsUpdate)
    view.sun.shadow.needsUpdate=false
  }
  view.b.paused=true
  reflections.render(camera,1200,800)
  reflections.render(camera,1200,800)
  assert.deepEqual(updates,[true,false])
})

test('Зеркало работает с первого кадра и обновляется при паузе, съёмке, смене погоды и освещения',()=>{
  const {view,renderer,camera,reflections,u}=fixture()
  const draw=()=>reflections.render(camera,1200,800)
  view.sun.shadow.map=null
  const render=renderer.render.bind(renderer)
  renderer.render=(scene,lens)=>{
    assert.equal(renderer.shadowMap.needsUpdate,!view.sun.shadow.map)
    view.sun.shadow.map={}
    render(scene,lens)
  }
  draw()
  assert.ok(u.mirrorReady.value&&renderer.shadowMap.needsUpdate)
  draw()
  assert.equal(renderer.passes,1)
  draw()
  view.b.paused=true
  draw()
  view.b.paused=false
  view.options.weather=2
  draw()
  view.director.phase=.76
  draw()
  view.director.active=true
  draw()
  assert.equal(renderer.passes,6)
})

test('Субпиксельный сдвиг основного кадра и отражение не меняют набор видимых берегов',()=>{
  const {view,renderer,camera,reflections}=fixture()
  const ground=view.scene.getObjectByName('ground')
  const geometry=ground.geometry
  camera.updateMatrixWorld()
  camera.userData.stableProjection=camera.projectionMatrix.clone()
  // A small triangle just beyond the nominal edge may be sampled by TAA.
  const vertex=geometry.attributes.position
  for(let i=0;i<vertex.count;i++){
    const p=new T.Vector3(1.002,i*.001,.84).unproject(camera)
    vertex.setXYZ(i,p.x,p.y,p.z)
  }
  clipScenery(view.scene)
  const draw=()=>view.scene.onBeforeRender(renderer,view.scene,camera)
  camera.projectionMatrix.elements[8]-=.001
  draw()
  assert.ok(geometry.drawRange.count>0)
  const version=geometry.index.version
  reflections.render(camera,1200,800)
  camera.projectionMatrix.elements[8]+=.002
  draw()
  assert.ok(geometry.drawRange.count>0)
  assert.equal(geometry.index.version,version)
})
