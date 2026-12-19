import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Vector3} from 'three'
import {Battle} from '../src/battle.js'
import {View} from '../src/view.js'
import {frameValley} from '../src/argun/framing.js'

function setup(w,h){
  const v=Object.assign(Object.create(View.prototype),{
    w,h,b:new Battle(0),compact:w<960,vertical:w<h,painted:true,
    camera:new PerspectiveCamera(34,w/h,.2,240),
    distance:h>w?75:40.5,center:new Vector3(0,0,-.45),zoom:1,
    scene:{fog:{}},hud:{classList:{toggle(){}}},
  })
  if(v.compact)v.camera.setViewOffset(w,h,12,-35,w,h)
  v.move()
  return v
}

test('Пролёт и возвращение к аулу стыкуются с игровой камерой без сдвига кадра',()=>{
  for(const [w,h] of [[1440,900],[390,844],[844,390],[320,568]]){
    const v=setup(w,h),lens=new PerspectiveCamera(38,1,.12,240)
    for(const shot of [0,1,2]){
      for(const win of [false,true]){
        const focus=frameValley(v,lens,shot,win,1,3)
        assert.equal(focus,v.distance)
        lens.updateMatrixWorld()
        for(const {x,z} of v.b.pads){
          const p=new Vector3(x,.13,z)
          const gap=p.clone().project(lens).distanceTo(p.project(v.camera))
          assert.ok(gap<1e-10,`shift ${w}×${h}, shot ${shot}: ${gap}`)
        }
      }
    }
  }
})

test('При повороте поля на телефоне сохраняется горизонт и аул остаётся в кадре',()=>{
  for(const [w,h] of [[390,844],[412,915],[768,1024],[320,480]]){
    const v=setup(w,h),lens=new PerspectiveCamera(38,1,.12,240)
    const [x,z]=v.b.map.village
    for(const won of [false,true])for(const q of [0,1.57,3.14,4.71]){
      for(let i=0;i<=60;i++){
        frameValley(v,lens,0,won,i/60,q)
        lens.updateMatrixWorld()
        assert.ok(Math.abs(lens.matrixWorld.elements[1])<1e-6)
        const p=new Vector3(x,2.4,z).project(lens)
        assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1,`village ${w}×${h}, t=${i/60}, ${p.toArray()}`)
      }
    }
  }
})

test('Когда берег занят башней, обе опоры моста видны и на телефоне',()=>{
  for(const [w,h] of [[1440,900],[390,844],[844,390],[320,568],[2560,1080]]){
    const v=setup(w,h),lens=new PerspectiveCamera(38,1,.12,240)
    assert.ok(v.b.build(0,'rifle'))
    for(const q of [0,1.57,3.14,4.71]){
      frameValley(v,lens,1,false,0,q)
      lens.updateMatrixWorld()
      for(const [x,z] of [[-12.488,-4.972],[-11.381,-5.017]]){
        for(const y of [-.65,.42]){
          const p=new Vector3(x,y,z).project(lens)
          assert.ok(Math.abs(p.x)<.98 && Math.abs(p.y)<.98 && p.z<1)
        }
      }
    }
  }
})
