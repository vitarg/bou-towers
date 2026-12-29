import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Vector3} from 'three'
import {Battle} from '../src/battle.js'
import {createFlock} from '../src/argun/sheep.js'
import {landscape} from '../src/landscape.js'
import {trackDistance} from '../src/terrain.js'

const matrix=new Matrix4()
function points(mesh,y=0,z=0){
  return Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,matrix)
    return new Vector3(0,y,z).applyMatrix4(matrix)
  })
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const spread=flock=>Math.max(...flock.flatMap(a=>flock.map(b=>distance(a,b))))

test('Овцы пасутся до выстрела, замирают на паузе и повторяют движения при перемотке',()=>{
  const {root,update}=createFlock({markerY:()=>0},true)
  const frame=()=>root.children.map(mesh=>mesh.instanceMatrix.array.slice())
  const body=root.getObjectByName('sheep-body'),head=root.getObjectByName('sheep-head')
  const start=frame(),meadow=points(body)
  function gaze(){
    const pivots=points(head)
    return points(head,0,1).map((p,i)=>p.y-pivots[i].y)
  }
  assert.ok(gaze().some(y=>y<-.3))
  update(1.3,Infinity)
  const grazing=frame()
  assert.notDeepEqual(grazing,start)
  update(1.3,3)
  assert.deepEqual(frame(),grazing)
  update(3.4,3)
  assert.ok(points(body).every((p,i)=>distance(p,meadow[i])===0))
  assert.ok(gaze().every(y=>y>0))
  update(5.2,3)
  const running=frame(),version=body.instanceMatrix.version
  assert.equal(update(5.2,3),false)
  assert.equal(body.instanceMatrix.version,version)
  update(90,3)
  update(5.2,3)
  assert.deepEqual(frame(),running)
  update(0,Infinity)
  assert.deepEqual(frame(),start)
})

test('Овцы переступают при развороте, а опорные копыта не скользят при разгоне и остановке',()=>{
  for(const painted of [true,false]){
    const {root,update}=createFlock({markerY:()=>0},painted)
    const shins=root.getObjectByName('sheep-shin')
    let prev=points(shins,-1)
    const lifted=new Set()
    for(let n=1;n<=260;n++){
      update(n/60,0)
      const hooves=points(shins,-1)
      for(const [i,p] of hooves.entries()){
        if(n<36&&p.y>.01)lifted.add(i)
        if(p.y<1e-6&&prev[i].y<1e-6)assert.ok(distance(p,prev[i])<1e-4)
      }
      prev=hooves
    }
    // The sheep facing away from the trees has to turn almost halfway round.
    const firstLeg=4*(painted?2:4)
    for(let i=firstLeg;i<firstLeg+4;i++)assert.ok(lifted.has(i))
  }
})

test('На обоих склонах стадо сближается, поднимается в обход деревьев и остаётся за холмом',t=>{
  const ctx={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop(){}}),
    putImageData(){},scale(){},translate(){},fillRect(){},
  }
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{delete globalThis.document})
  for(const painted of [true,false]){
    const b=new Battle(0),land=landscape(b,!painted),road=trackDistance(b.roads,true)
    const {root,update}=createFlock(land,painted)
    const body=root.getObjectByName('sheep-body')
    const upper=root.getObjectByName('sheep-thigh'),lower=root.getObjectByName('sheep-shin')
    const start=points(body),top=start.map(p=>land.markerY(p.x,p.z))
    assert.equal(lower.count,4*start.length)
    let prev=start
    for(let n=0;n<=100;n++){
      update(n/20,0)
      const flock=points(body),knees=points(upper,-1),shins=points(lower),hooves=points(lower,-1)
      for(const [i,p] of flock.entries()){
        assert.ok(distance(p,prev[i])<.17)
        assert.ok(road(p.x,p.z)>2.6 && b.pads.every(q=>distance(p,q)>2.6))
        assert.ok(land.woodland?.every(q=>distance(p,q)>.45)??true)
        for(let j=0;j<i;j++)assert.ok(distance(p,flock[j])>.84)
        top[i]=Math.max(top[i],land.markerY(p.x,p.z))
      }
      for(const [i,p] of hooves.entries()){
        assert.ok(knees[i].distanceTo(shins[i])<1e-5)
        const clearance=p.y-land.markerY(p.x,p.z)
        assert.ok(clearance>-.001 && clearance<.13)
        if(!n||n===100)assert.ok(Math.abs(clearance)<1e-5)
      }
      prev=flock
    }
    assert.ok(spread(prev)<.7*spread(start))
    assert.ok(start.every((p,i)=>distance(p,prev[i])>4 && top[i]>land.markerY(p.x,p.z)+.35))
    update(90,0)
    assert.ok(root.visible && body.visible)
    assert.ok(points(body).every((p,i)=>distance(p,prev[i])===0))
  }
})
