import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AulBattle } from '../src/aul/battle.js'
import { createPeople } from '../src/aul/people.js'
import { listenAul, playAul, playFootfall } from '../src/aul/sound.js'

const pan=p=>p.x/10
function setup() {
  const heard=[]
  const audio={play:(...args)=>heard.push(args)}
  const game=new AulBattle((...args)=>playAul(audio,pan,...args))
  return {game,audio,heard}
}

test('Обе винтовки звучат со стороны стрелка, попадание — со стороны цели',()=>{
  const {game,heard}=setup()
  const tower=game.sites.find(s=>s.kind==='tower')
  const target={x:-1,z:5,hp:95}
  Object.assign(game.hero,{x:2,z:5})
  game.enemies=[target]
  game.phase='night'
  game.resolve([tower,game.hero].map(source=>({type:'shot',source,target,damage:14})))
  target.heavy=true
  assert.ok(game.shoot())
  assert.equal(game.shoot(),false)
  assert.deepEqual(heard.map(([name,side])=>[name,side]),[
    ['rifle',.3],['impact',-.1],['rifle',.2],['impact',-.1],['rifle',.2],['shield',-.1],
  ])
  assert.equal(heard[0][2].tower,tower)
  assert.equal(heard[2][2].origin,game.hero)
  assert.equal(heard[2][2].aimed,false)
  assert.equal(heard[4][2].aimed,true)
  assert.ok(heard[5][2].delay>0)
})

test('Звук обвала и ранения следует за последним замахом, удар звучит только из анимации',()=>{
  const {game,heard}=setup()
  const source={x:-2,heavy:true}
  const gate=game.sites.find(s=>s.kind==='gate')
  Object.assign(game.hero,{x:gate.x,z:gate.z})
  assert.ok(game.buy(gate))
  assert.ok(game.buy(gate))
  assert.deepEqual(heard.splice(0).map(([name])=>name),['buy','timber','buy','masonry'])
  for(const target of [gate,game.home,{x:3,heavy:true,hp:95},gate,game.hero])
    game.resolve([{type:'hit',source,target,damage:75}])
  assert.deepEqual(heard.map(([name])=>name),['ruin','wound'])
  assert.ok(heard.every(([,side,shot])=>side!==pan(source) && shot.delay===.22))
})

test('Выбор цели и снятие метки слышны один раз, пустое место молчит',()=>{
  const {game,heard}=setup()
  game.phase='night'
  game.enemies=[{x:6,z:0,hp:32}]
  game.cycleTarget()
  game.designate(null)
  game.designate(null)
  assert.deepEqual(heard,[['select',.6],['click',0]])
})

test('Знамя слышно при принятом приказе, но не при попытке остановить отряд на тропе',()=>{
  const {game,heard}=setup()
  assert.ok(game.command())
  Object.assign(game.hero,{x:1,z:0})
  assert.equal(game.command(),false)
  Object.assign(game.hero,{x:-1,z:5})
  assert.ok(game.command())
  assert.deepEqual(heard,[['flag',.8],['flag',-.1]])
})

test('Копыта и сапоги касаются мостовой в движении, при остановке и паузе новых звуков нет',async()=>{
  const assets=await Promise.all(['animated','shalta'].map(async name=>{
    const file=await readFile(new URL(`../art/zelimkhan/${name}.glb`,import.meta.url))
    return new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'')
  }))
  const {audio,game,heard}=setup()
  const people=createPeople(new Group(),...assets)
  const contact=type=>(x,z)=>playFootfall(audio,pan,game.hero,type,{x,z})
  const pose=game=>people(game,contact('hoof'),contact('step'))
  Object.assign(game.guards[0],{x:8,z:0,speed:1})
  pose(game)
  game.hero.speed=3.5
  for(let i=1;i<=30;i++) {
    game.time=i/60
    pose(game)
  }
  assert.ok(heard.some(([name])=>name==='hoof-stone'))
  assert.ok(heard.some(([name])=>name==='step-stone'))
  heard.length=0
  pose(game)
  game.hero.speed=game.guards[0].speed=0
  game.time++
  pose(game)
  playFootfall(audio,pan,game.hero,'step',{x:-7,z:5})
  assert.deepEqual(heard,[])
  playFootfall(audio,pan,game.hero,'hoof',{x:3,z:-5})
  const ford={x:-7,z:5}
  playFootfall(audio,pan,ford,'hoof',ford)
  playFootfall(audio,pan,ford,'step',ford)
  assert.deepEqual(heard,[['hoof-earth',.3],['hoof-water',-.7],['step-water',-.7]])
})

test('Возле брода река и каскад слышны ближе, чем во дворе',()=>{
  const stream=[],falls=[]
  const audio={setLandscape:(_,distance,side)=>stream.push({distance,side}),setFalls:d=>falls.push(d)}
  listenAul(audio,pan,{x:8,z:0})
  listenAul(audio,pan,{x:-7,z:5})
  assert.ok(stream[1].distance<stream[0].distance && stream[1].side<0)
  assert.ok(falls[1]<falls[0])
})
