import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/battle.js'
import { maps, towers, units } from '../src/campaign.js'
import { restoreRun, runStorage, snapshot } from '../src/run-save.js'

function memory() {
  const data = new Map([['bou:done','2']])
  const runs = runStorage({
    getItem:key=>data.get(key) ?? null,
    setItem:(key,value)=>data.set(key,value),
    removeItem:key=>data.delete(key),
  })
  return {data,runs}
}

function finish(b) {
  for (let i=0; i<7200 && b.state==='active'; i++) b.tick()
  assert.notEqual(b.state,'active')
}

test('Подготовка сохраняет покупки, улучшения, продажи и выбор героя', () => {
  const {runs} = memory()
  const b = new Battle(2,event=>runs.save(b,event))
  b.selectHero('idris')
  b.build(2,'rifle')
  assert.equal(runs.load(2).pads[2].tower.level,0)
  b.upgrade(2)
  assert.equal(runs.load(2).pads[2].tower.level,1)
  b.sell(2)
  const saved = runs.load(2)
  assert.equal(saved.pads[2].tower,null)
  assert.equal(saved.gold,b.map.coins)
  assert.equal(saved.hero.kind,'idris')
  assert.equal(saved.opening,undefined)
})

test('Идрис, метка и таймеры возвращаются вместе с улучшениями и первой расстановкой', () => {
  const {runs} = memory()
  const b = new Battle(2,event=>runs.save(b,event))
  b.selectHero('idris')
  b.build(5,'rifle')
  b.upgrade(5)
  b.build(1,'archer')
  b.moveHero({x:4,z:2})
  b.tick(5)
  b.start()
  while (b.state==='active' && (b.queue.length || b.enemies.length>1)) b.tick()
  assert.ok(b.useSkill(0))
  assert.ok(b.useSkill(1,{x:2,z:5}))
  finish(b)
  assert.equal(b.wave,1)
  assert.ok(b.hero.areaTime>0 && b.hero.support>0)
  b.sell(1)
  b.build(2,'cannon')
  b.start()
  const before = snapshot(b,'wave')
  const serial = b.serial
  b.tick()
  b.sell(5)
  const restored = runs.load(2,()=>assert.fail('При загрузке не должно быть событий'))
  assert.equal(restored.state,'ready')
  assert.deepEqual(snapshot(restored),before)
  assert.equal(restored.serial,serial)
  assert.deepEqual(restored.hero.goal,{x:4,z:2})
  assert.deepEqual(restored.hero.area,b.hero.area)
  assert.equal(restored.refund(5),Math.floor((towers.rifle.price+towers.rifle.upgrade)*.75))
  assert.equal(restored.refund(2),towers.cannon.price)

  const replay = new Battle(2)
  assert.ok(replay.restore(restored.opening))
  assert.equal(replay.gold,maps[2].coins-towers.rifle.price-towers.rifle.upgrade-towers.archer.price)
  assert.equal(replay.pads[5].tower.level,1)
  assert.equal(replay.pads[1].tower.kind,'archer')
  assert.equal(replay.pads[2].tower,null)
})

test('Если после возврата к первой волне продать все башни, старая расстановка не останется', () => {
  const b = new Battle(0)
  b.build(2,'archer')
  b.start()
  const resumed = restoreRun(snapshot(b,'wave'),0)
  assert.equal(resumed.opening.cost,towers.archer.price)
  resumed.sell(2)
  resumed.start()
  assert.equal(resumed.opening,undefined)
})

test('Прорывы и герой второй главы сохраняются на границе волн', () => {
  const b = new Battle(1)
  b.build(2,'archer')
  b.start()
  finish(b)
  assert.ok(b.hp>0 && b.hp<b.map.hp)
  const restored = restoreRun(snapshot(b),1)
  assert.equal(restored.hp,b.hp)
  assert.equal(restored.serial,b.serial)
  assert.equal(restored.hero.kind,'zelimkhan')
  assert.deepEqual(snapshot(restored),snapshot(b))
})

