import assert from 'node:assert/strict'
import test from 'node:test'
import { GameAudio } from '../src/audio.js'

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
