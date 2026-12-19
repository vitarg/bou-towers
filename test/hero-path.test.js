import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, dist } from '../src/battle.js'
import { maps } from '../src/campaign.js'

function walk(game, point) {
  assert.ok(game.moveHero(point))
  game.walkHero(10)
  assert.equal(game.hero.speed,0)
  assert.equal(dist(game.hero,game.hero.goal),0)
}

for (const [mode,speed] of [['Бег',5.2],['Рывок',10.4],['Горная тропа',15.6]]) {
  test(`${mode} — герой останавливается у берега и стены даже при цели за преградой`,()=>{
    for (const [x,z,target,low,high] of [[-8,0,-16,-10,-9.5],[8,-4,16,9,9.5]]) {
      const game = new Battle(1)
      const start = {x,z}, end = {x:target,z}
      walk(game,start)
      assert.equal(dist(game.hero,start),0)
      game.start()
      if (speed===10.4) assert.ok(game.useSkill(0))
      assert.ok(speed===15.6 ? game.useSkill(1,end) : game.moveHero(end))
      const h = game.hero
      assert.ok(h.goal.x>low && h.goal.x<high)
      game.tick()
      assert.equal(h.speed,speed)
      for (let i=0;i<80;i++) game.tick()
      assert.ok(h.x>low && h.x<high,`остановка при x=${h.x}`)
      assert.equal(h.z,z)
      assert.equal(h.speed,0)
      assert.equal(h.trail,false)
      assert.equal(dist(h,h.goal),0)
      walk(game,end)
      assert.ok(h.x>low && h.x<high)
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
    walk(game,{x:-16*side,z:0})
    assert.ok(game.hero.x*side>-11.5 && game.hero.x*side<-8)
    for (const [k,path] of game.roads.entries()) {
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
    walk(game,local(0,1))
    assert.ok(game.hero.z-vz>2.45 && game.hero.z-vz<2.9)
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
