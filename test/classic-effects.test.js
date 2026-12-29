import test from 'node:test'
import assert from 'node:assert/strict'
import { draw } from '../src/effects.js'
import { arrowLength } from '../src/arrow.js'

// Keep the real event timing and projection. Record only the overlay commands.
const gradient=()=>({addColorStop(){}})
const brush={createRadialGradient:gradient,fillRect(){}}
globalThis.document={createElement:()=>({getContext:()=>brush})}
test.after(()=>{delete globalThis.document})

function scene(fx=[],shots=[]) {
  let frame
  const stack=[]
  const ctx={
    globalAlpha:1,createRadialGradient:gradient,
    save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},
    beginPath(){},moveTo(){},lineTo(){},fill(){},strokeText(){},
    translate(x,y){frame.points.push([x,y])},rotate(a){frame.angles.push(a)},
    fillRect(...rect){frame.rects.push(rect)},arc(x,y,r){frame.balls.push([x,y,r])},
    drawImage(_,x,y,w,h){frame.puffs.push([x+w/2,y+h/2,w,this.globalAlpha])},
    fillText(label,x,y){frame.labels.push([label,x,y,this.globalAlpha])},
  }
  const view={
    b:{pads:[],enemies:[],shots},ctx,fx,scale:32,unit:()=>32,
    mapLeft:-320,mapRight:320,mapTop:-240,mapBottom:240,
    render(){},position:p=>p,targetY:()=>.63,
    land:{chimneys:[],groundY:()=>0},screen:(x,y,z)=>[x*32,(z-y)*32],
  }
  function render(time){
    view.time=time
    frame={puffs:[],rects:[],angles:[],points:[],balls:[],labels:[]}
    draw(view,{},0)
    assert.equal(ctx.globalAlpha,1)
    assert.equal(stack.length,0)
    return frame
  }
  return {view,render}
}

test('Стрела поворачивается вдоль дуги и сохраняет длину на разной дальности',()=>{
  const from={x:0,y:.63,z:0},target={x:2,z:0}
  const shot={from,target,tower:{kind:'archer'},time:0,flight:.23}
  const {render}=scene([{type:'fire',kind:'archer',t:0,...from}],[shot])
  assert.ok(render(.03).angles[0]<0)
  for(const x of [2,4.8]){
    target.x=x
    const frame=render(shot.flight/2)
    assert.equal(frame.puffs.length,0)
    assert.ok(Math.abs(frame.rects[0][0]+arrowLength*32)<1e-6)
    assert.deepEqual(frame.points[0],[x*16,-1.08*32])
  }
  assert.ok(render(.2).angles[0]>0)
})

test('Пороховой дым уходит по стволу, повтор кадра и экономный режим не двигают выстрел',()=>{
  for(const sign of [-1,1]){
    const muzzle=Object.freeze({type:'fire',kind:'rifle',t:0,x:0,y:2,z:0,yaw:sign*Math.PI/2})
    const {view,render}=scene([muzzle])
    const frame=render(.17)
    assert.ok(frame.puffs.length>0&&frame.puffs.every(([x])=>sign*x>0))
    assert.deepEqual(render(.17),frame)
    view.lowDetail=true
    const cheap=render(.17)
    assert.ok(cheap.puffs.length<frame.puffs.length)
    assert.deepEqual(cheap.puffs[0],frame.puffs[0])
    assert.equal(render(.8).puffs.length,0)
    assert.equal(view.fx.length,0)
  }
})

test('Ядро падает к земле под целью, дым поднимается с места удара и гаснет',()=>{
  const from={x:-3,y:2,z:0},target={x:0,z:0}
  const shot={from,target,tower:{kind:'cannon'},time:0,flight:.34,splash:1.65}
  const hit=Object.freeze({type:'blast',t:.34,x:0,z:0,y:1.18,range:shot.splash})
  const {view,render}=scene([hit],[shot])
  const end=render(.34)
  assert.ok(Math.abs(end.balls[0][1]+.14*32)<1e-6)
  assert.ok(Math.abs(end.puffs.at(-1)[1]-end.balls[0][1])<1e-6)
  view.b.shots.length=0
  const rising=render(.54)
  assert.ok(rising.puffs.some(([,y])=>y<end.balls[0][1]))
  assert.equal(render(1.35).puffs.length,0)
})

test('При улучшении пыль падает сверху, при сносе обломки быстро освобождают площадку',()=>{
  const site={type:'dust',x:0,y:.3,z:0,t:0}
  const build=scene([{...site,action:'build'}]).render(.17)
  const upgrade=scene([{...site,action:'upgrade',y:3}]).render
  const sell=scene([{...site,action:'sell'}]).render
  assert.ok(build.puffs.length>0&&!build.rects.length)
  assert.ok(upgrade(.17).puffs[0][1]<upgrade(.44).puffs[0][1])
  assert.ok(sell(.17).rects.length>0)
  assert.equal(sell(.5).puffs.length,0)
})

test('Награда ждёт попадания, поднимается и плавно исчезает в обоих режимах',()=>{
  for(const painted of [false,true]){
    const {view,render}=scene([{type:'text',x:0,y:1.5,z:0,t:.06,text:'+3'}])
    view.painted=painted
    assert.equal(render(.04).labels.length,0)
    const start=render(.06).labels[0],end=render(.97).labels[0]
    assert.equal(start[0],'+3')
    assert.ok(end[2]<start[2]&&end[3]>0&&end[3]<start[3])
    assert.equal(render(1.07).labels.length,0)
    assert.equal(view.fx.length,painted?1:0)
  }
})

test('У верхнего края карты три награды одного залпа остаются на отдельных строках',()=>{
  const {render}=scene(['+3','+6','+12'].map(text=>({type:'text',x:9.9,y:1,z:-6,t:0,text})))
  const {labels}=render(.24)
  assert.equal(labels.length,3)
  for(const [,x,y] of labels)assert.ok(x<310&&y>-234)
  assert.ok(labels[1][2]-labels[0][2]>14&&labels[2][2]-labels[1][2]>14)
})

test('Дым трубы начинается у крыши, редеет с высотой и требует меньше отрисовок на телефоне',()=>{
  const {view,render}=scene()
  view.land.chimneys.push({x:0,y:2,z:0})
  const puffs=render(.17).puffs
  assert.ok(puffs.every(([,y])=>y<-64))
  assert.ok(puffs.at(-1)[2]>puffs[0][2]&&puffs.at(-1)[3]<puffs[0][3])
  view.lowDetail=true
  assert.ok(render(.17).puffs.length<puffs.length)
})
