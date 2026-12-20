import assert from 'node:assert/strict'
import test from 'node:test'
import { GameAudio } from '../src/audio.js'
import { stormAge } from '../src/passes/weather.js'

test('Быстрый выстрел после улучшения слышен один раз, даже если прошлый ещё звучит', () => {
  for (const name of ['rifle','cannon','blast']) {
    const audio = new GameAudio()
    audio.ctx = {currentTime:1}
    let sounds = 0
    audio.pan = () => sounds++
    audio.layer = () => {}
    const tower = {}
    const first = {tower,time:1}, second = {tower,time:1.04}
    audio.play(name,0,first)
    audio.ctx.currentTime += .02
    audio.play(name,0,second)
    audio.play(name,0,second)
    assert.equal(sounds,2)
    audio.play(name,0,{tower:{},time:1.04})
    assert.equal(sounds,2)
    audio.muted = true
    audio.play(name,0,{tower,time:1.06})
    assert.equal(sounds,2)
  }
})

test('Залп слышен с двух сторон и не заглушает выстрел героя или сигнал',()=>{
  const sound = new GameAudio()
  sound.ctx = {currentTime:1}
  const voices = []
  sound.pan = (_,side) => {
    const voice = {side,layers:[]}
    voices.push(voice)
    return voice
  }
  sound.layer = (voice,_,type,hz,end,volume)=>voice.layers.push(volume)
  sound.play('rifle',-.7)
  sound.play('rifle',-.6)
  sound.play('rifle',.7)
  sound.play('rifle',.5,{origin:{}})
  sound.play('click')
  assert.equal(voices.length,4)
  assert.ok(voices[0].side<0 && voices[1].side>0)
  assert.ok(voices[0].layers[0]>voices[1].layers[0] && voices[1].layers[0]>voices[2].layers[0])
  sound.ctx.currentTime+=2
  sound.play('click')
  assert.deepEqual(voices[3].layers,voices[4].layers)
  sound.play('rifle',-.7)
  assert.ok(voices[5].layers[0]>.99*voices[0].layers[0])
  sound.paused=true
  for (const name of ['rifle','pistol','cannon','blast','archer','impact']) sound.play(name,.7)
  assert.equal(voices.length,6)
})

test('Шорох стрелы идёт от лука к цели и заканчивается к попаданию на обеих скоростях',()=>{
  for (const speed of [1,2]) {
    const sound = new GameAudio()
    sound.ctx = {currentTime:3}
    const path=[], layers=[]
    sound.pan = ()=>({pan:{
      setValueAtTime:(x,t)=>path.push({x,t}),
      linearRampToValueAtTime:(x,t)=>path.push({x,t}),
    }})
    sound.layer = (_,t,type,hz,end,volume,duration,attack=.003)=>layers.push({t,type,duration,attack})
    const shot = {flight:.23,target:{x:9},tower:{kind:'archer'}}
    sound.play('archer',-.6,shot,speed)
    const arrival = sound.ctx.currentTime+shot.flight/speed
    assert.ok(path[0].x<0 && path[1].x>0)
    assert.equal(path[1].t,arrival)
    const flight = layers.at(-1)
    assert.equal(flight.type,'bandpass')
    assert.ok(flight.attack<flight.duration && Math.abs(flight.t+flight.duration-arrival)<1e-6)
  }
})

test('Слышно, на каком берегу река, и смена ракурса не создаёт лишних переходов',()=>{
  const sound = new GameAudio()
  const param = () => ({calls:[],setTargetAtTime(...args){this.calls.push(args)}})
  sound.ctx = {currentTime:3}
  const left=param(),right=param(),level=param(),rain=param()
  sound.banks=[{pan:left},{pan:right}]
  sound.levels=[{gain:param()},{gain:param()}]
  sound.water=[1234,1720].map(hz=>({node:{frequency:param()},hz}))
  sound.stream={gain:level}
  sound.rain={gain:rain}
  sound.setLandscape(0,11,-1)
  assert.ok(right.calls[0][0]<0)
  sound.setLandscape(0,11.003,-.997)
  assert.equal(level.calls.length,1)
  sound.setLandscape(1,.03,0)
  assert.ok(left.calls[1][0]<0 && right.calls[1][0]>0)
  assert.ok(level.calls[1][0]>level.calls[0][0])
  assert.ok(rain.calls[1][0]>0)
  sound.setLandscape(2,1.3,1)
  assert.equal(rain.calls[2][0],0)
  assert.ok(left.calls[2][0]>0)
  sound.classic()
  assert.equal(sound.weather,0)
  for(const {node,hz} of sound.water)assert.equal(node.frequency.calls.at(-1)[0],hz)
  assert.equal(left.calls.at(-1)[0],-.65)
  assert.equal(right.calls.at(-1)[0],.65)
  assert.equal(rain.calls.at(-1)[0],0)
  assert.deepEqual(sound.levels.map(node=>node.gain.calls.at(-1)[0]),[1.28,.72])
  sound.classic()
  assert.equal(level.calls.length,4)
  assert.ok([...left.calls,...right.calls].every(([x])=>Math.abs(x)<=1))
})

