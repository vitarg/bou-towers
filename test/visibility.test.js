import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Frustum,OrthographicCamera} from 'three'
import {clipLayer} from '../src/argun/visibility.js'

function box(left,right){
  const camera=new OrthographicCamera(left,right,1,-1,.1,10)
  return new Frustum().setFromProjectionMatrix(camera.projectionMatrix)
}

test('Смена кадра сохраняет порядок треугольников, неподвижная камера не обновляет буфер',()=>{
  const geometry=new BufferGeometry()
  const points=[-3,0,3].flatMap(x=>[x-.5,0,-1,x,.5,-1,x+.5,0,-1])
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  const order=[5,4,3,7,8,6,0,1,2]
  geometry.setIndex(order)
  const clip=clipLayer(geometry,1)
  const draw=(left,right)=>{
    clip(box(left,right))
    return [...geometry.index.array.slice(0,geometry.drawRange.count)]
  }
  assert.deepEqual(draw(-1,1),order.slice(0,3))
  const rev=geometry.index.version
  assert.deepEqual(draw(-1.5,1.3),order.slice(0,3))
  assert.equal(geometry.index.version,rev)
  assert.deepEqual(draw(8,10),[])
  assert.deepEqual(draw(-4,-.49),[5,4,3,0,1,2])
  assert.deepEqual(draw(-5,5),order)
})

test('У кромки кадра оставляем запас на волны и учитываем неполный последний блок',()=>{
  const geometry=new BufferGeometry()
  const points=[-3,-2,1.1].flatMap(x=>[x,0,-1,x,.5,-1,x+.25,0,-1])
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  const clip=clipLayer(geometry,2,.18)
  clip(box(-1,1))
  assert.equal(geometry.drawRange.count,3)
  assert.deepEqual([...geometry.index.array.slice(0,3)],[6,7,8])
  clip(box(-4,4))
  assert.equal(geometry.drawRange.count,9)
})
