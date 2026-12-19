import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, PerspectiveCamera, Vector3} from 'three'
import {Battle} from '../src/battle.js'
import {View} from '../src/view.js'
import {createTower} from '../src/towers.js'
import {frameValley,lenses} from '../src/argun/framing.js'

function setup(w,h,index=0){
  const v=Object.assign(Object.create(View.prototype),{
    w,h,b:new Battle(index),compact:w<960,vertical:w<h,painted:true,
    camera:new PerspectiveCamera(34,w/h,.2,240),
    distance:h>w?75:40.5,center:new Vector3(0,0,-.45),zoom:1,
    scene:{fog:{}},hud:{classList:{toggle(){}}},
  })
  if(v.compact)v.camera.setViewOffset(w,h,12,-35,w,h)
  v.move()
  return v
}

test('Пролёт и возвращение к аулу стыкуются с игровой камерой без сдвига кадра',()=>{
  for(const index of [0,1])for(const [w,h] of [[1440,900],[390,844],[844,390],[320,568],[768,1024]]){
    const v=setup(w,h,index),lens=new PerspectiveCamera(38,1,.12,240)
    for(const [shot,name] of lenses(index).entries()){
      if(name==='field'||name==='portrait')continue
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

test('Оба моста и каскад остаются в кадре при переходе из заставки к бою',()=>{
  const sizes=[[1440,900],[390,844],[412,915],[768,1024],[320,720],[844,390],[2560,1080]]
  for(const [w,h] of sizes){
    const v=setup(w,h,1),lens=new PerspectiveCamera(38,1,.12,240)
    const [vx,vz]=v.b.map.village
    assert.ok(v.b.build(1,'cannon'))
    assert.ok(v.b.build(4,'rifle'))
    assert.ok(v.b.build(7,'archer'))
    const subjects={
      crossings:[[-12.05,.32,-6.58],[-9.92,.36,5.29],[-2.08,3.8,-10.65]],
      stone:[[-13.76,.74,-7.52],[-10.75,.74,-5.39],[-12.05,-.38,-5.5]],
      ford:[[-8.01,.75,5.7],[-12.01,.76,4.90],[-9.92,-.38,6.23]],
      falls:[[-3.54,4.12,-10.57],[-.65,2.1,-9.6],[-2.45,-.58,-7.81]],
      tower:[[vx,2.4,vz]],
    }
    for(const [name,targets] of Object.entries(subjects)){
      const shot=lenses(1).indexOf(name),won=name==='tower'
      const steps=won||name==='crossings'?48:0
      for(const q of [0,1.57,3.14,4.71])for(let i=0;i<=steps;i++){
        frameValley(v,lens,shot,won,i/48,q)
        lens.updateMatrixWorld()
        assert.ok(Math.abs(lens.matrixWorld.elements[1])<1e-6)
        for(const target of targets){
          const p=new Vector3(...target).project(lens)
          assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z<1,`${name} ${w}×${h}, t=${i/48}, ${p.toArray()}`)
        }
      }
    }
  }
})

test('При взлёте от Брода камера проходит выше скалы и трёх елей на ближнем берегу',()=>{
  const lens=new PerspectiveCamera(38,1,.12,240)
  for(const [w,h] of [[1440,900],[390,844],[768,1024],[320,727],[844,390]]){
    const v=setup(w,h,1)
    for(const shot of ['crossings','ford']){
      const index=lenses(1).indexOf(shot)
      for(const q of [0,1.57,3.14,4.71])for(let i=0;i<=80;i++){
        frameValley(v,lens,index,false,i/240,q)
        const {x,y,z}=lens.position
        const camera=`${shot} ${w}×${h}, t=${i/240}`
        if(z>13.3 && x> -11.5 && x< -10.12)assert.ok(y>3,`rock: ${camera}`)
        if(z>14.48 && x> -11.93 && x< -9.2)assert.ok(y>4.8,`trees: ${camera}`)
      }
    }
  }
})

test('При возвращении в аул камера проходит над крышами и флагами построенных башен',()=>{
  let top=0
  for(const kind of ['archer','rifle','cannon'])for(const upgraded of [false,true]){
    const {root}=createTower(kind,upgraded)
    root.position.y=.259
    top=Math.max(top,new Box3().setFromObject(root,true).max.y)
  }
  const lens=new PerspectiveCamera(38,1,.12,240)
  const shot=lenses(1).indexOf('tower')
  for(const [w,h] of [[1440,900],[390,844],[768,1024],[844,390]]){
    const v=setup(w,h,1)
    assert.ok(v.b.build(5,'rifle') && v.b.build(7,'rifle'))
    for(const won of [false,true])for(const q of [0,1.57,3.14,4.71]){
      for(let i=0;i<=(won?80:0);i++){
        frameValley(v,lens,shot,won,i/80,q)
        assert.ok(lens.position.y-lens.near>top,`${w}×${h}, t=${i/80}`)
      }
    }
  }
})
