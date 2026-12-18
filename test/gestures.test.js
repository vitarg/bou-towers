import assert from 'node:assert/strict'
import test from 'node:test'
import { Gestures } from '../src/gestures.js'

function pointer(pointerId,clientX,clientY=0,pointerType='touch') {
  return {pointerId,clientX,clientY,pointerType}
}

function setup() {
  const calls=[]
  const gestures=new Gestures({
    pan:(...args)=>calls.push(['pan',...args]),
    zoomBy:(...args)=>calls.push(['zoom',...args]),
  })
  return {gestures,calls}
}

test('Дрожание пальца допускает нажатие, а смещение мыши на 5 пикселей двигает карту',()=>{
  const {gestures:g,calls}=setup()
  g.down(pointer(1,10))
  assert.equal(g.active,true)
  assert.equal(g.move(pointer(1,15)),false)
  assert.equal(g.dragging,false)
  assert.equal(g.up(pointer(1,18)),true)
  assert.equal(g.active,false)
  g.down(pointer(2,10,0,'mouse'))
  assert.equal(g.move(pointer(2,15,0,'mouse')),true)
  assert.equal(g.up(pointer(2,15,0,'mouse')),false)
  assert.deepEqual(calls,[['pan',5,0]])
})

test('Удержание для просмотра дальности не покупает башню, короткое касание строит',()=>{
  const {gestures:g}=setup()
  function tap(type,duration,preview) {
    const p=pointer(1,10,20,type)
    g.down({...p,timeStamp:50})
    g.move({...p,timeStamp:80,clientX:12})
    return g.up({...p,timeStamp:50+duration},preview)
  }
  assert.equal(tap('touch',450,true),false)
  assert.equal(g.active,false)
  assert.equal(tap('touch',100,true),true)
  assert.equal(tap('touch',450,false),true)
  assert.equal(tap('mouse',450,true),true)
})

test('Сдвиг считается от начала касания, возврат к началу не становится нажатием',()=>{
  const {gestures:g,calls}=setup()
  g.down(pointer(1,0))
  g.move(pointer(1,6))
  assert.equal(g.move(pointer(1,12)),true)
  assert.equal(g.dragging,true)
  g.move(pointer(1,0))
  assert.equal(g.up(pointer(1,0)),false)
  assert.deepEqual(calls,[['pan',12,0],['pan',-12,0]])
})

test('Два пальца меняют масштаб вокруг движущейся середины, один продолжает сдвиг',()=>{
  const {gestures:g,calls}=setup()
  g.down(pointer(1,0,20))
  g.move(pointer(1,5,20))
  g.down(pointer(2,105,20))
  assert.equal(g.move(pointer(2,155,20)),true)
  assert.equal(g.up(pointer(1,5,20)),false)
  assert.equal(g.dragging,true)
  g.move(pointer(2,155,22))
  assert.equal(g.up(pointer(2,155,22)),false)
  assert.equal(g.dragging,false)
  assert.deepEqual(calls,[['pan',25,0],['zoom',1.5,80,20],['pan',0,2]])
})

test('Смена пальцев и отмена жеста не вызывают скачков или случайных нажатий',()=>{
  const {gestures:g,calls}=setup()
  g.down(pointer(1,0))
  g.down(pointer(2,100))
  g.down(pointer(3,180))
  assert.equal(g.move(pointer(3,200)),false)
  g.cancel(pointer(1,0))
  g.move(pointer(2,150))
  g.cancel(pointer(2,150))
  assert.equal(g.up(pointer(3,200)),false)
  assert.deepEqual(calls,[['pan',25,0],['zoom',.5,175,0]])
  g.down(pointer(4,0))
  g.reset()
  assert.equal(g.move(pointer(4,20)),false)
  assert.equal(g.up(pointer(4,0)),false)
  g.down(pointer(5,0))
  assert.equal(g.up(pointer(5,20)),false)
})
