import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Scene,ShaderLib,Vector3} from 'three'
import {beacons} from '../src/stand/fires.js'
import {watchDeck} from '../src/stand/lookouts.js'
import {createSentries} from '../src/stand/sentries.js'

function watchmen(){
  const signals=beacons(new Scene())
  const {root,update}=createSentries({signals})
  const first=root.getObjectByName('watch-0')
  const rifle=first.getObjectByName('rifle')
  const hands=rifle.parent.children.filter(b=>b.name==='hand')
  const boots=first.children.filter(b=>b.name==='boot')
  function pose(...args){
    update(...args)
    root.updateMatrixWorld(true)
    return root.skeleton.bones.flatMap(b=>b.matrixWorld.elements)
  }
  return {root,signals,first,rifle,hands,boots,pose}
}

test('У горящего очага греют ладони, у холодного стоят с ружьём наготове',()=>{
  const {root,pose,hands,signals}=watchmen()
  const shader={...ShaderLib.standard,uniforms:{}}
  root.material.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.indexOf('fire=0.')>shader.vertexShader.indexOf('#include <skinning_vertex>'))
  assert.deepEqual(root.children.map(d=>d.name),['watch-0','watch-3','watch-5'])
  for(let wave=0;wave<=6;wave++){
    signals.update(wave,wave*12,wave?0:Infinity)
    signals.update(wave,wave*12+4,4)
    pose(wave*12+4,wave,false,4)
    for(const id of [0,3,5]){
      const post=root.getObjectByName('watch-'+id)
      const gun=post.getObjectByName('rifle')
      assert.equal(gun.position.y<.4,shader.uniforms.power.value[id]===1)
    }
  }
  pose(1.95,0,false,Infinity)
  const near=hands.map(h=>h.position.z)
  pose(.65,0,false,Infinity)
  hands.forEach((h,i)=>assert.ok(h.position.z>near[i]+.05))
})

test('Дозорный поднимает ружьё, переступает к краю и удерживает оружие обеими руками',()=>{
  const {pose,rifle,hands,boots}=watchmen()
  const move=t=>pose(4+t,0,true,t)
  move(0)
  const start=rifle.position.clone(),feet=boots.map(b=>b.position.clone())
  move(.32)
  assert.deepEqual(rifle.position,start)
  move(.75)
  assert.ok(rifle.position.y>start.y+.18)
  assert.ok(hands[0].position.distanceTo(rifle.position)<.09)
  boots.forEach((b,i)=>assert.deepEqual(b.position,feet[i]))
  move(1.08)
  assert.ok(boots[0].position.y>.04&&boots[1].position.y===0)
  move(1.48)
  assert.ok(boots[0].position.y<1e-8&&boots[1].position.y>.04)
  move(2)
  assert.ok(rifle.parent.rotation.y< -1.5)
  assert.ok(boots.every((b,i)=>b.position.x<feet[i].x-.08))
  const grip=h=>h.position.clone().applyMatrix4(new Matrix4().copy(rifle.matrix).invert())
  const held=hands.map(grip)
  assert.ok(held[0].length()<.09&&held[1].y>.19&&held[1].y<.24)
  for(const time of [7.6,14,33]){
    move(time)
    hands.forEach((h,i)=>assert.ok(grip(h).distanceTo(held[i])<1e-7))
  }
})

test('Пауза, перемотка и короткая передышка сохраняют позу вплоть до положения ладоней',()=>{
  const {pose}=watchmen()
  const turn=pose(9.1,2,true,1.1)
  assert.deepEqual(pose(9.1,2,true,1.1),turn)
  const ready=pose(36,2,true,28)
  assert.deepEqual(pose(36,3,false,0),ready)
  for(const gap of [0,.24,.8,1.66,2.1,4.5]){
    const before=pose(36+gap,3,false,gap)
    assert.deepEqual(pose(36+gap,3,true,0,gap),before)
  }
  assert.deepEqual(pose(40,3,false,4),pose(40,3,false,Infinity))
  assert.deepEqual(pose(9.1,2,true,1.1),turn)
})

test('На каждом шаге сапоги на плите, ствол вдали от головы, руки и приклад не задевают кладку и корзину',()=>{
  const {root,first,rifle,hands,pose}=watchmen()
  const {w}=watchDeck(0)
  const {skinIndex,position}=root.geometry.attributes
  const p=new Vector3(),q=new Vector3(),toDeck=new Matrix4(),toRifle=new Matrix4()
  const deckParts=new Set()
  first.traverse(node=>deckParts.add(node))
  const bones=root.skeleton.bones
  for(let frame=0;frame<=60;frame++){
    const t=frame/30
    pose(t+5,0,true,t)
    toDeck.copy(first.matrixWorld).invert()
    toRifle.copy(rifle.matrixWorld).invert()
    assert.ok(hands[0].position.distanceTo(hands[1].position)>.16)
    for(let i=0;i<position.count;i++){
      const bone=bones[skinIndex.getX(i)]
      if(!deckParts.has(bone))continue
      root.getVertexPosition(i,p)
      if(bone.name==='head'||bone.name==='body'){
        q.copy(p).applyMatrix4(toRifle)
        if(q.y>=0&&q.y<=.68)assert.ok(Math.hypot(q.x,q.z+.029)>.027)
      }
      const {x,y,z}=p.applyMatrix4(toDeck).multiplyScalar(first.scale.x/w)
      assert.ok(y>=-1e-5)
      if(bone.name==='boot')assert.ok(Math.max(Math.abs(x),Math.abs(z))<.521)
      // Basket rim, then the gap between the two north merlons, in deck widths.
      if(y<.248)assert.ok(x*x+z*z>.31*.31)
      if(y<.1435&&z<-.3715)assert.ok(Math.abs(x)<.253)
    }
  }
})
