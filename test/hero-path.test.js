import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, dist, step } from '../src/battle.js'
import { maps, towers } from '../src/campaign.js'

function walk(game, point) {
  assert.ok(game.moveHero(point))
  game.walkHero(10)
  assert.equal(game.hero.speed,0)
  assert.equal(dist(game.hero,game.hero.goal),0)
}

for (const [mode,speed] of [['Бег',5.2],['Ускорение',10.4],['Горная тропа',15.6]]) {
  test(`${mode} — одной командой через реку или вокруг аула без рывков на поворотах`,()=>{
    for (const [x,z,target] of [[-8,0,-16],[8,-4,16]]) {
      const game = new Battle(1)
      const start = {x,z}, end = {x:target,z}
      walk(game,start)
      assert.equal(dist(game.hero,start),0)
      game.start()
      if (speed===10.4) assert.ok(game.useSkill(0))
      assert.ok(speed===15.6 ? game.useSkill(1,end) : game.moveHero(end))
      const h = game.hero
      assert.deepEqual(h.goal,end)
      assert.ok(h.path.length>1)
      const length=h.path.reduce((d,p,i)=>d+dist(p,h.path[i-1]??start),0)
      const ticks=Math.ceil(length/(speed*step))
      for (let i=1;i<=ticks;i++) {
        const before={x:h.x,z:h.z}
        game.tick()
        assert.ok(dist(before,h)<=speed*step+1e-8)
        assert.equal(h.speed,i===ticks?0:speed)
        assert.equal(h.trail,speed===15.6 && i<ticks)
        assert.deepEqual(h.goal,end)
        if (x<0) {
          if (game.water.bank(h.x,h.z)<.35) assert.ok(game.roads[1].samples.some(p=>dist(h,p)<.76))
        } else if (h.x>9.7 && h.x<14.8) assert.ok(h.z>-1.67 || h.z<-7)
      }
      assert.equal(h.speed,0)
      assert.equal(dist(h,end),0)
      walk(game,start)
      assert.equal(dist(h,start),0)
    }
  })
}

// Points on the roads on opposite banks, outside both ends of each deck.
const crossings = [[],[[4,9.5],[1.5,7]],[[3.2,8.5],[.1,5.6]]]

for (const [index,map] of maps.entries()) for (const painted of [true,false]) {
  if (!map.hero) continue
  test(`${map.name}, ${painted?'Кино':'Классика'} — переход в обе стороны только по мостам`,()=>{
    const game = new Battle(index,undefined,painted)
    if (index===2) assert.ok(game.selectHero('idris'))
    const side = Math.sign(map.village[0])
    for (const [k,path] of game.roads.entries()) {
      // Neither endpoint is on the bridge approach.
      const z=k?3:-3.6, near={x:-7*side,z}, far={x:-15*side,z}
      Object.assign(game.hero,near)
      for (const goal of [far,near]) {
        assert.ok(game.moveHero(goal))
        let crossed=false
        for (let i=0;i<300 && dist(game.hero,goal)>0;i++) {
          game.tick()
          const h=game.hero
          if (game.water.bank(h.x,h.z)<.35) {
            assert.ok(path.samples.some(p=>dist(p,h)<.76))
            crossed=true
          }
        }
        assert.ok(crossed)
        assert.equal(dist(game.hero,goal),0)
      }
      const [from,to] = crossings[index][k]
      const a = path.at(from), b = path.at(to)
      Object.assign(game.hero,b)
      for (const point of [a,b]) {
        walk(game,point)
        assert.ok(dist(game.hero,point)<1e-8,`мост ${k}, x=${game.hero.x}`)
      }
      const middle = (from+to)/2
      walk(game,path.at(middle))
      for (const offset of [-1.05,1.05]) {
        walk(game,path.at(middle,offset))
        const distance = dist(game.hero,path.at(middle))
        assert.ok(distance>.6 && distance<.9)
        walk(game,path.at(middle))
        assert.ok(dist(game.hero,path.at(middle))<1e-8)
      }
    }
  })

  test(`${map.name}, ${painted?'Кино':'Классика'} — открытый вход, стены, дома и башня аула`,()=>{
    const game = new Battle(index,undefined,painted)
    const [vx,vz] = map.village
    const local = (x,z)=>({x:vx+Math.sign(vx)*x,z:vz+z})
    Object.assign(game.hero,local(0,4))
    const yard=local(0,1)
    assert.ok(game.moveHero(yard))
    let gate=false
    for (let i=0;i<200 && dist(game.hero,yard)>0;i++) {
      game.tick()
      const u=(game.hero.x-vx)*Math.sign(vx),v=game.hero.z-vz
      if (Math.abs(v-2.34)<.2) {
        assert.ok(u>-2.65 && u<-1.35)
        gate=true
      }
      assert.ok(Math.hypot(u+.44,v-1.698)>.6)
    }
    assert.ok(gate)
    assert.equal(dist(game.hero,yard),0)
    for (const point of [local(-2,3),local(-2,.9),local(-.3,.9)]) {
      walk(game,point)
      assert.ok(dist(game.hero,point)<1e-8)
    }
    walk(game,local(2,.9))
    const stop = (game.hero.x-vx)*Math.sign(vx)
    assert.ok(stop>.2 && stop<.6)
    walk(game,local(-.3,.9))
    walk(game,local(-.3,-2))
    assert.ok(game.hero.z-vz>-.35 && game.hero.z-vz<.25)
    walk(game,local(-.3,.9))
    walk(game,local(-2,1))
    walk(game,local(-2,4))
    assert.ok(dist(game.hero,local(-2,4))<1e-8)
  })
}

