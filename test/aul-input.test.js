import assert from 'node:assert/strict'
import test from 'node:test'
import { AulBattle } from '../src/aul/battle.js'
import { createInput } from '../src/aul/input.js'

function setup() {
  const battle = new AulBattle()
  const view = new EventTarget()
  const buttons = {}
  const knob = {style:{}}
  const root = {
    ownerDocument:{defaultView:view},
    querySelector(selector) {
      const name = selector.split('"')[1]
      return buttons[name] ??= Object.assign(new EventTarget(), {
        querySelector:() => knob,
        setPointerCapture() {},
        getBoundingClientRect:() => ({left:0,top:0,right:100,bottom:100,width:100}),
      })
    },
  }
  let playing = true
  const input = createInput(root, () => battle, () => { playing = false }, () => playing)
  function key(code,type='keydown',repeat=false) {
    view.dispatchEvent(Object.assign(new Event(type),{code,repeat}))
  }
  function pointer(name,type,pointerId,clientX=50,clientY=50) {
    buttons[name].dispatchEvent(Object.assign(new Event(type),{pointerId,clientX,clientY,button:0}))
  }
  function ticks(n) {
    for (let i=0;i<n;i++) input.tick()
  }
  const mill = battle.sites.find(s => s.kind === 'mill')
  function visit(site=mill) {
    Object.assign(battle.hero,{x:site.x,z:site.z-1})
  }
  return {battle,view,input,key,pointer,ticks,visit,mill,resume:() => { playing = true }}
}

test('От двора до второго утра только клавишами, с покупкой на краю дороги', () => {
  const {battle,input,key,ticks}=setup()
  function hold(code,n) {
    key(code)
    ticks(n)
    key(code,'keyup')
  }
  hold('KeyR',1)
  hold('KeyS',70)
  hold('KeyA',120)
  hold('KeyE',40)
  assert.equal(battle.gold,2)
  hold('KeyA',34)
  hold('KeyE',40)
  assert.equal(battle.gold,0)
  hold('KeyR',1)
  hold('KeyD',19)
  ticks(360)
  assert.ok(battle.guards.every(g=>Math.hypot(g.x-battle.hero.x,g.z-battle.hero.z)>1))
  hold('Space',60)
  assert.equal(battle.phase,'dusk')
  input.reset()
  ticks(60*60)
  assert.equal(battle.phase,'morning')
  assert.equal(battle.gold,5)
})

test('Одна оплата за 36 шагов, одновременный пробел не запускает ночь', () => {
  const {battle,input,key,ticks,visit} = setup()
  visit()
  key('KeyE')
  key('Space')
  ticks(18)
  assert.equal(input.holding,'buy')
  assert.equal(input.progress,.5)
  ticks(17)
  assert.equal(battle.gold,6)
  ticks(1)
  assert.equal(battle.gold,2)
  visit(battle.sites.find(s => s.kind === 'gate'))
  key('KeyE','keydown',true)
  ticks(60)
  assert.equal(battle.gold,2)
  assert.equal(battle.phase,'day')
  key('KeyE','keyup')
  key('KeyE')
  ticks(36)
  assert.equal(battle.gold,0)
})

test('Отпускание, смена цели, цены, кошелька и отъезд отменяют покупку', () => {
  for (const reason of ['release','site','price','gold','ride']) {
    const {battle,input,key,ticks,visit,mill} = setup()
    visit()
    key('KeyE')
    ticks(10)
    if (reason === 'release') key('KeyE','keyup')
    if (reason === 'site') visit(battle.sites.find(s => s.kind === 'tower'))
    if (reason === 'price') mill.price--
    if (reason === 'gold') battle.gold = 3
    if (reason === 'ride') key('KeyD')
    ticks(30)
    assert.equal(input.holding,null,reason)
    assert.equal(battle.gold,reason === 'gold' ? 3 : 6,reason)
  }
})

test('После паузы конь стоит и удержание надо начать заново', () => {
  const {battle,input,key,ticks,visit,resume} = setup()
  visit()
  key('KeyE')
  ticks(35)
  key('ArrowRight')
  key('KeyP')
  const time = battle.time
  ticks(60)
  assert.equal(battle.time,time)
  assert.equal(input.progress,0)
  resume()
  key('KeyE','keydown',true)
  ticks(60)
  assert.equal(battle.hero.speed,0)
  assert.equal(battle.gold,6)
})

test('Ночь требует секунды удержания, прицел требует нового нажатия', () => {
  const {battle,input,key,ticks} = setup()
  let shots = 0
  battle.shoot = () => shots++
  key('Space')
  ticks(59)
  assert.equal(input.holding,'night')
  assert.equal(battle.phase,'day')
  ticks(1)
  assert.equal(battle.phase,'dusk')
  assert.equal(input.holding,null)
  key('KeyE')
  ticks(120)
  assert.equal(battle.phase,'night')
  key('KeyE','keydown',true)
  assert.equal(shots,0)
  key('KeyE','keyup')
  key('KeyE')
  assert.equal(shots,1)
})

test('Галоп по диагонали сохраняет скорость, потеря фокуса сбрасывает клавиши', () => {
  const {battle,key,ticks,view} = setup()
  const {x,z} = battle.hero
  key('KeyA')
  key('ArrowUp')
  key('ShiftLeft')
  ticks(1)
  assert.ok(Math.abs((x-battle.hero.x)*60 - 5/Math.SQRT2)<1e-8)
  assert.ok(Math.abs((z-battle.hero.z)*60 - 5/Math.SQRT2)<1e-8)
  view.dispatchEvent(new Event('blur'))
  ticks(1)
  assert.equal(battle.hero.speed,0)
})

test('Стик и приказ работают двумя пальцами, отмена касания сбрасывает ввод', () => {
  const {battle,input,pointer,ticks} = setup()
  pointer('stick','pointerdown',1,20)
  pointer('order','pointerdown',2)
  pointer('order','pointerup',2)
  ticks(1)
  assert.ok(battle.following)
  assert.ok(Math.abs(battle.hero.speed-3.5)<1e-8)
  pointer('stick','pointermove',1,0)
  pointer('night','pointerdown',3)
  ticks(1)
  assert.ok(Math.abs(battle.hero.speed-5)<1e-8)
  pointer('night','pointercancel',3)
  ticks(60)
  assert.equal(input.holding,null)
  assert.equal(battle.phase,'day')
  assert.equal(battle.hero.speed,0)
})

test('Уход пальца, потеря захвата и поворот экрана отменяют покупку', () => {
  for (const event of ['pointermove','lostpointercapture','resize']) {
    const {battle,input,pointer,ticks,visit,view} = setup()
    visit()
    pointer('buy','pointerdown',1)
    ticks(35)
    assert.equal(input.holding,'buy')
    if (event === 'resize') view.dispatchEvent(new Event(event))
    else pointer('buy',event,1,110)
    ticks(1)
    assert.equal(battle.gold,6)
    assert.equal(input.holding,null)
  }
})
