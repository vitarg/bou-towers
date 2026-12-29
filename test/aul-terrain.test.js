import assert from 'node:assert/strict'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {createLandscape} from '../src/aul/landscape.js'
import {height,trailX} from '../src/aul/map.js'

const landscape=createLandscape()

test('Брод, обе дороги и конная тропа свободны до самого двора',()=>{
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function clear(x,z) {
    ray.ray.origin.set(x,16,z)
    const [hit]=ray.intersectObjects(landscape.children)
    assert.ok(hit && Math.abs(hit.point.y-height(x,z))<.09,`Препятствие или провал в (${x}, ${z})`)
  }
  for(const side of [-1,1]) {
    for(let x=-11;x<=5;x++) clear(x,5*side)
    for(let i=1;i<=5;i++) clear(5+.6*i,(5-i)*side)
  }
  for(let z=-3.5;z<=3.5;z+=.5) clear(trailX(z),z)
})

test('При повторном показе одного момента течение возвращается в то же положение',()=>{
  const {update}=landscape.userData
  const animated=landscape.children.find(mesh=>mesh.geometry.attributes.position.updateRanges.length)
  const {position}=animated.geometry.attributes
  const still=position.array.slice(0,position.updateRanges[0].count)
  update(1)
  assert.ok(still.some((n,i)=>n!==position.array[i]))
  update(0)
  assert.deepEqual(still,position.array.subarray(0,still.length))
})
