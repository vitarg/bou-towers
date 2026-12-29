import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {environment} from '../src/argun/environment.js'
import {peaks} from '../src/argun/peaks.js'
import {sky} from '../src/argun/air.js'
import {sunPath} from '../src/stand/horizon.js'

function valley(chapter=0){
  const scene=new T.Scene()
  scene.fog=new T.Fog(0x6a93aa,43,61)
  const sun=new T.DirectionalLight(0xffd99e,5.23)
  sun.position.set(chapter===2?23:-23,14,-18)
  const hemisphere=new T.HemisphereLight(0xa3ceff,0xd3bdac,1.19)
  scene.add(sun,hemisphere)
  const uniforms=sky(scene,chapter===2,sun.color)
  uniforms.high.value.set(0x428db8)
  uniforms.low.value.set(0xffbf7c)
  peaks(scene,chapter,uniforms)
  const view={scene,sun,renderer:{extensions:{has:name=>name==='EXT_color_buffer_float'}}}
  const ambient=environment(view,uniforms,hemisphere)
  function update(phase,weather,intensity){
    sunPath(uniforms.sunDirection.value,chapter===2,phase)
    ambient(phase,weather,intensity)
  }
  update.dispose=ambient.dispose
  update(0,0,1.19)
  return {scene,view,hemisphere,update,uniforms}
}

const read=T.DataUtils.fromHalfFloat

function glint({image:{width,height,data}}){
  let brightest=0
  for(let i=0;i<data.length;i+=4)if(data[i]>data[brightest])brightest=i
  const angle=((brightest/4%width+.5)/width-.5)*Math.PI*2
  const elevation=((Math.floor(brightest/4/width)+.5)/height-.5)*Math.PI
  const ray=new T.Vector3(Math.cos(angle)*Math.cos(elevation),Math.sin(elevation),Math.sin(angle)*Math.cos(elevation))
  const color=new T.Color(read(data[brightest]),read(data[brightest+1]),read(data[brightest+2]))
  return {ray,color}
}

test('Во всех главах рассветная HDR-карта сохраняет яркость рассеянного света',()=>{
  for(const chapter of [0,1,2]){
    const {scene,hemisphere,update}=valley(chapter)
    const map=scene.environment
    assert.equal(map.mapping,T.EquirectangularReflectionMapping)
    assert.equal(map.type,T.HalfFloatType)
    assert.equal(map.colorSpace,T.LinearSRGBColorSpace)
    const {width,height,data}=map.image
    let energy=0,area=0
    for(let i=0;i<data.length;i+=4){
      const weight=Math.sin(Math.PI*(Math.floor(i/4/width)+.5)/height)
      energy+=weight*(.2126*read(data[i])+.7152*read(data[i+1])+.0722*read(data[i+2]))
      area+=weight
    }
    assert.ok(glint(map).color.r>1)
    const fill=hemisphere.color.clone().lerp(hemisphere.groundColor,.5)
    const mean=.2126*fill.r+.7152*fill.g+.0722*fill.b
    const indirect=scene.environmentIntensity*Math.PI*energy/area
    assert.ok(indirect>0)
    assert.ok(Math.abs(hemisphere.intensity*mean+indirect-1.19*mean)<.001)
    update.dispose()
  }
})

test('Во все четыре времени суток ореол и тёплый блик совпадают с диском независимо от игровых теней',()=>{
  for(const chapter of [0,1,2]){
    const {view,scene,update,uniforms}=valley(chapter)
    const ridges=scene.getObjectByName('ridges').material.uniforms
    assert.equal(ridges.sunDirection,uniforms.sunDirection)
    assert.equal(ridges.sunTint.value,view.sun.color)
    const light=[0xffd99e,0xfff0cc,0xffab5b,0xffa05f]
    for(let i=0;i<4;i++){
      view.sun.color.set(light[i])
      view.sun.intensity=[5.23,2.52,4.35,2.14][i]
      view.director={choice:i/3}
      update(i/3,0,1.19)
      const {ray,color}=glint(scene.environment)
      assert.ok(ray.angleTo(uniforms.sunDirection.value)<.02)
      assert.ok(color.r>color.g&&color.g>color.b)
      assert.ok(ray.angleTo(view.sun.position)>.35)
    }
    update.dispose()
  }
})

test('За полный проход солнца блик остаётся на диске без пересчёта карты каждый кадр',()=>{
  for(const chapter of [0,2]){
    const {scene,update,uniforms}=valley(chapter)
    let count=0,map,bright
    for(let i=0;i<=120;i++){
      update(i/120,0,1.19)
      if(map!==scene.environment){
        map=scene.environment
        bright=glint(map)
        count++
      }
      const ray=bright.ray.clone().applyEuler(scene.environmentRotation)
      assert.ok(ray.angleTo(uniforms.sunDirection.value)<.02)
    }
    assert.ok(count>1&&count<=20)
    update(1,0,1.19)
    assert.deepEqual(scene.environmentRotation,new T.Euler())
    update.dispose()
  }
})

test('Пролёт переиспользует карту, при смене погоды и времени старая карта освобождается',()=>{
  const {scene,update}=valley()
  const morning=scene.environment
  let disposed=0
  morning.addEventListener('dispose',()=>disposed++)
  for(let i=0;i<60;i++)update(i*.0005,0,1.19)
  assert.equal(scene.environment,morning)
  update(.06,1,1.19)
  const rain=scene.environment
  assert.equal(disposed,1)
  assert.notDeepEqual(rain.image.data,morning.image.data)
  update(.06,2,1.19)
  const snow=scene.environment
  assert.notDeepEqual(snow.image.data,rain.image.data)
  update(.07,2,1.19)
  assert.equal(scene.environment,snow)
  update(.07,2,1.19)
  assert.notEqual(scene.environment,snow)
  update.dispose()
})

test('Лёгкая графика и устройства без HDR сохраняют яркость, после потери контекста карта восстанавливается',()=>{
  const {view,scene,hemisphere,update}=valley()
  const first=scene.environment
  view.lowDetail=true
  update(0,0,1.19)
  assert.equal(scene.environment,null)
  assert.equal(hemisphere.intensity,1.19)
  view.lowDetail=false
  update(0,0,1.19)
  assert.notEqual(scene.environment,first)
  assert.deepEqual(scene.environment.image.data,first.image.data)
  update.dispose()
  assert.equal(scene.environment,null)
  update(0,0,1.19)
  assert.deepEqual(scene.environment.image.data,first.image.data)
  view.renderer.extensions.has=()=>false
  update(1,0,1.61)
  assert.equal(scene.environment,null)
  assert.equal(hemisphere.intensity,1.61)
})
