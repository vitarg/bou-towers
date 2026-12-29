import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {createUnit} from '../src/units.js'

const kinds=['infantry','guard','cavalry','officer']
const sole=foot=>foot.localToWorld(new Vector3(0,foot.name==='hoof'?-.0335:-.032,0))
function feet(unit) {
  return unit.meshes.filter(m=>m.name==='infantry-foot'||m.name==='hoof').map(sole)
}

test('На склоне сапог остаётся на месте следа даже при замедлении и попадании',()=>{
  const floor=(z,x)=>.15*z-.07*x
  for(const kind of ['infantry','guard'])for(const speed of [1.25,.4]){
    const unit=createUnit(kind)
    const scale=1.09
    unit.root.scale.setScalar(scale)
    const prints=new Map()
    let planted=0
    for(let i=0;i<=120;i++){
      const time=i/120, z=speed*time
      unit.root.position.set(0,floor(z,0),z)
      unit.animate(time,speed,Math.max(0,1-Math.abs(time-.4)*10),0,(along,side,age)=>{
        const x=side*scale, at=z-speed*age+along*scale
        prints.set(Math.sign(x),new Vector3(x,floor(at,x),at))
      },floor)
      for(const point of feet(unit)){
        const clearance=point.y-floor(point.z,point.x)
        assert.ok(clearance>=-1e-6)
        const print=prints.get(Math.sign(point.x))
        if(print&&clearance<1e-6){
          assert.ok(point.distanceTo(print)<1e-6)
          planted++
        }
      }
    }
    assert.ok(planted>75)
  }
})

test('На привале голова или хвост движутся, ноги стоят, пауза и повтор сохраняют позу',()=>{
  for(const kind of kinds){
    const unit=createUnit(kind,2)
    const pose=()=>{
      unit.root.updateMatrixWorld()
      return unit.meshes.flatMap(m=>m.matrixWorld.toArray())
    }
    const quiet=()=>assert.fail('Шаг на месте или при перемотке')
    unit.animate(0,1)
    const initial=pose()
    unit.animate(.31,1)
    unit.animate(.6,0,0,0,quiet)
    const part=unit.root.getObjectByName(kind+'-tail-end')??unit.root.getObjectByName(kind+'-head')
    const before=part.quaternion.clone(), planted=feet(unit)
    unit.animate(1.47,0,0,0,quiet)
    assert.ok(before.angleTo(part.quaternion)>.01)
    feet(unit).forEach((p,i)=>{
      assert.ok(Math.abs(p.y)<1e-6)
      assert.ok(p.distanceTo(planted[i])<1e-6)
    })
    const paused=pose()
    unit.animate(1.47,0,0,0,quiet)
    assert.deepEqual(pose(),paused)
    unit.animate(0,1,0,0,quiet)
    assert.deepEqual(pose(),initial)
  }
})

test('При попадании ноги держат вес, при падении подгибаются до крена набок',()=>{
  for(const kind of kinds){
    const unit=createUnit(kind)
    const torso=unit.root.getObjectByName(kind+'-horse')??unit.root.getObjectByName(kind)
    const head=unit.root.getObjectByName(kind+'-head')
    const standing=feet(unit), height=torso.position.y
    const upright=head.getWorldPosition(new Vector3())
    unit.animate(.04,0,.8)
    assert.ok(head.getWorldPosition(new Vector3()).distanceTo(upright)>.05)
    feet(unit).forEach((p,i)=>assert.ok(p.distanceTo(standing[i])<1e-6))
    unit.animate(.11,1,0,.23)
    assert.ok(torso.position.y<height-.04)
    assert.ok(Math.abs(torso.parent.rotation.z)<.01)
    unit.animate(.46,1,0,1)
    const down=head.getWorldPosition(new Vector3())
    assert.ok(down.y>0&&down.y<.5)
    assert.ok(Math.abs(down.x)>.35)
  }
})
