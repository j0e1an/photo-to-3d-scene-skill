// Fully synthesised sound: no samples.
import type { TrainState } from './trains'

export class Audio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private wet!: GainNode
  private noise!: AudioBuffer
  private hum!: GainNode
  private vent!: GainNode
  private roll: {
    g: GainNode
    f: BiquadFilterNode
    pan: StereoPannerNode
    inv: OscillatorNode
    inv2: OscillatorNode
    ig: GainNode
  }[] = []
  private last = ['', '']
  private chimed = [false, false]
  muted = false
  start() {
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext()),
      M = (this.master = c.createGain())
    M.gain.value = 0.5
    const comp = c.createDynamicsCompressor()
    M.connect(comp).connect(c.destination)
    // tiled-hall reverberation
    const len = c.sampleRate * 2.3,
      ir = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    const rev = c.createConvolver()
    rev.buffer = ir
    this.wet = c.createGain()
    this.wet.gain.value = 0.3
    this.wet.connect(rev).connect(M)
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)),
      d = n.getChannelData(0)
    let b = 0
    for (let i = 0; i < d.length; i++) {
      b = b * 0.985 + (Math.random() * 2 - 1) * 0.15
      d[i] = b
    }
    const loop = (f: BiquadFilterNode, g: AudioNode) => {
      const s = c.createBufferSource()
      s.buffer = n
      s.loop = true
      s.connect(f).connect(g)
      s.start(0, Math.random() * 3)
    }
    const filt = (t: BiquadFilterType, f: number, q = 0.7) => {
      const x = c.createBiquadFilter()
      x.type = t
      x.frequency.value = f
      x.Q.value = q
      return x
    }
    this.vent = c.createGain()
    this.vent.gain.value = 0.32
    this.vent.connect(M)
    loop(filt('lowpass', 210), this.vent)
    const hiss = c.createGain()
    hiss.gain.value = 0.05
    hiss.connect(M)
    loop(filt('bandpass', 1400, 0.5), hiss)
    this.hum = c.createGain()
    this.hum.gain.value = 0.012
    this.hum.connect(M)
    for (const [f, a] of [
      [100, 1],
      [200, 0.55],
      [300, 0.34],
    ]) {
      const o = c.createOscillator(),
        g = c.createGain()
      o.frequency.value = f
      g.gain.value = a
      o.connect(g).connect(this.hum)
      o.start()
    }
    for (let i = 0; i < 2; i++) {
      const g = c.createGain(),
        pan = c.createStereoPanner(),
        f = filt('lowpass', 300),
        ig = c.createGain(),
        inv = c.createOscillator(),
        inv2 = c.createOscillator()
      g.gain.value = 0
      ig.gain.value = 0
      pan.connect(M)
      pan.connect(this.wet)
      g.connect(pan)
      loop(f, g)
      inv.type = 'triangle'
      inv2.type = 'sine'
      inv.connect(ig)
      inv2.connect(ig)
      ig.connect(pan)
      inv.start()
      inv2.start()
      this.roll.push({ g, f, pan, inv, inv2, ig })
    }
  }
  toggle() {
    this.muted = !this.muted
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05)
    return this.muted
  }
  private tone(f: number, at: number, dur: number, vol: number, pan = 0, type: OscillatorType = 'sine') {
    const c = this.ctx!,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner()
    o.type = type
    o.frequency.value = f
    p.pan.value = pan
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur)
    o.connect(g).connect(p)
    p.connect(this.master)
    p.connect(this.wet)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  private doorChime(pan: number) {
    for (const [i, f] of [987.8, 784, 987.8, 784].entries()) {
      this.tone(f, i * 0.42, 0.7, 0.05, pan)
      this.tone(f * 2, i * 0.42, 0.35, 0.012, pan)
    }
  }
  /** An original departure phrase in the bell-like register of Tokyo station melodies. */
  private melody(pan: number) {
    const n = [
      [0, 659.3],
      [0.22, 784],
      [0.44, 987.8],
      [0.66, 1174.7],
      [1.1, 987.8],
      [1.32, 1046.5],
      [1.76, 880],
      [2.2, 784],
      [2.42, 880],
      [2.64, 987.8],
      [3.08, 1318.5],
    ]
    for (const [t, f] of n) {
      this.tone(f, t, 1.5, 0.05, pan)
      this.tone(f * 2.756, t, 0.4, 0.008, pan)
      this.tone(f / 2, t, 1.1, 0.014, pan)
    }
  }
  step(up: boolean) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    s.buffer = this.noise
    f.type = 'bandpass'
    f.frequency.value = 900 + Math.random() * 500
    f.Q.value = 1.1
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(up ? 0.3 : 0.36, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.11)
    s.connect(f).connect(g)
    g.connect(this.master)
    g.connect(this.wet)
    s.start(t, Math.random() * 3, 0.2)
    this.tone(85, 0, 0.07, 0.07)
  }
  update(st: TrainState[], cam: { x: number; y: number; z: number; yaw: number }, night: number) {
    const c = this.ctx
    if (!c) return
    const now = c.currentTime
    this.hum.gain.setTargetAtTime(0.012 * (1 - night * 0.55), now, 0.3)
    this.vent.gain.setTargetAtTime(0.32 * (1 - night * 0.35), now, 0.3)
    st.forEach((s, i) => {
      const r = this.roll[i],
        d = i ? 1 : -1,
        z = -d * s.offset,
        dz = Math.max(0, Math.abs(z - cam.z) - 54),
        dx = (i ? 5.7 : -5.7) - cam.x,
        near = 1 / (1 + dz * 0.03 + Math.abs(dx) * 0.05),
        far = s.phase === 'away' ? 0 : 1,
        muffle = cam.y > 4 ? 0.3 : 1
      const zz = Math.max(z - 54, Math.min(z + 54, cam.z)) - cam.z,
        side = (dx * Math.cos(cam.yaw) - zz * Math.sin(cam.yaw)) / (Math.hypot(dx, zz) + 0.5)
      r.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, side)), now, 0.08)
      r.g.gain.setTargetAtTime(far * muffle * near * Math.min(1, s.speed / 14) * 1.5, now, 0.12)
      r.f.frequency.setTargetAtTime(180 + s.speed * 60 * near, now, 0.12)
      // variable-frequency inverter: carrier steps up through gears as the train gathers speed
      const v = s.speed,
        gear = v < 2.2 ? 520 : v < 5 ? 300 + v * 105 : 210 + v * 62
      r.inv.frequency.setTargetAtTime(gear, now, 0.05)
      r.inv2.frequency.setTargetAtTime(gear * 1.503, now, 0.05)
      r.ig.gain.setTargetAtTime(far * muffle * near * (v > 0.05 && v < 17 ? 0.045 * Math.min(1, v) : 0), now, 0.08)
      const pan = i ? 0.5 : -0.5
      if (s.phase !== this.last[i]) {
        if (s.phase === 'dwell' && this.last[i]) this.doorChime(pan)
        this.last[i] = s.phase
        this.chimed[i] = false
      }
      if (s.phase === 'dwell' && s.t > 13.5 && s.t < 15 && !this.chimed[i]) {
        this.chimed[i] = true
        this.melody(pan)
      }
    })
  }
}
