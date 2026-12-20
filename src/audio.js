const random = (lo, hi) => lo + Math.random() * (hi - lo)
const weapons = { rifle: .055, pistol: .06, cannon: .09, archer: .065, impact: .085, blast: .09 }
const combat = {
  ...weapons, shield: .076, land: .073, skitter: .078, leak: .24,
  'hoof-stone': .042, 'hoof-wood': .042, 'hoof-earth': .087,
}

export class GameAudio {
  constructor() {
    this.muted = this.paused = false
    this.last = {}
    this.weather = 0
    this.currents = []
    this.setBattle(0, 0)
  }

  unlock() {
    if (this.unavailable) return
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.setup()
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

  // Let each current swell and drift through the noise at its own speed.
  // Keep the camera's distance and direction on the downstream nodes.
  current(out) {
    const swell = this.gain(out, .72)
    const source = this.noise(swell)
    source.start(0, random(0, 4))
    this.currents.push({ source, swell, next: 0 })
  }

  // Scatter reports across the slopes instead of repeating the dry attack.
  // All weapons share one short stereo impulse response.
  weaponEcho() {
    const c = this.ctx
    const impulse = c.createBuffer(2, Math.ceil(c.sampleRate * .74), c.sampleRate)
    const scale = Math.sqrt(48000 / c.sampleRate)
    for (let side = 0; side < 2; side++) {
      const samples = impulse.getChannelData(side)
      const start = Math.round(c.sampleRate * (.047 + side * .017))
      for (let i = start; i < samples.length; i++) {
        const t = (i - start) / c.sampleRate
        const wall = Math.exp(-36 * Math.abs(t - .105 - side * .048))
        samples[i] = random(-1, 1) * scale * (.012 + wall * .017) * Math.exp(-7 * t)
      }
    }
    const echo = c.createConvolver()
    echo.normalize = false
    echo.buffer = impulse
    this.weapons.connect(echo)
    echo.connect(this.filter(this.battle, 'lowpass', 2160, 0))
  }

  echoes(out) {
    // Two distant slopes reflect the sounds of the fight.
    const field = this.gain(out, 1)
    for (const [seconds, side, level] of [[.16, -.72, .21], [.32, .68, .11]]) {
      const echo = this.ctx.createDelay()
      echo.delayTime.value = seconds
      echo.connect(this.filter(this.pan(this.gain(out, level), side), 'lowpass', 1450, .45))
      field.connect(echo)
    }
    return field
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
    this.stream = this.gain(this.nature, .025)
    this.rain = this.gain(this.nature, 0)
    // Soften the steady hiss behind the river, leaving individual drops clear.
    const breeze = this.filter(this.wind, 'lowpass', 1150, 0)
    const drizzle = this.filter(this.gain(this.rain, .58), 'lowpass', 3200, 0)
    this.banks = []
    this.levels = []
    this.water = []
    for (const side of [-.65, .65]) {
      const air = this.filter(this.pan(breeze, side), 'bandpass', random(230, 380), .68)
      const bank = this.pan(this.stream, side)
      this.banks.push(bank)
      const water = this.filter(this.filter(bank, 'lowpass', 1350, 0), 'bandpass', random(460, 720), .85)
      this.noise(air).start(0, random(0, 4))
      this.water.push({node:water, hz:water.frequency.value})
      const level = this.gain(water, side < 0 ? 1.28 : .72)
      this.levels.push(level)
      this.current(level)
      const patter = this.filter(this.pan(drizzle, side), 'bandpass', random(3500, 5300), .8)
      this.noise(patter).start(0, random(0, 4))
    }
    this.nextDrop = this.nextRipple = this.nextSpray = 0
    this.nextBird = c.currentTime + 1.5
    this.nextGust = this.nextBoot = this.nextHoof = 0
    this.weapons = this.gain(this.battle, 1)
    this.weaponEcho()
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
    if (!this.paused && !this.muted) this.timer = setInterval(() => this.ambient(), 100)
  }

  classic() {
    if (!this.stream || this.bank === undefined) return
    this.bank = this.close = undefined
    this.setFalls()
    this.setFire()
    this.weather = 0
    const now = this.ctx.currentTime
    this.rain.gain.setTargetAtTime(0, now, .2)
    this.stream.gain.setTargetAtTime(.025, now, .15)
    for (let i = 0; i < 2; i++) {
      this.banks[i].pan.setTargetAtTime(i ? .65 : -.65, now, .15)
      this.levels[i].gain.setTargetAtTime(i ? .72 : 1.28, now, .15)
      this.water[i].node.frequency.setTargetAtTime(this.water[i].hz, now, .15)
    }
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
      const spray = this.filter(this.gain(this.plunge, .28), 'lowpass', 1700, 0)
      this.current(this.filter(this.plunge, 'lowpass', 370, 0))
      this.current(this.filter(spray, 'bandpass', 1050, .85))
      this.storm = this.gain(this.nature, 0)
    }
    const now = this.ctx.currentTime
    const wet = here && this.weather === 1
    if (wet !== this.thundering) {
      this.thundering = wet
      this.storm.gain.setTargetAtTime(wet ? 1 : 0, now, .24)
    }
    // Arm one peal during the flash. Clearing skies and large jumps in
    // scene time cancel it, even if rain returns before the sound arrives.
    if (!wet || !(flashAge >= 0 && flashAge < 4)) this.peal = false
    else if (flashAge < 1.16) this.peal = true
    if (this.peal && flashAge >= 2.8) {
      this.peal = false
      if (!this.muted && !this.paused) this.thunder(now)
    }
    const near = here ? Math.round(32/(1+(distance/19)**2)) : 0
    const side = Math.round(Math.max(-.84,Math.min(.84,pan))*20)
    if (near === this.proximity && side === this.side) return
    this.proximity = near
    this.side = side
    this.falls.gain.setTargetAtTime(near*.0028, now, .24)
    this.plunge.pan.setTargetAtTime(side/20, now, .22)
  }

