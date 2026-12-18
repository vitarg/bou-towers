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
