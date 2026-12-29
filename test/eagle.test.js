import assert from 'node:assert/strict'
import test from 'node:test'
import './load-towers.js'
import {Box3,PerspectiveCamera,Vector3} from 'three'
import {createEagle} from '../src/argun/eagle.js'
import {createTower} from '../src/towers.js'

test('Орёл летит вперёд выше крыш, в полдень тень пересекает настил моста',()=>{
  const {root,update}=createEagle()
  const tower=createTower('rifle',true)
  tower.root.position.y=.259
  tower.animate(3,0,0)
  const box=new Box3(),roof=box.setFromObject(tower.root).max.y
  const sun=new Vector3(-11,32,8)
  const bridge=new Vector3(-11.8,.15,-6)
  const direction=new Vector3(),previous=root.position.clone()
  let distance=Infinity
  root.traverse(o=>{if(o.isMesh)assert.ok(o.castShadow)})
  // Several orbits put the lowest wing stroke at different points of the turn.
  for(let i=1;i<=800;i++){
    update(i*.1)
    assert.ok(box.setFromObject(root,true).min.y>roof+.3)
    const forward=root.getWorldDirection(direction)
    assert.ok(forward.dot(root.position.clone().sub(previous).normalize())>.99)
    previous.copy(root.position)
    const shadow=root.position.clone().addScaledVector(sun,(bridge.y-root.position.y)/sun.y)
    distance=Math.min(distance,shadow.distanceTo(bridge))
  }
  assert.ok(distance<.2)
})

test('Перед планированием орёл делает два полных взмаха',()=>{
  const {root,update}=createEagle()
  const wing=root.children[1]
  let strokes=0,raised=false
  for(let i=0;i<180;i++){
    update(5.8+i/60)
    if(wing.rotation.z>.5)raised=true
    if(raised&&wing.rotation.z<-.25){
      strokes++
      raised=false
    }
  }
  assert.equal(strokes,2)
  assert.ok(Math.abs(wing.rotation.z)<.2)
})

test('При приближении к башне орёл не заслоняет цель, а при перемотке повторяет взмах',()=>{
  const camera=new PerspectiveCamera()
  const {root,update}=createEagle(camera)
  const pose=time=>{
    update(time)
    root.updateMatrixWorld()
    const matrices=[]
    root.traverse(o=>matrices.push(...o.matrixWorld.elements))
    return matrices
  }
  const stroke=pose(6.6)
  assert.notDeepEqual(pose(9),stroke)
  assert.deepEqual(pose(6.6),stroke)
  const coat=root.children[0].material
  for(const [z,opacity] of [[4,0],[28,1]]){
    camera.position.copy(root.position)
    camera.position.z+=z
    coat.onBeforeRender(null,null,camera)
    assert.equal(coat.opacity,opacity)
    assert.ok(root.visible&&root.children.every(m=>m.castShadow))
  }
})
