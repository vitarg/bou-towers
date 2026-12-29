import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Matrix4,PerspectiveCamera,Vector3} from 'three'
import {leaves} from '../src/argun/leaves.js'
import {gust,gustPeriod,gustTime} from '../src/argun/wind.js'
import {Battle} from '../src/battle.js'
import {landscape} from '../src/landscape.js'
import {trackDistance} from '../src/terrain.js'

test('Листья срываются с лиственной кроны при порыве, исчезают у объектива и возвращаются при перемотке',()=>{
  const tree={x:-12,y:.3,z:-8,h:3,gold:true}
  const pine={...tree,x:3,gold:false}
  const land={woodland:[tree,pine],waterY:-.69,markerY:()=>.04}
  const scene=new Group(),update=leaves(scene,land,1)
  const mesh=scene.getObjectByName('leaves'),m=new Matrix4()
  const time=gustTime(tree.x,tree.z)
  const released=new Set()
  for(let frame=-12;frame<=19;frame++){
    const t=time+frame/20
    update(t,0,0)
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      if(m.getMaxScaleOnAxis()<.02||released.has(i))continue
      const {x,y,z}=new Vector3().setFromMatrixPosition(m)
      assert.ok(gust(t,tree.x,tree.z)>.6)
      assert.ok(Math.hypot(x-tree.x,z-tree.z)<tree.h*.4)
      assert.ok(y>tree.y+tree.h*.45&&y<tree.y+tree.h)
      released.add(i)
    }
  }
  assert.equal(released.size,mesh.count)
  const frame=mesh.instanceMatrix.array.slice()
  const lens=new PerspectiveCamera(27,.5,.12,240)
  lens.position.setFromMatrixPosition(m)
  lens.position.z+=.25
  update(time+.95,0,0,lens)
  mesh.getMatrixAt(mesh.count-1,m)
  assert.equal(m.getMaxScaleOnAxis(),0)
  update(time+6,0,0)
  update(time+.95,0,0)
  assert.deepEqual(mesh.instanceMatrix.array,frame)
  update(time,0,1)
  assert.equal(mesh.visible,false)
  const summer=new Group(),sparse=leaves(summer,land,0)
  sparse(time,0,1)
  assert.ok(summer.children[0].visible&&summer.children[0].count<mesh.count)
  sparse(time,1,0)
  assert.equal(summer.children[0].visible,false)
  const winter=new Group()
  leaves(winter,land,2)(time,0,0)
  assert.equal(winter.children.length,0)
})

test('На двух перевалах листья остаются на дороге и мосту, а из притока уплывают под мост',t=>{
  const ctx={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop(){}}),
    putImageData(){},scale(){},translate(){},fillRect(){},
  }
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{delete globalThis.document})
  const b=new Battle(1),land=landscape(b),road=trackDistance(b.roads,true)
  const scene=new Group(),update=leaves(scene,land,b.index,b.water)
  const mesh=scene.getObjectByName('leaves'),m=new Matrix4(),p=new Vector3()
  const previous=[],tributary=new Set()
  let track=false,deck=false,under=false,downstream=false
  for(let frame=0;frame<=2*gustPeriod*20;frame++){
    update(frame/20,0,0)
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      if(m.getMaxScaleOnAxis()<.1){
        previous[i]=null
        tributary.delete(i)
        continue
      }
      p.setFromMatrixPosition(m)
      const last=previous[i]
      if(last){
        assert.ok(p.distanceTo(last)<.32,'Лист не должен вскакивать на настил сбоку')
        if(p.equals(last)&&road(p.x,p.z)<1){
          if(p.y>.15)deck=true
          else if(p.y>.04)track=true
        }
        if(p.y<land.waterY+.07&&last.y<land.waterY+.07&&b.water.bank(p.x,p.z)<0){
          if(p.x<last.x-.06)tributary.add(i)
          if(Math.abs(p.z-last.z-1.55/20)<.00001){
            assert.ok(Math.abs(p.x-land.riverX(p.z))<=b.water.width(p.z))
            if(road(p.x,p.z)<1&&tributary.has(i))under=true
            if(p.z>0)downstream=true
          }
        }
      }
      previous[i]=(last??new Vector3()).copy(p)
    }
  }
  assert.ok(track&&deck)
  assert.ok(under&&downstream)
})
