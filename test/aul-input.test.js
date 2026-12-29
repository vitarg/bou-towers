import assert from 'node:assert/strict'
import test from 'node:test'
import { AulBattle } from '../src/aul/battle.js'
import { createInput } from '../src/aul/input.js'
import { createMotion } from '../src/aul/motion.js'
import { income, onTrail } from '../src/aul/map.js'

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
    Object.assign(battle.hero,{x:site.x,z:Math.sign(site.z)*5.2})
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
  ticks(120)
  key('ShiftLeft')
  // Ride through the shortcut for each change of front.
  for(let i=0;i<60*90 && battle.phase!=='morning';i++){
    for (const [second,code] of [[13,'KeyW'],[25,'KeyS'],[37,'KeyW']]){
      if(i===60*second) key(code)
      if(i===60*(second+3)) key(code,'keyup')
    }
    if(battle.target && !battle.hero.cooldown){
      key('KeyE')
      key('KeyE','keyup')
    }
    ticks(1)
  }
  assert.equal(battle.phase,'morning')
  assert.equal(battle.gold,5)
})

test('Для укрепления ворот нужно отпустить действие и заплатить отдельно', () => {
  const {battle,key,ticks,visit}=setup()
  const gate=battle.sites.find(s=>s.kind==='gate')
  visit(gate)
  key('KeyE')
  ticks(100)
  assert.equal(gate.hp,80)
  assert.equal(gate.price,3)
  assert.equal(battle.gold,4)
  key('KeyE','keyup')
  key('KeyE')
  ticks(36)
  assert.equal(gate.hp,150)
  assert.equal(gate.maxHp,150)
  assert.equal(battle.gold,1)
  assert.equal(battle.buy(gate),false)
})

test('Второй этаж приносит доход только уцелевшему дому до ремонта', () => {
  const {battle,visit}=setup()
  const houses=battle.sites.filter(s=>s.kind==='house')
  for(const house of houses){
    visit(house)
    assert.equal(income(house),1)
    assert.ok(battle.buy(house))
    assert.equal(income(house),2)
    assert.equal(battle.buy(house),false)
  }
  assert.equal(battle.gold,0)
  houses[0].hp=0
  houses[1].hp=1
  battle.dawn()
  assert.deepEqual(battle.income.houses,[0,2])
  assert.equal(battle.gold,3)
  assert.equal(income(houses[0]),2)
})

test('У ворот можно свернуть на тропу и продолжить движение при смене фазы', () => {
  const {battle,input,key,ticks}=setup()
  Object.assign(battle.hero,{x:-1,z:5})
  key('KeyW')
  ticks(32)
  assert.ok(onTrail(battle.hero))
  const z=battle.hero.z
  input.cancelHold()
  ticks(1)
  assert.ok(battle.hero.z<z)
})

test('Между шагами боя конь и отряд плавно движутся без изменения координат симуляции', () => {
  const {battle,key,ticks}=setup()
  const motion=createMotion()
  key('KeyA')
  key('KeyR')
  const initial=battle.hero.x
  const guard=battle.guards[0].x
  motion.beforeTick(battle)
  ticks(1)
  const current=battle.hero.x
  const half=motion.sample(battle,1/120)
  assert.equal(half.hero.x,(initial+current)/2)
  assert.equal(half.guards[0].x,(guard+battle.guards[0].x)/2)
  assert.ok(Math.abs(half.time-1/120)<1e-10)
  assert.equal(current,battle.hero.x)
  motion.beforeTick(battle)
  ticks(1)
  assert.equal(motion.sample(battle,0).hero.x,current)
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
