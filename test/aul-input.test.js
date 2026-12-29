import assert from 'node:assert/strict'
import test from 'node:test'
import { AulBattle } from '../src/aul/battle.js'
import { createInput } from '../src/aul/input.js'
import { createMotion } from '../src/aul/motion.js'
import { income, onTrail, trailX } from '../src/aul/map.js'

function setup(camera) {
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
  const input = createInput(root, () => battle, () => { playing = false }, () => playing, camera)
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

test('Стик с небольшим отклонением в сторону ведёт от ворот до ворот за 3–4 секунды', () => {
  for(const side of [-1,1]) {
    const {battle,pointer,ticks}=setup()
    const {hero}=battle
    Object.assign(hero,{x:-1,z:side*5})
    pointer('stick','pointerdown',1,41,50-side*50)
    let crossed=false
    while(battle.time<4 && side*hero.z> -4.8) {
      ticks(1)
      if(onTrail(hero)) {
        crossed=true
        assert.ok(Math.abs(hero.x-trailX(hero.z))<=.78+1e-8)
      }
    }
    assert.ok(crossed)
    assert.ok(side*hero.z<=-4.8 && battle.time>=3 && battle.time<=4)
  }
})

test('После ранения конь сразу выходит с тропы и не катится дальше после перевязки', () => {
  const {battle,key,ticks}=setup()
  const {hero}=battle
  Object.assign(hero,{x:0,z:5})
  key('ShiftLeft')
  key('KeyW')
  ticks(25)
  assert.ok(onTrail(hero))
  const z=hero.z
  Object.assign(hero,{hp:0,wounded:8})
  ticks(1)
  assert.ok(Math.abs(hero.z-z-5*.56/60)<1e-8)
  assert.equal(hero.lean,0)
  key('KeyW','keyup')
  ticks(480)
  assert.equal(hero.hp,hero.maxHp)
  assert.equal(hero.speed,0)
  assert.equal(hero.x,8)
  assert.equal(hero.z,0)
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

test('При наклоне коня отрисовка сохраняет выбранного врага и время удара', () => {
  const {battle,key,ticks}=setup()
  const motion=createMotion()
  key('KeyA')
  ticks(6)
  const {hero}=battle
  const enemy={x:hero.x-2,z:0,hp:32,speed:0,yaw:0}
  battle.enemies=[enemy]
  battle.mark=enemy
  const speed=hero.speed
  motion.beforeTick(battle)
  key('KeyS')
  ticks(1)
  hero.lastCharge=battle.time
  enemy.lastHit=battle.time
  const frame=motion.sample(battle,1/120)
  assert.equal(frame.hero.actor,hero)
  assert.ok(hero.lean<0)
  assert.equal(frame.hero.lean,hero.lean/2)
  assert.equal(frame.hero.speed,(speed+hero.speed)/2)
  assert.equal(frame.hero.lastCharge,battle.time)
  assert.equal(frame.target,frame.enemies[0])
  assert.equal(frame.mark,frame.target)
  assert.equal(frame.mark.actor,enemy)
  assert.equal(frame.mark.lastHit,battle.time)
})

test('Q и V меняют цель и камеру один раз за нажатие без остановки галопа', () => {
  let views=0, targets=0
  const {battle,key,ticks}=setup(()=>views++)
  battle.cycleTarget=()=>targets++
  battle.startNight()
  ticks(120)
  key('ShiftLeft')
  key('KeyS')
  ticks(7)
  const {z}=battle.hero
  for(let n=1;n<=2;n++) {
    for(const code of ['KeyQ','KeyV']) {
      key(code)
      key(code,'keydown',true)
      ticks(4)
      key(code,'keyup')
    }
    assert.equal(targets,n)
    assert.equal(views,n)
    assert.ok(Math.abs(battle.hero.z-z-n*8*5/60)<1e-8)
  }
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
  key('KeyA')
  key('ArrowUp')
  key('ShiftLeft')
  let speed=0
  for(let i=0;i<6;i++) {
    ticks(1)
    assert.ok(battle.hero.speed>speed && battle.hero.speed<5)
    speed=battle.hero.speed
  }
  const {x,z} = battle.hero
  ticks(1)
  assert.ok(Math.abs((x-battle.hero.x)*60 - 5/Math.SQRT2)<1e-8)
  assert.ok(Math.abs((z-battle.hero.z)*60 - 5/Math.SQRT2)<1e-8)
  const stop = {...battle.hero}
  view.dispatchEvent(new Event('blur'))
  assert.equal(battle.hero.speed,0)
  ticks(1)
  assert.equal(battle.hero.x,stop.x)
  assert.equal(battle.hero.z,stop.z)
  assert.equal(battle.hero.speed,0)
})

test('Конь плавно закладывает поворот в обе стороны и после отпускания быстро останавливается', () => {
  for(const side of [-1,1]) {
    const {battle,key,ticks}=setup()
    const {hero}=battle
    const turn=side>0?'KeyS':'KeyW'
    key('ShiftLeft')
    key('KeyA')
    ticks(7)
    const {x,z,yaw}=hero
    key('KeyA','keyup')
    key(turn)
    ticks(4)
    assert.ok(hero.x<x && side*(hero.z-z)>0)
    assert.ok(side*(hero.yaw-yaw)>0 && side*(hero.yaw-yaw)<Math.PI/2)
    assert.ok(side*hero.lean<0 && Math.abs(hero.lean)<=.16)
    ticks(18)
    assert.ok(Math.abs(hero.lean)<.002)
    const start=hero.z
    key(turn,'keyup')
    ticks(1)
    assert.ok(hero.speed>0 && hero.speed<5)
    ticks(4)
    assert.equal(hero.speed,0)
    assert.equal(hero.lean,0)
    assert.ok(side*(hero.z-start)>0 && Math.abs(hero.z-start)<.15)
  }
})

test('Пауза и поворот экрана сразу прекращают движение, наклон и разгон для атаки', () => {
  for(const reason of ['pause','resize']) {
    const {battle,key,ticks,view,resume}=setup()
    const {hero}=battle
    key('KeyW')
    ticks(6)
    key('KeyA')
    ticks(1)
    const motion=createMotion()
    motion.beforeTick(battle)
    ticks(1)
    assert.ok(hero.lean && hero.speed)
    hero.run=1
    const {x,z}=hero
    if(reason==='pause') key('Escape')
    else view.dispatchEvent(new Event('resize'))
    assert.equal(hero.speed,0)
    assert.equal(hero.lean,0)
    assert.equal(hero.run,0)
    const frame=motion.sample(battle,1/120)
    assert.equal(frame.hero.speed,0)
    assert.equal(frame.hero.lean,0)
    assert.equal(frame.hero.x,x)
    assert.equal(frame.hero.z,z)
    resume()
    ticks(10)
    assert.equal(hero.x,x)
    assert.equal(hero.z,z)
  }
})

test('Стик и приказ работают двумя пальцами, отмена касания сбрасывает ввод', () => {
  const {battle,input,pointer,ticks} = setup()
  pointer('stick','pointerdown',1,20)
  pointer('order','pointerdown',2)
  pointer('order','pointerup',2)
  ticks(1)
  assert.ok(battle.following)
  assert.ok(battle.hero.speed>0 && battle.hero.speed<3.5)
  ticks(4)
  assert.ok(Math.abs(battle.hero.speed-3.5)<1e-8)
  pointer('stick','pointermove',1,0)
  pointer('night','pointerdown',3)
  ticks(1)
  assert.ok(battle.hero.speed>3.5 && battle.hero.speed<5)
  ticks(1)
  assert.ok(Math.abs(battle.hero.speed-5)<1e-8)
  pointer('night','pointercancel',3)
  assert.equal(battle.hero.speed,0)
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