test('Щелчок по самой воде оставляет метку на своём берегу, новую команду можно дать на мосту',()=>{
  const game=new Battle(1)
  walk(game,{x:-8,z:0})
  walk(game,{x:-11,z:0})
  assert.ok(game.hero.x>-10 && game.hero.x<-9.5)
  game.start()
  assert.ok(game.useSkill(1,{x:-15,z:3}))
  for (let i=0;i<60 && game.water.bank(game.hero.x,game.hero.z)>0;i++) game.tick()
  assert.ok(game.water.bank(game.hero.x,game.hero.z)<=0)
  const back={x:-6,z:0}
  assert.ok(game.moveHero(back))
  assert.equal(game.hero.trail,false)
  assert.deepEqual(game.hero.goal,back)
  game.walkHero(10)
  assert.equal(dist(game.hero,back),0)
})

test('Башня на пути героя меняет маршрут, после продажи путь снова прямой',()=>{
  for (const kind of Object.keys(towers)) {
    const game=new Battle(1), pad=game.pads[5], h=game.hero
    const goal={x:pad.x+3,z:pad.z}
    game.moveHero(goal)
    assert.equal(h.path.length,1)
    game.tick()
    game.build(pad.id,kind)
    assert.ok(h.path.length>1)
    assert.deepEqual(h.goal,goal)
    game.sell(pad.id)
    assert.deepEqual(h.path,[goal])
    game.build(pad.id,kind)
    for(let i=0;i<110 && dist(h,goal)>0;i++){
      game.tick()
      assert.ok(Math.max(Math.abs(h.x-pad.x),Math.abs(h.z-pad.z))>towers[kind].width/2+.18)
    }
    assert.equal(dist(h,goal),0)
  }
})

test('Если башню поставили под героем, он сам выходит на свободное место',()=>{
  const game=new Battle(1), pad=game.pads[5], h=game.hero
  walk(game,pad)
  game.build(pad.id,'cannon')
  assert.equal(dist(h,pad),0)
  game.tick()
  assert.ok(Math.abs(dist(h,pad)-5.2*step)<1e-8)
  game.walkHero(1)
  assert.ok(Math.max(Math.abs(h.x-pad.x),Math.abs(h.z-pad.z))>towers.cannon.width/2+.2)
  assert.equal(dist(h,h.goal),0)
})

test('Приток у водопада перекрывает путь только там, где он есть',()=>{
  const game = new Battle(1)
  const point = {x:-2,z:-8}
  walk(game,{x:-2,z:0})
  walk(game,point)
  assert.ok(game.hero.z>-6.5 && game.hero.z<-5)
  game.setTerrain(false)
  walk(game,point)
  assert.equal(dist(game.hero,point),0)
  game.setTerrain(true)
  walk(game,{x:-2,z:0})
  assert.equal(game.hero.z,0)
})

test('Смена графики во время бега учитывает новый берег на оставшемся пути',()=>{
  const game = new Battle(1,undefined,false)
  walk(game,{x:-2,z:0})
  const point = {x:-2,z:-8}
  game.start()
  assert.ok(game.useSkill(1,point))
  assert.deepEqual(game.hero.goal,point)
  game.tick()
  game.setTerrain(true)
  assert.ok(game.hero.trail)
  game.walkHero(1)
  assert.ok(game.hero.z>-6.5 && game.hero.z<-5)
  assert.equal(game.hero.trail,false)
})
