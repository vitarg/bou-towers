import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GameAudio } from '../src/audio.js'
import { Battle } from '../src/battle.js'
import { stormAge } from '../src/passes/weather.js'
import { avalancheAge } from '../src/stand/avalanche.js'

test('Быстрый выстрел после улучшения слышен один раз, даже если прошлый ещё звучит', () => {
  for (const name of ['rifle','cannon','blast']) {
    const audio = new GameAudio()
    audio.ctx = {currentTime:1}
    let sounds = 0
    audio.pan = () => ({})
    audio.sample = clip => { if (clip === name) sounds++ }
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
  sound.sample = (_,voice,volume)=>voice.layers.push(volume)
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

function takes(name) {
  const wav=readFileSync(new URL('../art/audio/'+name+'.wav',import.meta.url))
  const duration=wav.readUInt32LE(40)/wav.readUInt32LE(28)
  return {buffer:{name,duration},take:-1}
}

// Exercise the real offsets and playback rates, including rescheduled replays.
function arsenal() {
  const sound = new GameAudio()
  const heard = []
  sound.ctx = {currentTime:3, createBufferSource:()=>({
    playbackRate:{},stop(){this.stopped=true},
    connect(node){this.out=node},
    start(t,offset,length){heard.push({name:this.buffer.name,t,offset,length,rate:this.playbackRate.value,out:this.out})},
  })}
  sound.gain = (channel,level)=>({channel,level,gain:{setTargetAtTime(value,t,fade){Object.assign(this,{value,t,fade})}}})
  sound.master=sound.gain()
  sound.battle=sound.gain()
  sound.nature=sound.gain()
  sound.pan = (bus,side)=>{
    const path=[]
    return {bus,side,path,pan:{
      setValueAtTime:(x,t)=>path.push({x,t}),
      linearRampToValueAtTime:(x,t)=>path.push({x,t}),
    }}
  }
  sound.echoes = out=>out
  for (const name of ['archer','flight','arrow','rifle','pistol','impact','cannon','shell','blast']) {
    sound.samples[name]=takes(name)
  }
  return {sound,heard}
}

test('Умения, сигналы и удары различимы, у всех звуков есть три дубля без обрыва',()=>{
  const {sound,heard}=arsenal()
  for(const name of ['bird','crackle','bell','cloth','latch','buy','shield','slash','timber',
    'masonry','ruin','land','skitter','step-earth','step-stone','hoof-earth']) {
    sound.samples[name]=takes(name)
    const wav=readFileSync(new URL('../art/audio/'+name+'.wav',import.meta.url))
    const size=wav.readUInt32LE(40)/3
    assert.equal(size%2,0)
    const variants=new Set()
    for(let i=0;i<3;i++) {
      const start=44+i*size
      const take=wav.subarray(start,start+size)
      assert.ok(Math.abs(take.readInt16LE(0))<256 && Math.abs(take.readInt16LE(size-2))<256,name)
      assert.ok(take.some(x=>x>0),name)
      variants.add(take.toString('base64'))
    }
    assert.equal(variants.size,3,name)
  }
  const signatures=new Set()
  for(const name of ['dash','trail','flag','chime','wave','clear','win','lose','leak','charge','wound']) {
    sound.play(name)
    assert.ok(heard.length,name)
    signatures.add(heard.splice(0).map(s=>s.name).join(' '))
  }
  assert.equal(signatures.size,11)
  for(const name of ['shield','slash','timber','masonry','ruin','skitter','land']) {
    sound.play(name,-.5)
    sound.play(name,.5,{heavy:true})
    const [normal,heavy]=heard.splice(0)
    assert.equal(normal.name,name)
    assert.ok(normal.rate>heavy.rate && normal.out.channel.side<0 && heavy.out.channel.side>0)
  }
})

test('Пуля догоняет цель один раз, пауза, тишина и смена карты отменяют отложенный контакт',()=>{
  const shot={origin:{},delay:.06}
  for(const cancel of [s=>s.setPaused(true),s=>s.setMuted(true),s=>s.resetAmbience()]) {
    const {sound,heard}=arsenal()
    sound.play('rifle',-.7,shot)
    sound.play('impact',.42,shot)
    assert.deepEqual(heard.map(h=>h.t),[3,3.06])
    assert.equal(sound.pending.size,1)
    const [contact]=sound.pending.keys()
    cancel(sound)
    assert.ok(contact.stopped)
    assert.equal(sound.pending.size,0)
  }
  const {sound,heard}=arsenal()
  sound.action({type:'impact'},.42,shot,.8)
  assert.equal(heard[0].t,3)
})

test('Осколки падают на материал дороги после взрыва, а щит не заглушает залп',()=>{
  const {sound,heard}=arsenal()
  for(const name of ['shield','timber','masonry','land'])sound.samples[name]=takes(name)
  sound.play('shield')
  const single=heard.pop().out.level
  for(const [surface,debris] of [['stone','masonry'],['wood','timber'],['earth','land']]) {
    sound.ctx.currentTime+=.25
    sound.action({type:'blast',surface},-.4)
    const [blast,fall]=heard.splice(0)
    assert.equal(fall.name,debris)
    assert.ok(fall.t>blast.t && fall.out.channel===blast.out.channel)
  }
  sound.play('shield')
  assert.ok(heard[0].out.level<single)
})

test('Кнопка, выбор, покупка, продажа и отказ различимы и не зависят от громкости боя',()=>{
  const {sound,heard}=arsenal()
  sound.mix={}
  const names=['click','select','buy','sell','deny']
  for(const name of names)sound.samples[name]=takes(name)
  for(const name of names){
    sound.play(name,-.6)
    sound.play(name,-.6)
  }
  assert.deepEqual(heard.map(s=>s.name),names)
  assert.ok(heard.every(s=>s.out.channel.bus===sound.mix && s.out.channel.side<0 && s.length<=.45))
  assert.ok(heard[0].length<heard[1].length && heard[2].length<heard[3].length)
  sound.ctx.currentTime+=.2
  sound.paused=true
  sound.play('click')
  sound.play('deny')
  assert.notEqual(heard[0].offset,heard[5].offset)
  assert.equal(heard[6].name,'deny')
  sound.ctx.currentTime+=.2
  sound.muted=true
  for(const name of names)sound.play(name)
  assert.equal(heard.length,7)
})

test('Кувшин затихает вдали и при тревоге, ставни одной галереи не оглушают, повтор звучит отдельно',()=>{
  const {sound,heard}=arsenal()
  for(const name of ['well','pour','door','latch','shutter'])sound.samples[name]=takes(name)
  const jug={type:'yard',name:'well',x:-3,y:.4,z:0}
  const camera={matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,5,4,1]}}
  sound.action(jug)
  sound.listenYard(camera)
  const voice=sound.yard.get('well')
  const near=voice.volume
  assert.ok(near>.7&&voice.pan<0)
  voice.out.pan.setTargetAtTime=value=>{voice.out.pan.value=value}
  camera.matrixWorld.elements.splice(12,3,-12,28,30)
  sound.listenYard(camera)
  assert.ok(voice.volume<near/4 && voice.out.pan.value>0)
  sound.action({...jug,stop:true})
  assert.equal(voice.bus.gain.value,0)
  assert.equal(sound.yard.size,0)
  for(let i=0;i<7;i++)sound.action({...jug,name:'shutter'})
  assert.deepEqual(heard.map(s=>s.name),['well','shutter'])
  sound.setPaused(true)
  sound.action(jug)
  assert.equal(sound.yard.size,0)
  sound.action(jug,.7,null,.52)
  assert.equal(sound.replay.yard.get('well').bus.level,.52)
  sound.stopReplay()
  assert.equal(heard.length,3)
})

test('У башен свои стройка и улучшение, при ускорении удары сближаются без скачка высоты',()=>{
  const {sound,heard}=arsenal()
  for(const name of ['build','build-fast','upgrade','upgrade-fast'])sound.samples[name]=takes(name)
  const pads=['archer','rifle','cannon'].map((kind,i)=>({tower:{kind},x:i*12-12}))
  for(const pad of pads)sound.construct('build',pad,1)
  assert.equal(sound.sites.size,3)
  assert.ok(heard[0].out.channel.side<0 && heard[2].out.channel.side>0)
  for(const [i,s] of heard.entries())assert.equal(s.offset,i*s.length)
  const first=sound.sites.get(pads[0])
  sound.construct('upgrade',pads[0],1)
  assert.equal(first.gain.value,0)
  assert.ok(heard[3].length<heard[0].length)
  sound.finishSite(pads[1])
  assert.equal(sound.sites.size,2)
  sound.construct('build',pads[1],2)
  sound.construct('upgrade',pads[1],2)
  assert.deepEqual(heard.slice(3).map(s=>s.name),['upgrade','build-fast','upgrade-fast'])
  assert.ok(heard[4].length<heard[0].length && heard[5].length<heard[3].length)
  assert.ok(heard.every(s=>Math.abs(s.rate-1)<.021))
  sound.setPaused(true)
  assert.equal(sound.sites.size,0)
  sound.construct('build',pads[1],1)
  sound.setMuted(true)
  sound.setPaused(false)
  sound.construct('upgrade',pads[2],1)
  assert.equal(heard.length,6)
})

function passes() {
  const {sound,heard}=arsenal()
  const battle=new Battle(1)
  sound.resetAmbience(battle)
  sound.weapons=sound.gain(sound.battle,.8)
  // Follow the real connections from a shot through each delay to its mixer.
  delete sound.echoes
  const gain=sound.gain
  sound.gain=(...args)=>({...gain(...args),taps:[],connect(node){this.taps.push(node)}})
  sound.ctx.createDelay=()=>({delayTime:{},connect(filter){this.filter=filter}})
  sound.filter=(out,type,hz)=>({out,type,hz})
  return {sound,heard,battle}
}

test('Оба выстрела слева слышны вместе, от скал возвращаются три всё более глухих отклика, от воды один',()=>{
  const {sound,heard,battle}=passes()
  const fire=(id,path)=>sound.play('rifle',-.4,{pad:battle.pads[id],target:{path,...battle.roads[path].at(7)}})
  fire(0,0)
  fire(2,1)
  assert.equal(heard.length,2)
  const [ridge,ford]=heard.map(h=>h.out.channel.bus)
  assert.equal(ridge.channel,sound.passBus)
  assert.equal(ford.channel,sound.passBus)
  assert.equal(sound.passBus.channel,sound.weapons)
  assert.equal(ridge.taps.length,3)
  assert.equal(ford.taps.length,1)
  assert.ok(ford.taps[0].delayTime.value<.1)
  assert.ok(ridge.taps[0].delayTime.value>.15 && ridge.taps.at(-1).delayTime.value>.5)
  for (const [i,tap] of ridge.taps.entries()) {
    assert.equal(tap.filter.type,'lowpass')
    assert.equal(tap.filter.out.bus.channel,sound.passBus)
    if (!i) continue
    const previous=ridge.taps[i-1]
    assert.ok(tap.delayTime.value>previous.delayTime.value)
    assert.ok(tap.filter.hz<previous.filter.hz)
    assert.ok(tap.filter.out.bus.level<previous.filter.out.bus.level)
  }
  const tail=heard[1].out.gain
  assert.equal(tail.value,0)
  assert.ok(tail.t>heard[1].t && tail.t+tail.fade<heard[1].t+heard[1].length/2)
  assert.equal(heard[0].out.gain.value,undefined)
  sound.ctx.currentTime++
  fire(2,0)
  assert.equal(heard.at(-1).out.channel.bus,ridge)
  sound.play('cannon',-.4,{pad:battle.pads[0],target:{x:-7,z:5,path:1}})
  assert.equal(heard.at(-2).out.channel.bus,ridge)
  assert.equal(heard.at(-1).out.channel.bus,sound.weapons)
})

test('Залп использует один отклик скал, у воды другой, пауза и смена карты гасят прежний отзвук',async()=>{
  const {sound,heard,battle}=passes()
  const fire=path=>sound.play('rifle',-.4,{pad:battle.pads[path?2:0],target:{path,...battle.roads[path].at(7)}})
  sound.ctx.sampleRate=44100
  const responses=[]
  sound.ctx.createConvolver=()=>{
    const node={taps:[],connect(tap){this.taps.push(tap)}}
    responses.push(node)
    return node
  }
  fire(0)
  assert.equal(responses.length,0)
  for(const name of ['ridge','ford']){
    const wav=readFileSync(new URL('../art/audio/'+name+'.wav',import.meta.url))
    assert.equal(wav.readUInt16LE(22),2)
    assert.equal(wav.readUInt32LE(24),48000)
    const duration=wav.readUInt32LE(40)/wav.readUInt32LE(28)
    assert.ok(name==='ridge'?duration>.09&&duration<.15:duration>.02&&duration<.05)
    sound.ctx.decodeAudioData=async data=>({name,duration,size:data.byteLength})
    await sound.loadSample(name+'.wav','data:audio/wav;base64,'+wav.toString('base64'))
    assert.equal(sound.responses[name].size,wav.length)
    assert.ok(!sound.samples[name])
  }
  for(let i=0;i<8;i++){
    sound.ctx.currentTime+=.12
    fire(0)
    fire(1)
  }
  assert.equal(responses.length,2)
  for(const [i,node] of responses.entries()){
    assert.equal(node.buffer,sound.responses[i?'ford':'ridge'])
    assert.equal(node.normalize,false)
    assert.equal(node.taps.length,i?1:3)
    const dry=heard[i+1].out.channel.bus
    assert.equal(dry.channel,sound.passBus)
    assert.equal(dry.taps[0].channel,node)
    assert.equal(dry.taps[0].level,48000/44100)
  }
  for(const stop of ['setPaused','setMuted','resetAmbience']){
    const old=sound.passBus
    if(stop==='resetAmbience') sound.resetAmbience(battle)
    else sound[stop](true)
    assert.equal(old.gain.value,0)
    assert.equal(sound.passBus,null)
    assert.ok(!sound.ridge&&!sound.ford)
    sound.paused=sound.muted=false
    sound.ctx.currentTime+=.13
    fire(0)
    assert.notEqual(sound.passBus,old)
  }
})

test('У слияния дорог, в первой и третьей главах у выстрела нет эха отдельного перевала',()=>{
  const {sound,heard,battle}=passes()
  for (const path of [0,1]) {
    const target={path,...battle.roads[path].at(battle.roads[path].length-9)}
    sound.play('rifle',.3,{pad:battle.pads[5],target})
    sound.ctx.currentTime++
  }
  for (const index of [0,2]) {
    sound.resetAmbience(new Battle(index))
    sound.play('rifle',-.5,{pad:battle.pads[0]})
    sound.ctx.currentTime++
  }
  assert.equal(heard.length,4)
  assert.ok(heard.every(h=>h.out.channel.bus===sound.weapons))
})

test('Повтор помнит место выстрела героя и гасит эхо при перемотке и выключении звука',()=>{
  const {sound,heard,battle}=passes()
  const shot={origin:battle.roads[0].at(7),target:{path:0,...battle.roads[0].at(9)}}
  const cue={type:'fire',kind:'hero',weapon:'pistol',sound:shot}
  sound.play('pistol',-.4,shot)
  const live=heard[0].out.channel.bus
  assert.equal(live.taps.length,3)
  Object.assign(shot.origin,battle.roads[1].at(6))
  sound.setPaused(true)
  sound.play('pistol',-.4,{origin:shot.origin})
  assert.equal(heard.length,1)
  sound.action(cue,-.4,null,.8)
  const replay=heard.at(-1).out.channel.bus
  assert.equal(replay.taps.length,3)
  assert.equal(replay.channel,sound.replay.out)
  assert.notEqual(replay,live)
  sound.stopReplay()
  assert.equal(replay.channel.gain.value,0)
  sound.action(cue,-.4,null,.8)
  const next=heard.at(-1).out.channel.bus
  assert.notEqual(next,replay)
  sound.setMuted(true)
  assert.equal(next.channel.gain.value,0)
  sound.action(cue,-.4,null,.8)
  assert.equal(heard.length,3)
})

test('Оружие играет по одному варианту за раз, без двух одинаковых подряд',()=>{
  const {sound,heard}=arsenal()
  for (const [name,clip] of Object.entries(sound.samples)) {
    const length=clip.buffer.duration/3
    assert.ok(length>.1 && length<.8)
    let previous
    for(let i=0;i<8;i++){
      sound.sample(name,{},1,1)
      const {offset,length:played}=heard.at(-1)
      assert.notEqual(offset,previous)
      assert.ok([0,length,2*length].includes(offset))
      assert.equal(played,length)
      previous=offset
    }
  }
})

test('Стрела и ядро летят к цели до момента удара, звук выстрела остаётся у башни',()=>{
  for (const [kind,pass,flight] of [['archer','flight',.23],['cannon','shell',.34]]) {
    for (const speed of [1,2,.25]) {
      const {sound,heard}=arsenal()
      const shot={flight,target:{x:9},tower:{kind}}
      const replay=speed===.25
      sound.paused=replay
      if(replay) sound.action({type:'fire',kind},-.6,shot,.8)
      else sound.play(kind,-.6,shot,speed)
      assert.deepEqual(heard.map(h=>h.name),[kind,pass])
      const [launch,projectile]=heard
      const arrival=sound.ctx.currentTime+flight/speed
      const {path}=projectile.out.channel
      assert.equal(launch.out.channel.path.length,0)
      assert.ok(path[0].x<0 && (replay ? path[1].x===0 : path[1].x>0))
      assert.equal(path[1].t,arrival)
      assert.ok(Math.abs(projectile.t+projectile.length/projectile.rate-arrival)<1e-6)
    }
  }
})

test('Попадания стрелы и пули различаются, у героев своё оружие, а перемотка гасит повтор',()=>{
  const {sound,heard}=arsenal()
  sound.action({type:'impact'},.4,{tower:{kind:'archer'}})
  sound.action({type:'impact'},.4,{tower:{kind:'rifle'}})
  sound.play('rifle',-.2,{origin:{kind:'zelimkhan'}})
  sound.play('pistol',-.2,{origin:{kind:'idris'}})
  assert.deepEqual(heard.map(h=>h.name),['arrow','impact','rifle','pistol'])
  sound.paused=true
  const cue={type:'fire',kind:'hero',weapon:'pistol',sound:{origin:{kind:'zelimkhan'}}}
  sound.action(cue,-.5)
  assert.equal(heard.length,4)
  sound.action(cue,-.5,null,.32)
  const far=heard.at(-1)
  assert.equal(far.out.channel.bus,sound.replay.out)
  assert.ok(far.rate<.8)
  sound.stopReplay()
  sound.action(cue,-.5,null,1)
  assert.equal(far.out.channel.bus.gain.value,0)
  assert.notEqual(heard.at(-1).out.channel.bus,far.out.channel.bus)
  assert.ok(heard.at(-1).out.level>far.out.level)
  sound.setMuted(true)
  assert.equal(sound.master.gain.value,0)
  assert.equal(sound.replay,null)
  sound.action(cue,0,null,1)
  assert.equal(heard.length,6)
})

function valley() {
  const sound = new GameAudio()
  const layers = []
  const param = value => ({value,calls:[],setTargetAtTime(v,t,fade){
    this.calls.push({v,t,fade})
    this.value=v
  }})
  sound.ctx={currentTime:1,state:'running'}
  sound.gain=(bus,value)=>({bus,gain:param(value)})
  sound.pan=(bus,value)=>({bus,pan:param(value)})
  sound.sample=(name,out,level,pitch)=>layers.push({name,out,level,pitch})
  sound.echoes=out=>out
  sound.master=sound.gain()
  sound.battle=sound.gain()
  sound.nature=sound.gain()
  sound.birds=sound.gain(sound.nature,1)
  sound.wind=sound.gain(sound.nature,.07)
  sound.nextBird=sound.nextGust=1
  return {sound,layers}
}

test('Первый выстрел прерывает трель, после отбоя птицы и костры возвращаются не сразу',()=>{
  const {sound,layers}=valley()
  const birds=sound.birds.gain
  const calls=()=>layers.filter(layer=>layer.out.bus===sound.birds)
  sound.fire=sound.gain(sound.nature)
  sound.hearth=sound.pan(sound.fire)
  const fire={level:.7,pan:.1}
  sound.setFire(fire)
  sound.play('wave')
  sound.play('impact')
  sound.play('blast')
  sound.ambient()
  const first=calls().length
  assert.equal(first,1)
  assert.equal(calls()[0].name,'bird')
  assert.ok(sound.nextBird>sound.ctx.currentTime)
  sound.play('pistol',0,{origin:{}})
  sound.play('rifle')
  sound.play('cannon')
  assert.equal(birds.value,0)
  assert.equal(birds.calls.filter(call=>call.v===0).length,1)
  assert.ok(sound.fire.gain.value>0)
  sound.ctx.currentTime=30
  sound.ambient()
  assert.equal(calls().length,first)
  sound.play('clear')
  sound.ctx.currentTime+=3.4
  sound.setFire(fire)
  sound.ambient()
  assert.equal(sound.fire.gain.value,0)
  assert.equal(calls().length,first)
  sound.ctx.currentTime+=.2
  sound.setFire(fire)
  sound.ambient()
  assert.ok(calls().length>first && sound.fire.gain.value>0)
  assert.ok(birds.value===1 && birds.calls.at(-1).fade>.2)
})

test('Повтор не пугает птиц, а настоящий выстрел учитывается даже без звука',()=>{
  const {sound}=valley()
  sound.paused=true
  sound.action({type:'fire',kind:'rifle'},0,null,.6)
  assert.equal(sound.birds.gain.value,1)
  sound.paused=false
  sound.setMuted(true)
  sound.play('archer')
  sound.muted=false
  sound.ctx.currentTime=40
  sound.ambient()
  assert.equal(sound.birds.gain.value,0)
  sound.resetAmbience()
  sound.ctx.currentTime+=2
  sound.ambient()
  assert.equal(sound.birds.gain.value,1)
})

test('Порыв слышен вместе с ветром в долине, в классике ветер меняется сам',()=>{
  const {sound}=valley()
  const wind=sound.wind.gain
  sound.setGust(0)
  sound.ambient()
  sound.setGust(.001)
  assert.equal(wind.calls.length,1)
  sound.setGust(1)
  assert.ok(wind.value>wind.calls[0].v)
  sound.ctx.currentTime+=20
  sound.ambient()
  assert.equal(wind.calls.length,2)
  sound.classic()
  sound.ambient()
  assert.equal(wind.calls.length,3)
})

test('Топот за поворотом приближается с одной стороны, заканчивается у дороги и не переходит на паузу',()=>{
  const {sound,layers}=valley()
  sound.setApproach(.16,-.7)
  const {bus,road}=sound.approach
  const far=bus.gain.value
  assert.ok(road.pan.value<0 && bus.bus===sound.battle)
  for(let i=1;i<=120;i++){
    sound.ctx.currentTime=1+i/120
    sound.setApproach(.16+.84*i/120,.8)
  }
  assert.ok(layers.length>=2&&layers.length<=3)
  assert.ok(layers.every(l=>l.out===road && l.name==='approach' && l.level>0 && l.pitch<1.1))
  assert.ok(takes('approach').buffer.duration/3>.56)
  assert.ok(bus.gain.value>far && road.pan.value>0)
  assert.equal(road.pan.calls.length,1)
  sound.setApproach(0)
  assert.equal(bus.gain.value,0)
  for(const stop of ['setPaused','setMuted']){
    sound.setApproach(.7,.12)
    const active=sound.approach.bus
    sound[stop](true)
    assert.equal(active.gain.value,0)
    const count=layers.length
    sound.ctx.currentTime++
    sound.setApproach(1,.12)
    assert.equal(layers.length,count)
    sound.paused=sound.muted=false
  }
  sound.ctx.state='suspended'
  sound.setApproach(1,.12)
  assert.equal(sound.approach,null)
})

function waterScene() {
  const sound = new GameAudio()
  const param = () => ({calls:[], setTargetAtTime(v){this.calls.push(v)}})
  const starts = []
  sound.ctx = {
    currentTime: 1, state: 'running',
    createBufferSource: () => ({
      playbackRate: param(),
      connect(gain){this.gain = gain},
      start(time, offset, length){starts.push({source:this, time, offset, length})},
    }),
  }
  sound.gain = out => ({out, gain:param()})
  sound.pan = bus => ({bus, pan:param()})
  sound.filter = out => ({out, frequency:param()})
  sound.stream = sound.gain()
  sound.bankPan = sound.pan(sound.stream)
  sound.riverTone = sound.filter(sound.bankPan)
  sound.rain = sound.gain()
  sound.nextRipple = sound.nextSpray = 0
  return {sound, starts}
}

test('Слышно, на каком берегу река, и смена ракурса не создаёт лишних переходов',()=>{
  const {sound} = waterScene()
  const side = sound.bankPan.pan.calls, level = sound.stream.gain.calls
  const tone = sound.riverTone.frequency.calls, rain = sound.rain.gain.calls
  sound.setLandscape(0,11,-1)
  assert.ok(side[0]<0)
  sound.setLandscape(0,11.003,-.997)
  assert.equal(level.length,1)
  sound.setLandscape(1,.03,0)
  assert.equal(side[1],0)
  assert.ok(level[1]>level[0] && tone[1]>tone[0])
  assert.ok(rain[0]>0)
  sound.setLandscape(2,.03,1)
  assert.equal(rain[1],0)
  assert.ok(side[2]>0 && level[2]<level[1])
  sound.classic()
  assert.equal(sound.weather,0)
  assert.ok(tone[3]>tone[0] && tone[3]<tone[1])
  assert.ok(level[3]>level[0] && level[3]<level[1])
  assert.ok(side[3]<0 && side[3]>side[0])
  assert.equal(rain.at(-1),0)
  sound.classic()
  assert.equal(level.length,4)
  assert.ok(side.every(x=>Math.abs(x)<=1))
})

test('Река и водопад обходят края записи и не перезапускаются при смене карты',async()=>{
  for (const inPass of [true,false]) {
    const {sound,starts} = waterScene()
    if (inPass) sound.setFalls(7)
    for (const [file,duration] of [['river.mp3',13.5],['waterfall.mp3',12.5]]) {
      sound.ctx.decodeAudioData = () => ({file,duration})
      await sound.loadSample('../art/audio/'+file, 'data:audio/mpeg;base64,AA==')
    }
    assert.equal(starts.length,inPass ? 2 : 1)
    sound.setFalls(12)
    sound.setFalls()
    sound.setFalls(7)
    assert.deepEqual(starts.map(s=>s.source.buffer.file),['river.mp3','waterfall.mp3'])
    assert.deepEqual(starts.map(s=>s.source.gain.out),[sound.riverTone,sound.fallTone])
    for (const {source,offset} of starts) {
      assert.equal(source.loop,true)
      assert.equal(source.loopStart,.25)
      assert.equal(source.loopEnd,source.buffer.duration-.25)
      assert.ok(offset>=source.loopStart && offset<source.loopEnd)
    }
    sound.ctx.currentTime+=5
    sound.ambient()
    for (const {source} of starts) {
      assert.ok(Math.abs(source.playbackRate.calls[0]-1)<.03)
      assert.ok(source.gain.gain.calls.at(-1)>0)
    }
    assert.equal(starts.length,2)
  }
})

test('Всплески чередуются с передышками, вдали и на паузе новых нет',()=>{
  const {sound, starts} = waterScene()
  sound.samples.ripple=takes('ripple')
  sound.samples.spray=takes('spray')
  sound.ambient() // Классика
  assert.equal(starts.length,1)
  assert.equal(starts[0].source.buffer.name,'ripple')
  assert.equal(starts[0].source.gain.out.bus,sound.riverTone)
  sound.ctx.currentTime+=1
  sound.ambient()
  assert.equal(starts.length,1)
  sound.setLandscape(0,30,0)
  sound.setFalls(40)
  sound.ctx.currentTime+=5
  sound.ambient()
  assert.equal(starts.length,1)
  sound.setLandscape(0,1,0)
  sound.setFalls(7)
  sound.paused=true
  sound.ambient()
  sound.paused=false
  sound.muted=true
  sound.ambient()
  assert.equal(starts.length,1)
  sound.muted=false
  sound.ambient()
  assert.deepEqual(starts.map(s=>s.source.buffer.name),['ripple','ripple','spray'])
  assert.notEqual(starts[0].offset,starts[1].offset)
  assert.equal(starts[2].source.gain.out.bus,sound.fallTone)
  assert.ok(starts.every(s=>Math.abs(s.length-1.6)<.001))
})

test('Шаги и копыта меняют звук на мосту, чередуют касания и молчат на паузе',()=>{
  const {sound,heard}=arsenal()
  for(const type of ['step','hoof'])for(const surface of ['earth','wood','stone','water']){
    const name=type+'-'+surface
    sound.samples[name]=takes(name)
    const pan=surface==='wood'?-.8:.7
    const n=heard.length
    for(let i=0;i<5;i++){
      sound.play(name,pan)
      sound.play(name,pan)
      sound.ctx.currentTime+=.24
    }
    const group=heard.slice(n)
    assert.equal(group.length,5)
    assert.ok(group.every(s=>s.name===name&&s.out.channel.side*pan>0&&s.length>.15&&s.length<.28))
    assert.ok(group.every((s,i)=>!i||s.offset!==group[i-1].offset))
    sound.paused=true
    sound.play(name)
    sound.paused=false
    assert.equal(heard.length,n+5)
  }
  assert.notDeepEqual(readFileSync(new URL('../art/audio/hoof-stone.wav',import.meta.url)),
    readFileSync(new URL('../art/audio/hoof-wood.wav',import.meta.url)))
})

test('Учащённые шаги не перебивают выстрел и сохраняют сторону в повторе',()=>{
  const {sound,heard}=arsenal()
  sound.samples['step-wood']=takes('step-wood')
  const foot={type:'step',surface:'wood'}
  for(let i=0;i<90;i++){
    sound.action(foot,-.6)
    sound.ctx.currentTime+=1/60
  }
  assert.ok(heard.length>=7&&heard.length<=8)
  assert.ok(heard.at(-1).out.level<heard[0].out.level)
  sound.play('rifle',.3)
  assert.equal(heard.at(-1).out.level,1)
  sound.paused=true
  sound.action(foot,.8,null,.9)
  const replay=heard.at(-1)
  assert.equal(replay.name,'step-wood')
  assert.ok(replay.rate<.82 && replay.out.channel.side>0)
  assert.equal(replay.out.channel.bus,sound.replay.field)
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
  sound.sample=(name,beat,level)=>{beat.peak=level}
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

test('Дождь плавно возвращается с той же записи, капли слышны только в дождь',async()=>{
  const {sound,starts}=waterScene()
  sound.ctx.decodeAudioData=()=>({name:'rain',duration:13.5})
  sound.samples.drip=takes('drip')
  sound.setLandscape(1,30,0)
  await sound.loadSample('rain.mp3','data:audio/mpeg;base64,AA==')
  const rain=starts[0].source
  assert.equal(rain.gain.out,sound.rain)
  assert.equal(rain.loop,true)
  assert.equal(rain.loopEnd-rain.loopStart,13)
  sound.setLandscape(1,35,1)
  assert.equal(sound.rain.gain.calls.length,1)
  sound.ambient()
  assert.equal(starts.length,1)
  sound.ctx.currentTime+=2
  sound.ambient()
  assert.equal(starts[1].source.buffer.name,'drip')
  assert.equal(starts[1].source.gain.out.bus,sound.rain)
  assert.ok(Math.abs(starts[1].length-.32)<.001)
  sound.ctx.currentTime+=1
  sound.ambient()
  assert.equal(starts.length,2)
  for(const weather of [0,2]){
    sound.setLandscape(weather,30,0)
    sound.ctx.currentTime+=7
    sound.ambient()
    assert.equal(sound.rain.gain.calls.at(-1),0)
    assert.equal(starts.length,2)
  }
  sound.setLandscape(1,30,0)
  assert.ok(sound.rain.gain.calls.at(-1)>0)
  sound.ctx.currentTime+=3
  sound.paused=true
  sound.ambient()
  sound.paused=false
  sound.muted=true
  sound.ambient()
  assert.equal(starts.length,2)
  sound.muted=false
  sound.ambient()
  assert.equal(starts.length,3)
  assert.notEqual(starts[1].offset,starts[2].offset)
  assert.equal(sound.currents.length,1)
  sound.classic()
  assert.equal(sound.rain.gain.calls.at(-1),0)
})

test('При неподвижной камере ливень набирает силу, уровень реки не меняется',()=>{
  const {sound}=waterScene()
  for(const intensity of [.035,.4,.401,1])sound.setLandscape(1,8,0,intensity)
  const levels=sound.rain.gain.calls
  assert.equal(levels.length,3)
  assert.ok(levels[0]<levels[1]&&levels[1]<levels[2])
  assert.equal(sound.stream.gain.calls.length,1)
  sound.setLandscape(0,8,0)
  assert.equal(levels.at(-1),0)
})

test('Грохот догоняет лавину один раз через 3,5 секунды, при паузе и смене главы затихает',()=>{
  const {sound,starts}=waterScene()
  sound.nature=sound.gain()
  sound.master=sound.gain()
  sound.battle=sound.gain()
  sound.samples.avalanche={buffer:{name:'avalanche',duration:13.5},take:-1}
  const camera={matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,11,6,4,1]}}
  const frame=t=>sound.setAvalanche(avalancheAge(t),camera)
  frame(5)
  frame(8.49)
  assert.equal(starts.length,0)
  frame(8.51)
  frame(8.51)
  frame(8.6)
  assert.equal(starts.length,1)
  assert.equal(starts[0].length,4.5)
  const first=sound.rumble
  sound.setPaused(true)
  assert.equal(first.gain.calls.at(-1),0)
  sound.paused=false
  frame(8.6)
  frame(97.42)
  frame(97.6)
  assert.equal(starts.length,2)
  assert.notEqual(starts[0].offset,starts[1].offset)
  const next=sound.rumble
  sound.resetAmbience()
  assert.equal(next.gain.calls.at(-1),0)
  frame(5)
  frame(10)
  frame(97.32)
  sound.muted=true
  frame(97.55)
  sound.muted=false
  frame(97.61)
  assert.equal(starts.length,2)
})

test('У водопада шум нарастает, при выходе из ущелья шум и гром затихают',()=>{
  const {sound}=waterScene()
  sound.weather=1
  sound.setFalls(40,.78)
  sound.setFalls(7.5,-.4)
  sound.setFalls(7.501,-.401)
  const levels=sound.falls.gain.calls
  const tone=sound.fallTone.frequency.calls
  assert.ok(tone[1]>tone[0])
  assert.ok(levels[1]>levels[0]&&levels[0]>0)
  assert.equal(levels.length,2)
  assert.ok(sound.plunge.pan.calls[0]>0 && sound.plunge.pan.calls[1]<0)
  sound.setFalls(7.5,-.4,.1)
  sound.setFalls(7.5,-.4,2.9)
  const echo=sound.storm
  sound.setFalls()
  assert.equal(levels.at(-1),0)
  assert.equal(echo.gain.calls.at(-1),0)
  assert.equal(sound.storm,null)
})

test('Гром приходит после зарницы один раз, с паузой и сменой погоды',()=>{
  const {sound,starts:rolls}=waterScene()
  sound.samples.thunder={buffer:{name:'thunder',duration:24},take:-1}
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
  const [first,second,third,fourth,fifth,sixth]=flashes
  frame(first)
  frame(first+2.6)
  assert.equal(rolls.length,0)
  frame(first+2.9)
  frame(first+2.9)
  frame(first+3.1)
  assert.equal(rolls.length,1)
  assert.equal(rolls[0].time,first+2.9)
  assert.equal(rolls[0].source.buffer.name,'thunder')
  assert.equal(rolls[0].length,8)
  const echo=rolls[0].source.gain.out.bus
  assert.equal(echo.out,sound.rain)
  frame(second)
  frame(second+1,0)
  frame(second+2)
  frame(second+3)
  frame(third)
  sound.paused=true
  frame(third+3)
  sound.paused=false
  frame(third+3)
  assert.equal(rolls.length,1)
  assert.equal(echo.gain.calls.at(-1),0)
  frame(fourth)
  frame(fourth+2.9)
  assert.equal(rolls.length,2)
  assert.notEqual(rolls[0].offset,rolls[1].offset)
  assert.notEqual(rolls[1].source.gain.out.bus,echo)
  frame(fifth)
  sound.muted=true
  frame(fifth+2.9)
  sound.muted=false
  frame(fifth+3.1)
  frame(sixth)
  frame(sixth+5)
  assert.equal(rolls.length,2)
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
  sound.sample=(name,out,level)=>pops.push({name,out,level})
  sound.ambient()
  assert.equal(pops.length,1)
  assert.equal(pops[0].name,'crackle')
  assert.equal(pops[0].out,sound.hearth)
  assert.ok(pops[0].level>0 && sound.nextCrackle>7)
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
