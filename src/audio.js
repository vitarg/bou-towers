import { trackDistance } from './terrain.js'

const random = (lo, hi) => lo + Math.random() * (hi - lo)
// A cannon adds more pressure to a volley but should stay clear over smaller shots.
const weapons = {
  rifle:  {interval:.055, pressure:.64, sensitivity:.87},
  pistol: {interval:.06,  pressure:.55, sensitivity:.8},
  cannon: {interval:.09,  pressure:1,   sensitivity:.19},
  archer: {interval:.065, pressure:.43, sensitivity:.32},
  impact: {interval:.085, pressure:.12, sensitivity:1.15},
  blast:  {interval:.09,  pressure:.67, sensitivity:.41},
}
const combat = {
  shield: .076, land: .073, skitter: .078, leak: .24,
  'hoof-stone': .093, 'hoof-wood': .093, 'hoof-earth': .109,
  'step-stone': .19, 'step-wood': .19, 'step-earth': .215,
}

const controls = {click:.31, select:.36, buy:.39, sell:.43, deny:.36}
const courtyard = {door:.3, latch:.27, shutter:.21, well:.36, pour:.28}
const classicRiver = {level: .11, pan: -.16, hz: 5100}

// Delay, stereo position, level and high-frequency cutoff for each reflection.
const reflections = {
  field: [[.16, -.72, .21, 1450], [.32, .68, .11, 1450]],
  ridge: [[.185, -.54, .414, 3240], [.369, .56, .248, 2190], [.659, -.28, .157, 1490]],
  ford: [[.068, .15, .132, 1080]],
}

function passAcoustics(roads) {
  const [ridge, ford] = roads.map(road => trackDistance([road]))
  const shots = new WeakMap()
  return shot => {
    // Both the hero and the target may have moved by the time we replay this shot.
    if (shots.has(shot)) return shots.get(shot)
    const source = shot.from ?? shot.origin ?? shot.pad
    if (!source) return
    const toRidge = ridge(source.x, source.z), toFord = ford(source.x, source.z)
    let road
    if (toRidge + 1 < toFord) road = 'ridge'
    else if (toFord + 1 < toRidge) road = 'ford'
    else if (Math.min(toRidge, toFord) > 1 && shot.target) {
      // The middle towers cover both approaches. Once the roads meet,
      // the enemy's original gate no longer tells us where the shot went.
      const {x, z, path} = shot.target
      if (path === 0 && ford(x, z) > 1) road = 'ridge'
      if (path === 1 && ridge(x, z) > 1) road = 'ford'
    }
    shots.set(shot, road)
    return road
  }
}

export class GameAudio {
  constructor() {
    this.samples = {}
    this.responses = {}
    this.muted = this.paused = false
    this.last = {}
    this.weather = 0
    this.rainfall = 0
    this.gust = null
    this.currents = []
    this.sites = new Map()
    this.yard = new Map()
  }

  unlock() {
    if (this.unavailable) return
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.setup()
        const files = import.meta.glob('../art/audio/*.{wav,mp3}', {query:'?url&inline', import:'default', eager:true})
        for (const [path, url] of Object.entries(files)) {
          this.loadSample(path, url).catch(error => console.warn('Не удалось загрузить звук', path, error))
        }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      this.unavailable = true
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  gain(out, volume) {
    const node = this.ctx.createGain()
    node.gain.value = volume
    node.connect(out)
    return node
  }

  pan(out, position) {
    const node = this.ctx.createStereoPanner()
    node.pan.value = Math.max(-1, Math.min(1, position))
    node.connect(out)
    return node
  }

  filter(out, type, hz, q) {
    const node = this.ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(out)
    return node
  }

  noise(out) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.buffer
    src.loop = true
    src.connect(out)
    return src
  }

  // The river, waterfall and rain loops have a quarter second of matching
  // sound on either side of the whole seconds. Skip the decoder padding.
  current(out, buffer) {
    const swell = this.gain(out, 0)
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.loopStart = .25
    source.loopEnd = .25 + Math.floor(buffer.duration)
    source.connect(swell)
    source.start(0, random(source.loopStart, source.loopEnd))
    const now = this.ctx.currentTime
    swell.gain.setTargetAtTime(1, now, .18)
    this.currents.push({source, swell, next: now + random(2, 4)})
  }

