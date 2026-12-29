import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4,Vector3} from 'three'
import {model} from '../src/models.js'
import {Layer} from '../src/terrain.js'
import {createUnit,createDefender} from '../src/units.js'
import {Volley} from '../src/argun/volley.js'

test('Отряд и следы выстрела используют общие детали из Blender',()=>{
  const first=createUnit('guard'),second=createUnit('guard')
  assert.equal(first.shield.geometry,model('buckler'))
  assert.equal(first.shield.geometry,second.shield.geometry)
  first.animate(1,.9,.25)
  assert.notDeepEqual(first.shield.rotation,second.shield.rotation)
  const volley=new Volley()
  const gunner=createDefender('cannon'),archer=createDefender('archer')
  assert.equal(volley.iron.geometry,gunner.root.getObjectByName('cannonball').geometry)
  assert.equal(volley.darts.geometry,archer.root.getObjectByName('arrow').geometry)
})

test('У зеркальной копии детали сохраняются наружная сторона, цвет и опора на ветру',()=>{
  const source=model('woods-cedar-0-bark')
  const {position,color}=source.attributes
  const rest=position.array.slice()
  const layer=new Layer(true,true)
  const transform=new Matrix4().makeScale(-2,3,2).setPosition(5,1,7)
  const tone=new Color(.8,.4,.7)
  layer.stamp(source,transform,tone,true)
  const copy=layer.geometry().attributes
  assert.equal(copy.position.count,position.count)
  const v=new Vector3()
  for(let i=0;i<position.count;i++){
    const j=i+2-2*(i%3)
    const expected=v.fromBufferAttribute(position,j).applyMatrix4(transform).toArray()
    assert.deepEqual(v.fromBufferAttribute(copy.position,i).toArray(),expected.map(Math.fround))
    assert.equal(copy.color.getY(i),Math.fround(color.getY(j)*tone.g))
    assert.deepEqual(v.fromBufferAttribute(copy.strata,i).toArray(),[5,7,Math.fround(position.getY(j)**2*3)])
  }
  assert.deepEqual(position.array,rest)
})