  thunder(now) {
    // The roll reaches us in several uneven reflections off the two walls.
    const side = random(-.73,.51)
    for (let i=0; i<4; i++) {
      const out = this.pan(this.storm, i%2 ? -side : side)
      const delay = i * random(.43,.91)
      this.layer(out, now+delay, 'lowpass', random(154,283), 56,
        random(.23,.41)/(1+.38*i), random(2.94,4.35), random(.16,.36))
    }
  }

  // Keep the banks in stereo at the bridge and shift the whole stream
  // towards its visible side in a wide shot. Quantize slow camera drift so
  // that tiny changes don't schedule a new audio ramp every display frame.
  setLandscape(weather, distance, pan) {
    if (!this.stream) return
    const bank = Math.round(Math.max(-1, Math.min(1, pan)) * 16)
    const close = Math.round(Math.max(0, 1 - distance / 19) * 32)
    if (this.bank === bank && this.close === close && this.weather === weather) return
    this.bank = bank
    this.close = close
    this.weather = weather
    const t = this.ctx.currentTime
    const snow = weather === 2
    const volume = (.007 + .037 * (close / 32) ** 2) * (snow ? .59 : 1)
    this.stream.gain.setTargetAtTime(volume, t, .19)
    this.rain.gain.setTargetAtTime(weather === 1 ? .022 : 0, t, .27)
    for (let i = 0; i < 2; i++) {
      this.levels[i].gain.setTargetAtTime(1, t, .19)
      this.water[i].node.frequency.setTargetAtTime(280 + (i ? 9 : 18)*close, t, .31)
      const centre = bank / 24
      const spread = Math.min(1 - Math.abs(centre), .3 + .27 * close / 32)
      this.banks[i].pan.setTargetAtTime(centre + (i ? spread : -spread), t, .24)
    }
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
    const level = Math.round((source?.level ?? 0)*128)/128
    const pan = Math.round((source?.pan ?? 0)*64)/64
    if (level !== this.heat) this.fire.gain.setTargetAtTime(level*.0076, now, .16)
    if (pan !== this.firePan) this.hearth.pan.setTargetAtTime(pan, now, .13)
    this.heat = level
    this.firePan = pan
  }