test('Течение меняется без перезапуска, всплески затихают вдали и прерываются на паузе',()=>{
  const sound = new GameAudio()
  sound.ctx = {currentTime:1,state:'running'}
  sound.banks = ['left','right']
  sound.plunge = 'falls'
  sound.nextRipple = sound.nextSpray = 0
  const rates=[], levels=[], splashes=[]
  let starts=0
  sound.noise=()=>({start(){starts++}, playbackRate:{setTargetAtTime(v){rates.push(v)}}})
  sound.gain=()=>({gain:{setTargetAtTime(v){levels.push(v)}}})
  sound.current()
  sound.splash=(out,_,strength)=>splashes.push({out,strength})

  sound.ambient() // Классика
  assert.equal(splashes.length,1)
  assert.ok(sound.banks.includes(splashes[0].out))
  assert.ok(rates[0]>0 && levels[0]>0)
  sound.ctx.currentTime+=.2
  sound.ambient()
  assert.equal(splashes.length,1)
  assert.equal(rates.length,1)
  sound.close=0
  sound.proximity=8
  sound.ctx.currentTime=5
  sound.ambient()
  assert.equal(splashes.length,1)
  assert.equal(rates.length,2)
  assert.equal(starts,1)

  sound.close=32
  sound.proximity=28
  sound.paused=true
  sound.ambient()
  sound.paused=false
  sound.muted=true
  sound.ambient()
  assert.equal(splashes.length,1)
  sound.muted=false
  sound.ambient()
  assert.equal(splashes.length,3)
  assert.ok(splashes[1].strength>splashes[0].strength)
  assert.equal(splashes[2].out,'falls')
})

test('Разные покрытия на мостах звучат отдельно и молчат при паузе',()=>{
  const sound=new GameAudio()
  sound.ctx={currentTime:3}
  const strokes=[]
  sound.pan=(_,side)=>side
  sound.layer=(side,_,type,hz)=>strokes.push({side,type,hz})
  sound.play('hoof-wood',-.8)
  const wood=strokes.splice(0)
  assert.ok(wood.length>0&&wood.every(s=>s.side<0))
  sound.play('hoof-stone',.7)
  const stone=strokes.splice(0)
  assert.ok(stone.length>0&&stone.every(s=>s.side>0))
  assert.ok(Math.max(...stone.map(s=>s.hz))>Math.max(...wood.map(s=>s.hz)))
  sound.play('hoof-stone')
  sound.play('hoof-wood')
  sound.ctx.currentTime+=.15
  sound.paused=true
  sound.play('hoof-stone')
  sound.play('hoof-earth')
  assert.equal(strokes.length,0)
})

test('В повторе дальний топот не заглушает копыта рядом с камерой',()=>{
  const sound=new GameAudio()
  sound.ctx={currentTime:3}
  sound.gain=()=>({gain:{setTargetAtTime(){}}})
  sound.echoes=()=>({})
  const beats=[]
  sound.pan=(_,side)=>{
    const beat={side,peak:0}
    beats.push(beat)
    return beat
  }
  sound.layer=(beat,_,type,hz,end,level)=>{beat.peak=Math.max(beat.peak,level)}
  const hoof={type:'hoof',surface:'earth'}
  sound.action(hoof,-1,null,.2)
  sound.ctx.currentTime+=.01
  sound.action(hoof,-1,null,.2)
  sound.action(hoof,1,null,1)
  sound.action(hoof,1,null,1)
  assert.equal(beats.length,2)
  const [far,near]=beats
  assert.ok(far.side<0&&-far.side<near.side)
  assert.ok(far.peak>0&&near.peak>far.peak)
  sound.stopReplay()
  sound.action(hoof,1)
  sound.action(hoof,-1)
  assert.equal(beats.length,3)
  assert.equal(beats[2].side,near.side)
  assert.ok(beats[2].peak<near.peak)
})

