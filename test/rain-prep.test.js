import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { createVillage } from '../src/village.js'

function court(side) {
  const {root,yard,setDusk}=createVillage(2,true,true)
  root.scale.x=side
  root.position.set(13*side,0,-4)
  const wall=root.getObjectByName('aul'), cloth=wall.geometry.attributes.position
  const washer=root.getObjectByName('laundry'), porter=root.getObjectByName('sack-carrier')
  const sacks=root.children.filter(node=>node.name==='grain-sack')
  function show(time,work=time,alarm) {
    yard(time,alarm && {alerts:[alarm],map:{hp:30}})
    setDusk(0,time,work/9)
    root.updateMatrixWorld()
  }
  function sheet(i) {
    const [{start,count}]=cloth.updateRanges, box=new Box3(), point=new Vector3()
    for(let k=start+i*count/4;k<start+(i+1)*count/4;k+=3)
      box.expandByPoint(point.fromArray(cloth.array,k))
    return box
  }
  const hands=actor=>root.worldToLocal(actor.getObjectByName('water-jug').getWorldPosition(new Vector3()))
  function holding(actor,box) {
    const arms=actor.getObjectByName('water-jug').parent
    const point=new Vector3(),vertices=arms.geometry.attributes.position
    const sides=new Set()
    for(let i=0;i<vertices.count;i++){
      root.worldToLocal(point.fromBufferAttribute(vertices,i).applyMatrix4(arms.matrixWorld))
      if(box.containsPoint(point))sides.add(Math.sign(point.x-actor.position.x))
    }
    return sides.has(-1) && sides.has(1)
  }
  function sheltered({position}) {
    const origin=root.localToWorld(position.clone()).setY(2)
    const ray=new Raycaster(origin,new Vector3(0,-1,0))
    return ray.intersectObject(wall)[0].point.y>position.y+.54
  }
  return {show,washer,porter,sacks,cloth,sheet,hands,holding,sheltered}
}

test('Бельё снимают с верёвки по одному, несут сложенным под навес и снова развешивают',()=>{
  for(const side of [1,-1]){
    const {show,washer,sheet,hands,holding,sheltered,cloth}=court(side)
    for(const [index,time] of [2.46,4.08,5.7,7.32].entries()){
      show(time)
      const current=3-index
      assert.ok(holding(washer,sheet(current)))
      for(let j=0;j<=current;j++)assert.ok(sheet(j).max.y>1.06)
      show(time+.72)
      for(let j=current;j<4;j++){
        assert.ok(sheet(j).getSize(new Vector3()).y<.021)
        assert.ok(sheet(j).distanceToPoint(hands(washer))<.07)
        if(j>current)assert.ok(sheet(j).max.y<sheet(j-1).min.y)
      }
    }
    show(9)
    assert.ok(sheltered(washer))
    const version=cloth.version
    show(10,9)
    assert.equal(cloth.version,version)
    show(19,0)
    for(let j=0;j<4;j++)assert.ok(sheet(j).max.y>1.06 && sheet(j).min.y<.8)
  }
})

test('Мешки по очереди поднимают с настила, несут в руках и ставят под крышу с обеих сторон аула',()=>{
  for(const side of [1,-1]){
    const {show,sacks,porter,hands,holding,sheltered}=court(side)
    show(0)
    const original=sacks.map(s=>s.position.clone())
    assert.ok(sacks.every(s=>!sheltered(s)))
    for(const [i,t] of [1.55,6.25].entries()){
      show(t)
      const sack=sacks[i]
      sack.geometry.computeBoundingBox()
      assert.ok(holding(porter,sack.geometry.boundingBox.clone().translate(sack.position)))
    }
    show(0)
    for(let frame=1;frame<=540;frame++){
      const previous=sacks.map(s=>s.position.clone())
      show(frame/60)
      for(const [i,sack] of sacks.entries()){
        const distance=sack.position.distanceTo(previous[i])
        assert.ok(distance<.025)
        if(distance>1e-6)assert.ok(sack.position.distanceTo(hands(porter))<.001)
      }
    }
    assert.ok(sacks.every(sheltered))
    assert.ok(sheltered(porter))
    assert.ok(sacks[0].position.distanceTo(sacks[1].position)>.21)
    show(18,0)
    assert.deepEqual(sacks.map(s=>s.position),original)
  }
})

test('Тревога прерывает сбор белья и перенос мешка, отбой и перемотка возвращают ту же позу',()=>{
  const {show,sacks,washer,porter,cloth,sheet,sheltered}=court(1)
  const alarm={start:2.73,end:7}
  const pose=()=>[washer.position.clone(),porter.position.clone(),sacks[0].position.clone(),sheet(3)]
  show(alarm.start)
  const before=pose()
  show(alarm.start,alarm.start,alarm)
  assert.deepEqual(pose(),before)
  show(3.5,alarm.start,alarm)
  const returning=pose(), version=cloth.version
  show(3.5,alarm.start,alarm)
  assert.equal(cloth.version,version)
  show(5,alarm.start,alarm)
  assert.ok([porter,washer,sacks[0]].every(sheltered))
  assert.ok(!sheltered(sacks[1]))
  show(8.8,alarm.start,alarm)
  // The loose hem still follows the wind during an alarm.
  assert.deepEqual(pose().slice(0,3),before.slice(0,3))
  show(3.5,alarm.start,alarm)
  assert.deepEqual(pose(),returning)
})