  setBattle(infantryCount, horseCount) {
    this.infantry = infantryCount
    this.horses = horseCount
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

  // A small crest breaks into a soft splash and a few short-lived bubbles.
  splash(out, now, strength) {
    this.layer(out, now, 'lowpass', random(950, 2100), random(380, 750),
      strength * random(.13, .32), random(.41, .83), random(.043, .122))
    const count = Math.floor(random(6, 16))
    for (let i = 0; i < count; i++) {
      const hz = 380 + Math.random() ** 2 * 1410
      this.layer(out, now + random(0, .37), 'sine', hz, hz * random(1.12, 1.59),
        strength * random(.13, .45), random(.032, .086))
    }
  }

  ambient() {
    if (this.paused || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (now >= this.nextGust) {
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
      flow.swell.gain.setTargetAtTime(random(.36, 1.05), now, random(.12, .43))
      flow.source.playbackRate.setTargetAtTime(random(.68, 1.04), now, .32)
      flow.next = now + random(.27, 1.42)
    }
    const near = this.close === undefined ? .65 : this.close / 32
    if (near > .2 && now >= this.nextRipple) {
      this.splash(this.banks[Math.random() < .5 ? 0 : 1], now, near)
      this.nextRipple = now + random(.37, .82) + Math.random() ** 3 * 1.4
    }
    if (this.proximity > 16 && now >= this.nextSpray) {
      this.splash(this.plunge, now, this.proximity / 64)
      this.nextSpray = now + random(.54, 1.86)
    }
    if (this.weather === 1 && now >= this.nextDrop) {
      // Sparse, close drops stand out against the continuous distant rain.
      const surface = this.pan(this.rain, random(-.92, .92))
      for (let i = 0; i < 3; i++) {
        const when = now + random(0, .32)
        this.layer(surface, when, 'bandpass', random(2600, 4300), 1380, random(.63, 1.08), .085)
      }
      this.nextDrop = now + random(.19, .45)
    }
    if (!this.weather && now >= this.nextBird) {
      const out = this.pan(this.nature, random(-.9, .9))
      const pitch = random(2150, 3100)
      const count = Math.floor(random(2, 5))
      for (let i = 0; i < count; i++) {
        const hz = pitch * random(.8, 1.1)
        this.layer(out, now + i * .17, 'sine', hz, hz * (i % 2 ? .77 : 1.44), .028, .16, .052)
      }
      this.nextBird = now + random(7, 17)
    }
    // Schedule footfalls slightly ahead of the timer so the gait stays regular.
    if (this.infantry && this.nextBoot <= now + .13) {
      const t = Math.max(now, this.nextBoot)
      const out = this.pan(this.battle, random(-.34, .34))
      const g = Math.min(.13, .045 + this.infantry * .009)
      this.layer(out, t, 'lowpass', 460, 100, g * 2, .22)
      this.layer(out, t + .02, 'bandpass', 1550, 540, g, .19, .024)
      this.nextBoot = t + random(.33, .39)
    }
    if (this.horses && this.nextHoof <= now + .13) {
      const t = Math.max(now, this.nextHoof)
      const out = this.pan(this.battle, random(-.4, .4))
      const g = Math.min(.12, .052 + this.horses * .013)
      for (const dt of [0, .076, .182]) {
        this.layer(out, t + dt, 'triangle', random(160, 260), 80, g, .132)
        this.layer(out, t + dt, 'bandpass', random(550, 940), 330, g * 2, .115)
      }
      this.nextHoof = t + random(.39, .44)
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
      : f.type === 'hoof' ? 'hoof-' + f.surface
      : f.arrow?.glance ? 'shield' : f.type
    this.play(name, pan, shot ?? f.sound, volume === undefined ? 1 : .25, f.surface, volume)
  }

  play(name, pan = 0, shot, speed = 1, surface, gain) {
    const slow = gain !== undefined
    if (!this.ctx || this.muted || (!slow && this.paused && combat[name])) return
    if (slow && !this.replay) {
      const out = this.gain(this.mix, .82)
      this.replay = {out, field:this.echoes(out), last:{}}
    }
    const group = slow ? this.replay : this
    const now = this.ctx.currentTime
    // Merge volleys on each side, keeping hero and upgrade follow-ups.
    // In a replay, a distant hoofbeat mustn't silence a close one.
    const hooves = slow && name.startsWith('hoof-')
    const key = weapons[name] ? name + (shot?.origin ? 'Hero' : pan < 0 ? 'Left' : 'Right')
      : hooves && gain >= .42 ? name + 'Near' : name
    const last = group.last[key]
    const followUp = last && shot && shot.tower === last.tower && shot.time !== last.time
    if (last && !followUp && now - last.at < (combat[name] || .04)) return
    group.last[key] = {at:now, tower:shot?.tower, time:shot?.time}
    let level = hooves ? 1 + gain : 1
    if (weapons[name]) {
      // Leave room for signals and footsteps without ducking the entire mix.
      const recent = group.pressure ? group.pressure * Math.exp((group.lastShot - now) / .16) : 0
      group.pressure = recent + (name === 'impact' ? .12 : name === 'archer' ? .32 : 1)
      group.lastShot = now
      level = 1 / Math.sqrt(1 + recent)
    }
    const bus = slow ? group.field : weapons[name] ? this.weapons : combat[name] ? this.field : this.mix
    // Distant reports spread across the valley. Keep the full
    // stereo separation for nearby sounds and the live battlefield.
    const width = slow ? .52 + .26 * gain : .78
    const out = this.pan(bus, pan * width)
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
      case 'hoof-wood':
        strike('bandpass', 1780, 610, .33, .075)
        strike('triangle', 197, 91, .104, .141, .004)
        strike('lowpass', 520, 135, .34, .206, .007)
        strike('bandpass', 739, 317, .15, .076, .031)
        break
      case 'hoof-stone':
        strike('bandpass', 3690, 907, .34, .057)
        strike('lowpass', 1580, 326, .42, .108, .002)
        strike('bandpass', 2710, 430, .19, .053, .023)
        break
      case 'hoof-earth':
        strike('lowpass', 548, 136, .33, .149)
        strike('bandpass', 955, 418, .138, .128, .008)
        break
      case 'rifle':
      case 'pistol': {
        const short = name === 'pistol'
        strike('bandpass', short ? 3420 : 2730, 980, .68, .15, 0, .001)
        strike('lowpass', short ? 1920 : 1430, 280, 1.2, short ? .32 : .57, .002)
        strike('sine', short ? 234 : 162, 85, short ? .15 : .24, .26, .004)
        strike('bandpass', 970, 230, short ? .29 : .56, short ? .44 : .89, random(.023,.043), .012)
        break
      }
      case 'cannon':
        strike('bandpass', 2110, 530, .82, .23, 0, .002)
        strike('lowpass', 1350, 130, 1.56, .87, .004, .011)
        strike('sine', 112, 37, .54, .83, .006, .008)
        strike('bandpass', 375, 104, 1.14, 1.62, .027, .023)
        strike('lowpass', 317, 82, 1.25, 2.01, random(.076,.124), .042)
        break
      case 'blast':
        // A more distant burst of earth, then scattered small impacts.
        strike('lowpass', 1060, 125, 1.27, 1.15, 0, .014)
        strike('bandpass', 317, 92, 1.08, 1.84, .021, .034)
        strike('sine', 81, 42, .26, .73, .018, .017)
        strike('lowpass', 231, 66, .87, 2.32, random(.09,.17), .081)
        if (surface) {
          if (surface === 'wood') {
            strike('bandpass', 4190, 715, .82, .33, .054)
            strike('lowpass', 2640, 650, .65, .16, .089)
            strike('triangle', 531, 127, .104, .168, .202)
          }
          if (surface === 'earth') strike('bandpass', 1840, 360, .26, .71, .124, .143)
          const stone = surface === 'stone'
          const hz = stone ? 3870 : surface === 'wood' ? 1690 : 755
          // Unequal intervals and progressively lighter fragments.
          for (const dt of (stone ? [.194, .285, .372, .44, .6] : [.143, .224, .269, .437, .538])) {
            strike('bandpass', hz*random(.72, 1.46), 370, .38 - dt*.4, .154, dt + random(0, .028))
          }
        } else {
          for (let i = 0; i < 3; i++) {
            strike('bandpass', random(720, 1870), 360, random(.09, .21), random(.12,.32), random(.048,.29))
          }
        }
        break
      case 'archer': {
        // The string stays at the bow. The hiss follows the arrow to its target.
        const flight = (shot?.flight ?? .23) / speed
        strike('bandpass', 2760, 860, .28, .09, 0, .001)
        strike('triangle', 305, 146, .19, .31)
        strike('lowpass', 1090, 430, .42, .17, .003)
        if (shot?.target) {
          out.pan.setValueAtTime(pan * .78, now + .028)
          out.pan.linearRampToValueAtTime(slow ? 0 : shot.target.x / 21 * .78, now + flight)
        }
        strike('bandpass', 2940, 810, random(.13,.21), flight/stretch - .025, .025, flight * .43)
        break
      }
      case 'impact':
        if (shot?.tower?.kind === 'archer') {
          strike('bandpass', 1480, 530, .22, .095)
          strike('triangle', 218, 112, .09, .142, .002)
          strike('lowpass', 690, 250, .45, .24, .006)
        } else {
          strike('bandpass', 1870, 470, .24, .128)
          strike('lowpass', 870, 214, .54, .28, .005)
        }
        break
      case 'dash':
      case 'trail':
        for (const dt of [0,.08,.15,.21]) strike('lowpass', 530, 115, .31, .17, dt)
        break
      case 'flag':
        strike('bandpass', 880, 2300, .34, .27, 0, .065)
        strike('triangle', 300, 127, .19, .16, .15)
        break
      case 'build':
      case 'upgrade':
        for (const dt of [0, .13, .29]) {
          strike('lowpass', 1740, 280, .42, .24, dt)
          strike('triangle', 255, 171, .18, .16, dt)
        }
        if (name === 'upgrade') strike('sine', 1350, 1345, .12, .74, .3)
        break
      case 'sell':
        strike('bandpass', 1370, 290, .22, .39)
        strike('sine', 2410, 2390, .09, .3, .11)
        strike('sine', 2100, 2095, .07, .27, .16)
        break
      case 'click':
        strike('triangle', 890, 440, .13, .079)
        strike('bandpass', 2280, 1620, .12, .06)
        break
      case 'deny':
        strike('triangle', 176, 88, .18, .27)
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