test('Закрытие во время боя не сохраняет добычу и не повторяет награду за волну', () => {
  const {runs} = memory()
  const b = new Battle(0,event=>runs.save(b,event))
  b.build(2,'archer')
  const start = b.gold
  b.start()
  while (!b.kills && b.state==='active') b.tick()
  assert.ok(b.gold>start)
  b.build(1,'rifle')
  runs.save(b)
  const resumed = runs.load(0,event=>runs.save(resumed,event))
  assert.equal(resumed.wave,0)
  assert.equal(resumed.gold,start)
  assert.equal(resumed.kills,0)
  assert.equal(resumed.pads[1].tower,null)
  assert.equal(resumed.hero,null)
  assert.deepEqual(resumed.enemies,[])
  resumed.start()
  finish(resumed)
  const earned = start + resumed.kills*units.infantry.gold + resumed.map.bonus
  assert.equal(resumed.gold,earned)
  const next = runs.load(0,event=>runs.save(next,event))
  assert.equal(next.wave,1)
  assert.equal(next.gold,earned)
  next.start()
  next.tick()
  runs.save(next)
  assert.equal(runs.load(0).gold,earned)
})

test('Повреждённая, старая или недоступная партия удаляется без изменения открытых глав', () => {
  const {data,runs} = memory()
  const b = new Battle(2)
  b.build(1,'archer')
  b.start()
  const good = snapshot(b,'wave')
  const [site] = good.towers
  const invalid = [
    {version:0}, {index:3}, {index:-1}, {index:'2'}, {wave:b.map.waves.length}, {wave:1.5},
    {gold:'100'}, {gold:-1}, {gold:b.map.coins}, {hp:0}, {hp:b.map.hp+1}, {kills:-1},
    {hero:null}, {hero:{...good.hero,x:17}}, {hero:{...good.hero,kind:'unknown'}},
    {hero:{...good.hero,cooldowns:[0,'1']}}, {hero:{...good.hero,cooldowns:[25,0]}},
    {hero:{...good.hero,area:{x:1,z:2}}}, {towers:null}, {towers:[null]}, {towers:[site,site]},
    ...[{id:-1},{id:'1'},{id:b.pads.length},{kind:'unknown'},{kind:'toString'},{level:2},
      {level:true},{shots:-1},{kills:1},{cd:99}].map(change=>({towers:[{...site,...change}]})),
    {opening:{}}, {opening:[{...site,kind:'unknown'}]}, {opening:[site,site]},
    {opening:[0,1,2].map(id=>({id,kind:'cannon',level:1}))},
  ]
  for (const raw of ['','{','null','[]',...invalid.map(change=>JSON.stringify({...good,...change}))]) {
    data.set('bou:run',raw)
    assert.equal(runs.load(2),null,raw)
    assert.equal(data.has('bou:run'),false)
  }
  data.set('bou:run',JSON.stringify(good))
  assert.equal(runs.load(1),null)
  assert.equal(data.has('bou:run'),false)
  assert.equal(data.get('bou:done'),'2')
})

test('Победа, поражение и явный сброс очищают только партию', () => {
  const {runs,data} = memory()
  for (const result of ['won','lost']) {
    const b = new Battle(0,event=>runs.save(b,event))
    if (result==='won') b.wave=b.map.waves.length-1
    else b.hp=1
    b.start()
    assert.ok(data.has('bou:run'))
    if (result==='won') b.queue.length=0
    finish(b)
    assert.equal(b.state,result)
    assert.equal(data.has('bou:run'),false)
  }
  runs.save(new Battle(0))
  runs.clear()
  assert.deepEqual([...data],[['bou:done','2']])
})

test('При блокировке хранилища можно играть без сохранения', () => {
  const blocked = ()=>{throw new Error('Storage disabled')}
  const runs = runStorage({getItem:blocked,setItem:blocked,removeItem:blocked})
  assert.equal(runs.load(0),null)
  const b = new Battle(0,event=>runs.save(b,event))
  assert.ok(b.build(2,'archer'))
  assert.ok(b.start())
  runs.clear()
})
