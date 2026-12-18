const random = (lo, hi) => lo + Math.random() * (hi - lo)
const combat = { rifle: .055, cannon: .09, archer: .05, impact: .065, blast: .09, leak: .24 }

export class GameAudio {
  constructor() {
    this.muted = this.paused = false
    this.last = {}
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
    this.field = this.gain(this.battle, 1)

    // Two distant slopes reflect the sounds of the fight.
    for (const [seconds, side, level] of [[.16, -.72, .21], [.32, .68, .11]]) {
      const echo = c.createDelay()
      echo.delayTime.value = seconds
      echo.connect(this.filter(this.pan(this.gain(this.battle, level), side), 'lowpass', 1450, .45))
      this.field.connect(echo)
    }

    this.buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
    const samples = this.buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1)

    this.wind = this.gain(this.nature, .07)
    for (const side of [-.65, .65]) {
      const air = this.filter(this.pan(this.wind, side), 'bandpass', random(230, 380), .68)
      const water = this.filter(this.pan(this.nature, side), 'bandpass', random(1200, 2200), .45)
      this.noise(air).start(0, random(0, 4))
      this.noise(this.gain(water, side < 0 ? .032 : .018)).start(0, random(0, 4))
    }
    this.nextBird = c.currentTime + 1.5
    this.nextGust = this.nextBoot = this.nextHoof = 0
    this.update()
  }

  setMuted(value) {
    if (this.muted === value) return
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

  ambient() {
    if (this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (now >= this.nextGust) {
      this.wind.gain.setTargetAtTime(random(.04, .16), now, 1.1)
      this.nextGust = now + random(2, 6)
    }
    if (now >= this.nextBird) {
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

  play(name, pan = 0, shot) {
    if (!this.ctx || this.muted || (this.paused && combat[name])) return
    const now = this.ctx.currentTime, last = this.last[name]
    // Merge simultaneous volleys, but keep a new shot from a just-upgraded tower.
    const followUp = last && shot && shot.tower === last.tower && shot.time !== last.time
    if (last && !followUp && now - last.at < (combat[name] || .04)) return
    this.last[name] = {at:now, tower:shot?.tower, time:shot?.time}
    const out = this.pan(combat[name] ? this.field : this.mix, pan * .78)
    const pitch = random(.91, 1.09)
    const strike = (type, hz, end, volume, duration, delay = 0, attack) =>
      this.layer(out, now + delay, type, hz * pitch, end * pitch, volume, duration, attack)

    switch (name) {
      case 'rifle':
        strike('bandpass', 4100, 750, .54, .17)
        strike('lowpass', 1650, 170, .85, .45, .005)
        strike('triangle', 210, 65, .26, .21)
        break
      case 'cannon':
      case 'blast': {
        const distant = name === 'blast'
        strike('bandpass', distant ? 920 : 3100, 250, .62, .32)
        strike('lowpass', 1240, 95, 1.22, 1.25, .01, .023)
        strike('sine', distant ? 98 : 145, 39, distant ? .48 : .76, .88)
        break
      }
      case 'archer':
        strike('triangle', 540, 142, .14, .14)
        strike('bandpass', 3400, 540, .19, .32, .005, .045)
        break
      case 'impact':
        strike('lowpass', 970, 230, .45, .16)
        strike('triangle', 220, 84, .13, .13)
        break
      case 'dash':
      case 'trail':
        for (const dt of [0,.08,.15,.21]) strike('lowpass', 530, 115, .31, .17, dt)
        break
      case 'flag':
        strike('bandpass', 880, 2300, .34, .27, 0, .065)
        strike('triangle', 300, 127, .19, .16, .15)
        break
      case 'watch':
      case 'block':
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
