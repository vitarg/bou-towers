import assert from 'node:assert/strict'
import test from 'node:test'
import { Instances } from '../src/instances.js'
import { createUnit } from '../src/units.js'

test('Группировка сохраняет позу, цвет попадания и все части каждого бойца', () => {
  const scene = new Instances()
  const models = ['infantry','infantry','guard','cavalry','officer'].map((kind,i) => {
    const model = createUnit(kind,i)
    model.root.position.set(i,0,i+1)
    model.root.rotation.y = i
    model.animate(1,1,i===1 ? 1 : 0)
    scene.collect(model)
    return model
  })
  scene.flush()

  const parts = models.flatMap(m => m.meshes)
  assert.ok(scene.children.length < parts.length)
  assert.equal(scene.children.reduce((sum,m) => sum+m.count,0), parts.length)
  for (const mesh of scene.children) {
    const group = parts.filter(p => p.geometry===mesh.geometry && p.material===mesh.material)
    assert.equal(mesh.count,group.length)
    assert.ok(mesh.castShadow && mesh.receiveShadow && mesh.visible)
    const expected = new Float32Array(group.flatMap(p => p.matrixWorld.elements))
    assert.deepEqual(mesh.instanceMatrix.array.subarray(0,expected.length),expected)
  }
  assert.ok(scene.children.some(m => m.material.emissiveIntensity>0))
  scene.collect(models[0])
  scene.flush()
  assert.ok(scene.children.every(m => !m.visible || m.material.emissiveIntensity===0))
  scene.flush()
  assert.ok(scene.children.every(m => !m.visible && !m.count))
})

test('Большая волна расширяет буферы и повторно использует их после перезапуска', () => {
  const scene = new Instances()
  const model = createUnit('infantry')
  scene.collect(model)
  scene.flush()
  let disposed = 0
  const initial = scene.children.length
  for (const mesh of scene.children) mesh.addEventListener('dispose',() => disposed++)
  for (let i=0; i<48; i++) scene.collect(model)
  scene.flush()
  assert.equal(disposed,initial)
  const expanded = [...scene.children]
  assert.equal(expanded.reduce((n,m) => n+m.count,0),48*model.meshes.length)
  scene.flush()
  scene.collect(model)
  scene.flush()
  assert.deepEqual(scene.children,expanded)
})

test('При смене освещения всадники сохраняют позу, цвет попадания и общую геометрию', () => {
  const people = new Instances()
  const units = [createUnit('cavalry'),createUnit('cavalry',1)]
  units[1].animate(1,1,.5)
  function show(palette) {
    for (const model of units) people.collect(model)
    people.flush(palette)
  }
  show()
  const normal = people.children.map(m=>m.material)
  const batches = people.children.slice()
  const positions = batches.map(m=>m.instanceMatrix.array.slice())
  const evening = new Map(normal.map(m=>[m,m.clone()]))
  assert.equal(evening.size,2)
  show(evening)
  for(const [i,mesh] of people.children.entries()) {
    assert.equal(mesh,batches[i])
    assert.equal(mesh.material,evening.get(normal[i]))
    assert.equal(mesh.material.emissiveIntensity,normal[i].emissiveIntensity)
    assert.deepEqual(mesh.instanceMatrix.array,positions[i])
  }
  show()
  assert.equal(people.children.length,normal.length)
  for (const [i,mesh] of people.children.entries()) assert.equal(mesh.material,normal[i])
})

test('Стук копыт следует за четырьмя ногами и не повторяется на паузе',()=>{
  for(const kind of ['cavalry','officer'])for(const fps of [30,60,120]){
    const rider=createUnit(kind,2)
    const landings=[]
    const speed=2.39
    for(let i=0;i<=fps;i++){
      const landing=rider.animate(i/fps,speed)
      if(landing!==undefined)landings.push(landing)
      assert.equal(rider.animate(i/fps,speed),undefined)
    }
    assert.equal(landings.length,4)
    assert.equal(landings.filter(z=>z>.4).length,2)
    for(let i=1;i<=fps;i++)assert.equal(rider.animate(1+i/fps,speed,0,.7),undefined)
  }
  const infantry=createUnit('infantry')
  infantry.animate(0,1.25)
  assert.equal(infantry.animate(.7,1.25),undefined)
})