  async loadSample(path, url) {
    const name = path.slice(path.lastIndexOf('/') + 1, -4)
    const response = await fetch(url)
    const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer())
    if (name === 'river') this.current(this.riverTone, buffer)
    else if (name === 'rain') this.current(this.rain, buffer)
    else if (name === 'waterfall') {
      // The camera can enter the pass before or after decoding completes.
      this.fallBuffer = buffer
      if (this.fallTone) this.current(this.fallTone, buffer)
    } else if (name === 'ridge' || name === 'ford') {
      this.responses[name] = buffer
      // Rebuild a route if the first shot came before decoding finished.
      this[name] = null
    } else this.samples[name] = {buffer, take: -1}
  }

  // Each one-shot file contains three equal-length takes.
  sample(name, out, level, pitch, {flight, take, short} = {}) {
    const clip = this.samples[name]
    if (!clip) return
    const source = this.ctx.createBufferSource()
    source.buffer = clip.buffer
    const length = clip.buffer.duration / 3
    clip.take = take ?? (clip.take < 0 ? 0 : (clip.take + 1 + Math.floor(Math.random() * 2)) % 3)
    source.playbackRate.value = flight ? length / flight : pitch
    const volume = this.gain(out, level)
    // At the ford let the water mask the reflections baked into the clip.
    if (short) volume.gain.setTargetAtTime(0, this.ctx.currentTime + .3 * length / pitch, .09 * length / pitch)
    source.connect(volume)
    source.start(this.ctx.currentTime, clip.take * length, length)
    return source
  }

  // The wall takes .45 s and the hatch and flag another .39 s. An upgrade
  // starts at the hatch. The short edits keep the same weight at double speed.
  construct(action, pad, speed) {
    this.finishSite(pad)
    if (!this.ctx || this.muted || this.paused) return
    const take = {archer:0, rifle:1, cannon:2}[pad.tower.kind]
    const name = speed === 2 ? action + '-fast' : action
    const bus = this.gain(this.battle, .47)
    const source = this.sample(name, this.pan(bus, pad.x / 30), 1, random(.98, 1.02), {take})
    if (!source) return
    this.sites.set(pad, bus)
    source.onended = () => {
      if (this.sites.get(pad) === bus) this.sites.delete(pad)
    }
  }

  finishSite(pad) {
    const bus = this.sites.get(pad)
    if (!bus) return
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, .024)
    this.sites.delete(pad)
  }

  // Follow the moving listener even during a pour. The door hinges and
  // pitchers are already in world space, including on the mirrored map.
  listenYard(camera) {
    for (const voice of this.yard.values()) {
      const {point,bus,out} = voice
      const m = camera.matrixWorld.elements
      const x = point.x-m[12], y = point.y-m[13], z = point.z-m[14]
      const distance = Math.hypot(x,y,z)
      const side = (x*m[0]+y*m[1]+z*m[2]) / Math.max(1,distance)
      const now = this.ctx.currentTime
      const volume = 1 / (1 + (distance / 15)**2)
      const pan = Math.max(-.9, Math.min(.9, side*1.9))
      if (voice.volume === undefined) {
        bus.gain.value = volume
        out.pan.value = pan
      } else {
        if (volume !== voice.volume) bus.gain.setTargetAtTime(volume, now, .025)
        if (pan !== voice.pan) out.pan.setTargetAtTime(pan, now, .025)
      }
      voice.volume = volume
      voice.pan = pan
    }
  }

  stopYard() {
    for (const {bus} of this.yard.values()) bus.gain.setTargetAtTime(0, this.ctx.currentTime, .012)
    this.yard.clear()
  }

  yardAction(group, point, speed, pan, gain) {
    const {name,stop} = point
    const now = this.ctx.currentTime
    const old = group.yard.get(name)
    // The upper gallery has several windows with the same closing time.
    if (old && !stop && now - old.at < .095) return
    if (old) {
      old.bus.gain.setTargetAtTime(0, now, .023)
      group.yard.delete(name)
    }
    if (stop) return
    const slow = group !== this
    const bus = this.gain(slow ? group.out : this.battle, slow ? gain : 0)
    const out = this.pan(bus, pan)
    const pitch = random(.95,1.05) * (slow ? .81 : speed === 2 ? 1.09 : 1)
    const voice = this.sample(name, out, courtyard[name], pitch)
    if (!voice) return
    group.yard.set(name, {point,bus,out,at:now})
    voice.onended = () => {
      if (group.yard.get(name)?.bus === bus) group.yard.delete(name)
    }
  }

  echoes(out, road = 'field') {
    const field = this.gain(out, 1)
    // Only the reflections pass through the short stereo response. One
    // convolver serves the entire road, even during overlapping volleys.
    let reflected = field
    if (this.responses[road]) {
      reflected = this.ctx.createConvolver()
      reflected.normalize = false
      reflected.buffer = this.responses[road]
      // Decoding resamples the 48 kHz impulse to the device's sample rate.
      field.connect(this.gain(reflected, 48000 / this.ctx.sampleRate))
    }
    for (const [seconds, side, level, hz] of reflections[road]) {
      const echo = this.ctx.createDelay()
      echo.delayTime.value = seconds
      echo.connect(this.filter(this.pan(this.gain(out, level), side), 'lowpass', hz, .45))
      reflected.connect(echo)
    }
    return field
  }

  stopPasses() {
    // A quick resume must not reopen delays still holding a previous shot.
    if (!this.passBus) return
    this.passBus.gain.setTargetAtTime(0, this.ctx.currentTime, .009)
    this.ridge = this.ford = this.passBus = null
  }

  setup() {
    const c = this.ctx
    this.master = this.gain(c.destination, 0)
    this.mix = c.createDynamicsCompressor()
    this.mix.threshold.value = -17
    this.mix.knee.value = 10
    this.mix.ratio.value = 5
    this.mix.attack.value = .001
    this.mix.release.value = .18
    this.mix.connect(this.master)
    this.nature = this.gain(this.mix, 0)
    this.battle = this.gain(this.mix, 0)
    this.field = this.echoes(this.battle)

    this.buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
    const samples = this.buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1)

    this.wind = this.gain(this.nature, .07)
    this.stream = this.gain(this.nature, classicRiver.level)
    this.bankPan = this.pan(this.stream, classicRiver.pan)
    this.riverTone = this.filter(this.bankPan, 'lowpass', classicRiver.hz, 0)
    this.rain = this.gain(this.nature, 0)
    this.birds = this.gain(this.nature, this.nextBird === Infinity ? 0 : 1)
    const breeze = this.filter(this.wind, 'lowpass', 1150, 0)
    for (const side of [-.65, .65]) {
      const air = this.filter(this.pan(breeze, side), 'bandpass', random(230, 380), .68)
      this.noise(air).start(0, random(0, 4))
    }
    this.nextRipple = c.currentTime + random(.65, 1.85)
    this.nextSpray = c.currentTime + random(.65, 1.85)
    this.nextBird ??= c.currentTime + 1.5
    this.nextGust = 0
    this.weapons = this.gain(this.battle, .8)
    this.update()
  }

  setMuted(value) {
    if (this.muted === value) return
    if (value) this.stopReplay()
    this.muted = value
    this.update()
  }

  setPaused(value) {
    if (this.paused === value) return
    this.paused = value
    this.update()
  }

  update() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.setTargetAtTime(this.muted ? 0 : .75, t, .012)
    this.nature.gain.setTargetAtTime(this.paused ? .22 : 1, t, .18)
    this.battle.gain.setTargetAtTime(this.paused ? 0 : 1, t, .009)
    clearInterval(this.timer)
    if (this.paused || this.muted) {
      this.setApproach(0)
      this.stopAvalanche()
      this.stopPasses()
      this.stopYard()
      for (const pad of this.sites.keys()) this.finishSite(pad)
    }
    if (!this.paused && !this.muted) this.timer = setInterval(() => this.ambient(), 100)
  }

  resetAmbience(battle) {
    this.setAvalanche()
    this.stopPasses()
    this.shotRoad = battle?.index === 1 ? passAcoustics(battle.roads) : null
    this.setApproach(0)
    this.stopYard()
    for (const pad of this.sites.keys()) this.finishSite(pad)
    this.hushUntil = 0
    this.nextBird = (this.ctx?.currentTime ?? 0) + 1.5
  }

  setGust(strength) {
    if (!this.wind) return
    const gust = strength === null ? null : Math.round(Math.max(0, Math.min(1, strength)) * 48)
    if (gust === this.gust) return
    this.gust = gust
    if (gust === null) this.nextGust = 0
    else this.wind.gain.setTargetAtTime(.025 + .09 * gust / 48, this.ctx.currentTime, .14)
  }

  classic() {
    this.setGust(null)
    this.setAvalanche()
    if (!this.stream || this.bank === undefined) return
    this.bank = this.close = undefined
    this.setFalls()
    this.setFire()
    this.weather = this.rainfall = 0
    const now = this.ctx.currentTime
    this.rain.gain.setTargetAtTime(0, now, .2)
    this.stream.gain.setTargetAtTime(classicRiver.level, now, .15)
    this.bankPan.pan.setTargetAtTime(classicRiver.pan, now, .15)
    this.riverTone.frequency.setTargetAtTime(classicRiver.hz, now, .15)
  }

  // Start the low rush of the falls only when the pass first comes into
  // earshot. A moving listener changes the balance, never restarts the loop.
  setFalls(distance, pan=0, flashAge) {
    if (!this.ctx) return
    const here = distance !== undefined
    if (!here && !this.falls) return
    if (!this.falls) {
      this.falls = this.gain(this.nature, 0)
      this.plunge = this.pan(this.falls, 0)
      this.fallTone = this.filter(this.plunge, 'lowpass', 1800, 0)
      if (this.fallBuffer) this.current(this.fallTone, this.fallBuffer)
    }
    const now = this.ctx.currentTime
    const wet = here && this.weather === 1
    // Let this echo die away even if the player immediately brings rain back.
    if (!wet && this.storm) {
      this.storm.gain.setTargetAtTime(0, now, .16)
      this.storm = null
    }
    // Arm one peal during the flash. Clearing skies and large jumps in
    // scene time cancel it, even if rain returns before the sound arrives.
    if (!wet || !(flashAge >= 0 && flashAge < 4)) this.peal = false
    else if (flashAge < 1.16) this.peal = true
    if (this.peal && flashAge >= 2.8) {
      this.peal = false
      if (!this.muted && !this.paused) {
        this.storm ??= this.gain(this.rain, 1)
        this.sample('thunder', this.pan(this.storm, random(-.23, .23)), 1, random(.965, 1.035))
      }
    }
    const near = here ? Math.round(32/(1+(distance/19)**2)) : 0
    const side = Math.round(Math.max(-.84,Math.min(.84,pan))*20)
    if (near === this.proximity && side === this.side) return
    this.proximity = near
    this.side = side
    this.falls.gain.setTargetAtTime(.46 * (near / 32) ** 3, now, .24)
    this.fallTone.frequency.setTargetAtTime(1200 + near * 205, now, .28)
    this.plunge.pan.setTargetAtTime(side/20, now, .22)
  }

  stopAvalanche() {
    if (!this.rumble) return
    this.rumble.gain.setTargetAtTime(0, this.ctx.currentTime, .036)
    this.rumble = null
  }

  // Sound reaches the valley after the snow has started moving. Cross the
  // arrival on the scene clock so a pause or a seek cannot queue a late roar.
  setAvalanche(age, camera) {
    const last = this.slideAge
    this.slideAge = age
    if (age === undefined || age < last) this.stopAvalanche()
    if (!(last < 3.5 && age >= 3.5 && age - last <= 1.05) || this.paused || this.muted || !this.ctx) return
    const m = camera.matrixWorld.elements
    const x = 23-m[12], y = 17-m[13], z = -49-m[14]
    const side = (x*m[0]+y*m[1]+z*m[2]) / Math.max(1,Math.hypot(x,y,z))
    const bus = this.rumble = this.gain(this.nature, .29)
    const voice = this.sample('avalanche', this.pan(bus, .76*side), 1, random(.95,1.02))
    if (voice) voice.onended = () => { if (this.rumble === bus) this.rumble = null }
  }

  // Keep the banks in stereo at the bridge and shift the whole stream
  // towards its visible side in a wide shot. Quantize slow camera drift so
  // that tiny changes don't schedule a new audio ramp every display frame.
  setLandscape(weather, distance, pan, rainfall=1) {
    if (!this.stream) return
    const bank = Math.round(Math.max(-1, Math.min(1, pan)) * 16)
    const close = Math.round(Math.max(0, 1 - distance / 19) * 32)
    const intensity = weather === 1 ? Math.round(rainfall * 40) : 0
    const t = this.ctx.currentTime
    if (this.rainfall !== intensity) {
      this.rainfall = intensity
      this.rain.gain.setTargetAtTime(.15 * intensity / 40, t, .27)
    }
    if (this.bank === bank && this.close === close && this.weather === weather) return
    this.bank = bank
    this.close = close
    if (this.weather !== weather) {
      this.weather = weather
      if (weather === 1) this.nextDrop = t + random(.55, 1.91)
    }
    const snow = weather === 2
    const volume = (.035 + .235 * (close / 32) ** 2) * (snow ? .59 : 1)
    this.stream.gain.setTargetAtTime(volume, t, .19)
    this.riverTone.frequency.setTargetAtTime(1600 + 200 * close, t, .31)
    this.bankPan.pan.setTargetAtTime(bank / 26, t, .24)
  }

  // One bed of embers shared by all the lookouts, with a much closer,
  // irregular crackle. Panning follows the fires visible to the listener.
  setFire(source) {
    if (!this.ctx || (!source && !this.fire)) return
    if (!this.fire) {
      this.fire = this.gain(this.nature, 0)
      this.hearth = this.pan(this.fire, 0)
      const brush = this.filter(this.hearth, 'bandpass', 920, .74)
      const ash = this.filter(this.gain(this.hearth, .63), 'lowpass', 410, .75)
      this.noise(brush).start(0, random(0, 4))
      this.noise(ash).start(0, random(0, 4))
      this.nextCrackle = 0
    }
    const now = this.ctx.currentTime
    const level = now < this.hushUntil ? 0 : Math.round((source?.level ?? 0)*128)/128
    const pan = Math.round((source?.pan ?? 0)*64)/64
    if (level !== this.heat) this.fire.gain.setTargetAtTime(level*.0076, now, .16)
    if (pan !== this.firePan) this.hearth.pan.setTargetAtTime(pan, now, .13)
    this.heat = level
    this.firePan = pan
  }

  // A single, distant group behind the bend. Its last few contacts fade
  // together as the visible horses take over, even on a quick pause/resume.
  setApproach(level, pan = 0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (!(level > 0) || this.muted || this.paused || this.ctx.state !== 'running') {
      if (this.approach) {
        this.approach.bus.gain.setTargetAtTime(0, now, .018)
        this.approach = null
      }
      return
    }
    const volume = Math.round(Math.sqrt(Math.min(1, level)) * 48) / 48
    const side = Math.round(Math.max(-1, Math.min(1, pan)) * 28) / 32
    if (!this.approach) {
      const bus = this.gain(this.battle, volume)
      this.approach = {bus, road:this.pan(bus, side), volume, side, next:0}
    }
    const group = this.approach
    if (volume !== group.volume) group.bus.gain.setTargetAtTime(volume, now, .045)
    if (side !== group.side) group.road.pan.setTargetAtTime(side, now, .075)
    group.volume = volume
    group.side = side
    if (now < group.next) return
    this.sample('approach', group.road, .19, random(.9, 1.06))
    group.next = now + random(.43, .56)
  }

  // A short transient followed by an exponential decay, with a pitch or filter sweep.
  layer(out, t, type, hz, end, volume, duration, attack = .003) {
    const env = this.gain(out, 0)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + attack)
    env.gain.exponentialRampToValueAtTime(.00001, t + duration)
    const noisy = type === 'lowpass' || type === 'bandpass'
    const node = noisy ? this.filter(env, type, hz, .83) : this.ctx.createOscillator()
    const source = noisy ? this.noise(node) : node
    if (!noisy) {
      source.type = type
      source.connect(env)
    }
    node.frequency.setValueAtTime(hz, t)
    node.frequency.exponentialRampToValueAtTime(end, t + duration * .65)
    if (noisy) source.start(t, random(0, 4))
    else source.start(t)
    source.stop(t + duration)
  }

  ambient() {
    if (this.paused || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (this.gust === null && now >= this.nextGust) {
      this.wind.gain.setTargetAtTime(this.bank===undefined?random(.04, .16):random(.025, .097), now, 1.1)
      this.nextGust = now + random(2, 6)
    }
    if (this.heat && now >= this.nextCrackle) {
      const count = Math.floor(random(1,5))
      for (let i=0; i<count; i++) {
        const t = now+random(0,.091)
        this.layer(this.hearth, t, 'bandpass', random(2800,5700), random(780,2300),
          random(.5,3.8), random(.013,.072), .001)
        if (!i) this.layer(this.hearth, t, 'lowpass', 1470, 410, random(.28,1.1), .084)
      }
      this.nextCrackle = now+random(.064,.39)
    }
    for (const flow of this.currents) {
      if (now < flow.next) continue
      flow.swell.gain.setTargetAtTime(random(.86, 1.08), now, .55)
      flow.source.playbackRate.setTargetAtTime(random(.974, 1.025), now, .8)
      flow.next = now + random(2, 4.9)
    }
    const near = this.close === undefined ? .65 : this.close / 32
    if (near > .2 && now >= this.nextRipple) {
      const bank = this.pan(this.riverTone, random(-.42, .42))
      this.sample('ripple', bank, near * random(.49, .76), random(.89, 1.1))
      this.nextRipple = now + random(1.55, 3.8)
    }
    if (this.proximity > 16 && now >= this.nextSpray) {
      const rocks = this.pan(this.fallTone, random(-.31, .31))
      this.sample('spray', rocks, this.proximity / 32 * random(.46, .74), random(.9, 1.13))
      this.nextSpray = now + random(1.45, 3.3)
    }
    if (this.weather === 1 && now >= this.nextDrop) {
      const eaves = this.pan(this.rain, random(-.62, .62))
      this.sample('drip', eaves, random(.79, 1.04), random(.91, 1.09))
      this.nextDrop = now + random(2.74, 5.84)
    }
    if (!this.weather && now >= this.nextBird) {
      this.birds.gain.setTargetAtTime(1, now, .48)
      const out = this.pan(this.birds, random(-.9, .9))
      const pitch = random(2150, 3100)
      const count = Math.floor(random(2, 5))
      for (let i = 0; i < count; i++) {
        const hz = pitch * random(.8, 1.1)
        this.layer(out, now + i * .17, 'sine', hz, hz * (i % 2 ? .77 : 1.44), .028, .16, .052)
      }
      this.nextBird = now + random(7, 17)
    }
  }

  // Keep the replay's echoes and rate limits separate from the live mix.
  // Fade them as a group when seeking, pausing or returning to the field.
  stopReplay() {
    if (!this.replay) return
    this.replay.out.gain.setTargetAtTime(0, this.ctx.currentTime, .009)
    this.replay = null
  }

  action(f, pan, shot, volume) {
    const name = f.type === 'fire' ? f.weapon ?? f.kind
      : f.type === 'hoof' || f.type === 'step' ? f.type + '-' + f.surface
      : f.arrow?.glance ? 'shield' : f.type
    this.play(name, pan, name === 'yard' ? f : shot ?? f.sound, volume === undefined ? 1 : .25, f.surface, volume)
  }

  play(name, pan = 0, shot, speed = 1, surface, gain) {
    const slow = gain !== undefined
    const weapon = weapons[name]
    const interval = weapon?.interval ?? combat[name]
    const road = shot && (name === 'rifle' || name === 'pistol' || name === 'cannon')
      ? this.shotRoad?.(shot) : undefined
    // Follow live events even with sound off. A replay can't quiet the
    // valley, and unmuting mid-wave mustn't bring the birds back early.
    if (!slow && !this.paused && weapon && name !== 'impact' && name !== 'blast' && this.nextBird !== Infinity) {
      this.nextBird = Infinity
      this.birds?.gain.setTargetAtTime(0, this.ctx.currentTime, .009)
    }
    if (!slow && (name === 'clear' || name === 'win' || name === 'lose')) {
      this.setApproach(0)
      if (this.nextBird === Infinity) {
        this.hushUntil = this.nextBird = (this.ctx?.currentTime ?? 0) + 3.5
        this.setFire()
      }
    }
    if (!this.ctx || this.muted || (!slow && this.paused && (interval || name === 'yard'))) return
    if (slow && !this.replay) {
      const out = this.gain(this.mix, .82)
      this.replay = {out, field:this.echoes(out), last:{}, yard:new Map()}
    }
    const group = slow ? this.replay : this
    if (name === 'yard') return this.yardAction(group, shot, speed, pan, gain)
    const now = this.ctx.currentTime
    // Merge volleys on each side, keeping hero and upgrade follow-ups.
    // In a replay, a distant footfall mustn't silence a close one.
    const boot = name.startsWith('step-')
    const footfall = boot || name.startsWith('hoof-')
    const clip = name === 'impact' && shot?.tower?.kind === 'archer' ? 'arrow' : name
    const key = weapon ? clip + (shot?.origin ? 'Hero' : pan < 0 ? 'Left' : 'Right') + (road ?? '')
      : footfall && gain >= .42 ? name + 'Near' : name
    const last = group.last[key]
    const followUp = last && shot && shot.tower === last.tower && shot.time !== last.time
    if (last && !followUp && now - last.at < (interval ?? .04)) return
    if (footfall && !slow) {
      // Across two roads a crowd can otherwise trigger all three surfaces at once.
      const gait = boot ? 'lastBoot' : 'lastHoof'
      if (now - group[gait] < (boot ? .117 : .069)) return
      group[gait] = now
    }
    group.last[key] = {at:now, tower:shot?.tower, time:shot?.time}
    let level = 1
    const bus = slow ? group.field : weapon ? this.weapons : combat[name] ? this.field : this.mix
    // The clips already contain stereo reflections. Keep the centre clear when
    // an entire wave approaches along one side of the map.
    const width = slow ? .52 + .26 * gain : weapon ? .48 : .78
    // Share each road's reflections across a volley. Only the muzzle report
    // goes through them, never the moving projectile or its impact.
    let launch = bus
    if (road) {
      const passes = slow ? group.out : (this.passBus ??= this.gain(bus, 1))
      launch = group[road] ??= this.echoes(passes, road)
    }
    const out = this.pan(launch, pan * width)
    if (controls[name]) {
      this.sample(name, out, controls[name], random(.976, 1.024))
      return
    }
    if (footfall) {
      // Cap overlapping contacts without taking headroom from the weapons.
      const recent = group.steps ? group.steps * Math.exp((group.lastStep - now) / .16) : 0
      group.steps = recent + (gain ?? 1)
      group.lastStep = now
      const weight = boot ? .137 : name === 'hoof-earth' ? .207 : .26
      const volume = weight * (slow ? gain * (1 + gain) : 1) / Math.sqrt(1 + .6 * recent)
      this.sample(name, out, volume, random(.92, 1.08) * (slow ? .74 : 1))
      return
    }
    if (weapon) {
      // Leave room for signals and footsteps without ducking the entire mix.
      const recent = group.pressure ? group.pressure * Math.exp((group.lastShot - now) / .132) : 0
      group.pressure = recent + weapon.pressure
      group.lastShot = now
      level = 1 / Math.sqrt(1 + recent * weapon.sensitivity)
      if (shot?.origin) level *= name === 'impact' ? .44 : .91
      const volume = level * (gain ?? 1)
      this.sample(clip, out, volume, random(.966, 1.035) * (slow ? .74 : 1), {short:road === 'ford'})
      if (name === 'archer' || name === 'cannon') {
        // Keep the bow or barrel at the tower. Only the projectile moves.
        const arrow = name === 'archer'
        const flight = (shot?.flight ?? (arrow ? .23 : .34)) / speed
        const pass = this.pan(bus, pan * width)
        if (shot?.target) {
          pass.pan.setValueAtTime(pan * width, now)
          pass.pan.linearRampToValueAtTime(slow ? 0 : shot.target.x / 21 * width, now + flight)
        }
        this.sample(arrow ? 'flight' : 'shell', pass, volume, 1, {flight})
      }
      if (name !== 'blast' || !surface) return
    }
    const pitch = random(.91, 1.09) * (slow ? .74 : 1)
    const stretch = slow ? 1.4 : 1
    const strike = (type, hz, end, volume, duration, delay = 0, attack) =>
      this.layer(out, now + delay*stretch, type, hz * pitch, end * pitch, volume * level * (gain ?? 1), duration*stretch, attack)

    switch (name) {
      case 'shield':
        // Short, inharmonic metallic scrape over the thud of the boss.
        strike('lowpass', 1090, 187, .51, .157)
        strike('bandpass', 5450, 2180, .44, .093)
        strike('bandpass', 2210, 4900, .29, .146, .008)
        strike('sine', 956, 907, .113, .372, .003, .001)
        strike('sine', 1726, 1661, .075, .281, .004, .001)
        strike('sine', 3140, 3009, .06, .184, .005, .001)
        break
      case 'skitter':
        strike('bandpass', 4300, 1400, .28, .064)
        strike('bandpass', 2840, 710, .18, .082, .075)
        break
      case 'land':
        strike('lowpass', 1520, 196, .36, .116)
        strike('bandpass', 3430, 830, .17, .082, .006)
        break
      case 'blast': {
        // A few small fragments land on the actual road or bridge.
        const hz = surface === 'stone' ? 3450 : surface === 'wood' ? 1690 : 755
        for (const dt of [.116, .188, .31]) {
          strike('bandpass', hz * random(.8, 1.28), 370, .14 - dt * .3, .114, dt + random(0, .025))
        }
        break
      }
      case 'dash':
      case 'trail':
        for (const dt of [0,.08,.15,.21]) strike('lowpass', 530, 115, .31, .17, dt)
        break
      case 'flag':
        strike('bandpass', 880, 2300, .34, .27, 0, .065)
        strike('triangle', 300, 127, .19, .16, .15)
        break
      case 'wave':
        for (const dt of [0, .11, .38]) {
          strike('sine', 146, 81, .3, .46, dt)
          strike('bandpass', 760, 260, .28, .27, dt)
        }
        break
      case 'leak':
      case 'lose':
        strike('triangle', 172, 49, .43, .76)
        strike('lowpass', 820, 130, .79, .84)
        if (name === 'lose') strike('lowpass', 1250, 55, .8, 2.4, .27, .21)
        break
      case 'chime':
      case 'clear':
      case 'win':
        // A single struck bell with uneven metal partials.
        for (const [ratio, volume] of [[1, .17], [2.03, .071], [2.72, .037], [4.1, .02]]) {
          const hz = (name === 'win' ? 510 : name === 'chime' ? 620 : 760) * ratio
          strike('sine', hz, hz * .998, volume, (name === 'win' ? 3.8 : 1.5) / Math.sqrt(ratio))
          if (name === 'chime') strike('sine', hz*1.25, hz*1.248, volume, 1.7/Math.sqrt(ratio), .23)
        }
    }
  }
}
