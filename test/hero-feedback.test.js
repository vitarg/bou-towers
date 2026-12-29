import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Battle, route } from '../src/battle.js'
import { draw } from '../src/effects.js'
import { createTower } from '../src/towers.js'
import './load-towers.js'

// Record the overlay without a browser. Keep the wave open while the timers run.
function scene(kind,painted=true) {
  const b=new Battle(2,undefined,painted)
  b.selectHero(kind)
  b.start()
  b.queue=[{at:50}]
  const screen=(x,y,z)=>[400+32*x,240+24*z-22*y]
  let frame
  const ctx={
    save(){},restore(){},scale(){},rotate(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},
    fill(){},stroke(){},fillRect(){},setLineDash(){},quadraticCurveTo(){},
    roundRect(...box){frame.box=box},
    measureText:()=>({width:150}),fillText(text){frame.labels.push(text)},
    translate(x,y){frame.positions.push([x,y])},
    arc(x,y,r){if(r===12)frame.rings.push([x,y])},
  }
  const view={
    b,ctx,painted,screen,scale:32,w:800,h:480,mapLeft:0,mapRight:800,mapTop:50,
    buildings:[],fx:[],land:{chimneys:[],heroY:()=>0,groundY:()=>0},
    render(){},position:p=>p,badge:(p,d)=>screen(p.x,.3,p.z+d),
  }
  function render(ui={}) {
    frame={labels:[],rings:[],positions:[]}
    draw(view,ui,0)
    return frame
  }
  function advance(ticks) {
    for(let i=0;i<ticks;i++)b.tick()
  }
  return {b,view,render,advance}
}

test('Отсчёт над Зелимханом останавливается на паузе и исчезает раньше перезарядки',()=>{
  const {b,render,advance}=scene('zelimkhan')
  b.useSkill(0)
  for(let n=6;n>0;n--) {
    assert.deepEqual(render().labels,[`Бег и стрельба ×2 · ${n} с`])
    b.paused=true
    advance(60)
    assert.deepEqual(render().labels,[`Бег и стрельба ×2 · ${n} с`])
    b.paused=false
    advance(60)
  }
  assert.deepEqual(render().labels,[])
  assert.equal(Math.round(b.hero.cooldowns[0]),18)
})

test('На узком экране подпись остаётся в кадре и не накрывает знамя',()=>{
  const {b,view,render}=scene('zelimkhan')
  b.useSkill(0)
  view.w=view.mapRight=320
  for(const [x,y] of [[12,185],[310,185],[15,63],[160,63],[280,63]]) {
    view.screen=(_,height)=>[x,y+(1.83-height)*22]
    const [left,top,w,h]=render().box
    assert.ok(left>=0 && left+w<=view.w && top>=view.mapTop && top+h<=view.h)
    assert.ok(top+h<y-28 || top>y || left>x+13 || left+w<x-13)
  }
})

test('Горная тропа меняет скорость бега, а время Ускорения и темп стрельбы остаются прежними',()=>{
  const {b,render,advance}=scene('zelimkhan')
  b.useSkill(0)
  advance(60)
  assert.ok(b.useSkill(1,{x:0,z:0}))
  assert.deepEqual(render().labels,['Бег ×3, огонь ×2 · 5 с'])
  advance(120)
  assert.deepEqual(render().labels,['Бег и стрельба ×2 · 3 с'])
})

test('Колокольчики только над флагами усиленных башен в обоих видах карты',()=>{
  for(const painted of [false,true]) {
    const {b,view,render,advance}=scene('idris',painted)
    const poles=[]
    for(const [id,kind] of [[5,'archer'],[7,'cannon'],[8,'rifle']]) {
      b.build(id,kind)
      if(id===5)b.upgrade(id)
      const {x,z,tower}=b.pads[id]
      const model=view.buildings[id]=createTower(kind,!!tower.level,id)
      model.root.position.set(x,.259,z)
      model.setPainted(painted)
      model.animate(1,.8,0)
      const p=model.banner.getWorldPosition(new Vector3())
      poles.push(view.screen(p.x,p.y,p.z))
    }
    b.useSkill(0)
    const {positions,rings}=render()
    assert.equal(rings.length,2)
    for(const [x,y] of poles.slice(0,2)) {
      assert.ok(positions.some(([u,v])=>u===x && v<y-12))
    }
    advance(360)
    assert.equal(render().rings.length,0)
  }
})

test('Кружки «Метки» следуют за врагами в зоне ещё одну боевую секунду',()=>{
  const {b,view,render,advance}=scene('idris')
  b.roads=[route([[0,0],[20,0]])]
  for(const progress of [0,6]) {
    b.spawn({kind:'infantry',path:0})
    b.enemies.at(-1).progress=progress
  }
  advance(1)
  const target={x:0,z:0}, [enemy]=b.enemies
  const expected=()=>[view.screen(enemy.x,0,enemy.z)]
  assert.deepEqual(render({aiming:true,target}).rings,expected())
  b.useSkill(1,target)
  advance(59)
  b.paused=true
  advance(60)
  assert.deepEqual(render().rings,expected())
  b.paused=false
  advance(1)
  assert.deepEqual(render().rings,[])
  assert.ok(b.hero.area)
})