test('У водопада шум нарастает, при выходе из ущелья шум и гром затихают',()=>{
  const sound=new GameAudio()
  sound.ctx={currentTime:0}
  const param=()=>({calls:[],setTargetAtTime(v){this.calls.push(v)}})
  sound.gain=()=>({gain:param()})
  sound.pan=()=>({pan:param()})
  sound.filter=()=>({})
  let loops=0
  sound.noise=()=>({start(){loops++}})
  sound.weather=1
  sound.setFalls(40,.78)
  const count=loops
  sound.setFalls(7.5,-.4)
  sound.setFalls(7.501,-.401)
  const levels=sound.falls.gain.calls
  assert.ok(count>0 && count===loops)
  assert.ok(levels[1]>levels[0]&&levels[0]>0)
  assert.equal(levels.length,2)
  assert.ok(sound.plunge.pan.calls[0]>0 && sound.plunge.pan.calls[1]<0)
  assert.equal(sound.thundering,true)
  sound.weather=0
  sound.setFalls(7.5,-.4)
  assert.equal(sound.thundering,false)
  assert.equal(sound.storm.gain.calls.at(-1),0)
  sound.setFalls()
  assert.equal(levels.at(-1),0)
})

test('Гром приходит после зарницы один раз, с паузой и сменой погоды',()=>{
  const sound=new GameAudio()
  const envelope={setTargetAtTime(){}}
  sound.ctx={currentTime:0}
  sound.falls=sound.storm={gain:envelope}
  sound.plunge={pan:envelope}
  sound.pan=()=>({})
  const rolls=[]
  sound.layer=(_,when)=>rolls.push(when)
  const frame=(time,weather=1)=>{
    sound.weather=weather
    sound.ctx.currentTime=time
    sound.setFalls(30,0,stormAge(time))
  }
  const flashes=[]
  for(let i=1;i<3200;i++){
    const t=i/10
    if(stormAge(t)>=0 && stormAge(t-.1)<0)flashes.push(t)
  }
  assert.ok(flashes.length>8)
  const [first,second,third,fourth]=flashes
  frame(first)
  frame(first+2.6)
  assert.equal(rolls.length,0)
  frame(first+2.9)
  frame(first+2.9)
  frame(first+3.1)
  assert.equal(rolls.length,4)
  assert.equal(rolls[0],first+2.9)
  frame(second)
  frame(second+1,0)
  frame(second+2)
  frame(second+3)
  frame(third)
  sound.paused=true
  frame(third+3)
  sound.paused=false
  frame(third+3)
  assert.equal(rolls.length,4)
  frame(fourth)
  frame(fourth+2.9)
  assert.equal(rolls.length,8)
})

test('Треск очага перемещается вместе с камерой и затихает вне главы',()=>{
  const sound=new GameAudio()
  sound.ctx={currentTime:7,state:'running'}
  const param=()=>({calls:[],setTargetAtTime(v){this.calls.push(v)}})
  sound.gain=()=>({gain:param()})
  sound.pan=()=>({pan:param()})
  sound.filter=()=>({})
  let loops=0
  sound.noise=()=>({start(){loops++}})
  sound.setFire()
  assert.equal(loops,0)
  sound.setFire({level:.11,pan:-.43})
  sound.setFire({level:.82,pan:.61})
  sound.setFire({level:.821,pan:.6102})
  assert.equal(loops,2)
  const levels=sound.fire.gain.calls,position=sound.hearth.pan.calls
  assert.ok(levels[1]>levels[0]&&levels[0]>0)
  assert.equal(levels.length,2)
  assert.ok(position[0]<0&&position[1]>0)
  const pops=[]
  sound.layer=(_,t,type)=>pops.push({t,type})
  sound.ambient()
  assert.ok(pops.length>=2&&pops.every(p=>p.t>=7&&p.type.endsWith('pass')))
  sound.setFire()
  assert.equal(levels.at(-1),0)
  const count=pops.length
  sound.ctx.currentTime=20
  sound.ambient()
  assert.equal(count,pops.length)
})

test('На паузе слышен только повтор, при перемотке его эхо гаснет отдельно от боя',()=>{
  const audio=new GameAudio()
  const changes=[],heard=[]
  audio.ctx={currentTime:1}
  audio.gain=()=>({gain:{setTargetAtTime:value=>changes.push(value)}})
  audio.echoes=()=>({})
  audio.pan=out=>heard.push(out)
  audio.layer=()=>{}
  const hit={type:'impact',arrow:{glance:true}}
  audio.field={}
  audio.paused=true
  audio.action(hit,.4)
  assert.equal(heard.length,0)
  audio.action(hit,.4,null,.9)
  assert.equal(heard.length,1)
  assert.equal(heard[0],audio.replay.field)
  assert.ok(audio.replay.last.shield&&!audio.last.shield)
  audio.stopReplay()
  assert.deepEqual(changes,[0])
  audio.paused=false
  audio.action(hit,.4)
  assert.equal(heard[1],audio.field)
  audio.muted=true
  audio.action(hit,.4,null,.9)
  assert.equal(heard.length,2)
  assert.ok(!audio.replay)
})
