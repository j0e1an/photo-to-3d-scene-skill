// Fully synthesised sound: no samples. The echo follows the place, see ECHO in config.ts.
import { ECHO } from '../config'

export class Audio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private wet!: GainNode
  private noise!: AudioBuffer
  private hum!: GainNode
  private vent!: GainNode
  private echoes: GainNode[] = []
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
    // one echo for each place
    this.wet = c.createGain()
    this.wet.gain.value = 0.3
    this.echoes = ECHO.map((e) => {
      const len = Math.max(1, Math.round(c.sampleRate * e.seconds)),
        ir = c.createBuffer(2, len, c.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch)
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
      }
      const rev = c.createConvolver(),
        g = c.createGain()
      rev.buffer = ir
      g.gain.value = 0
      this.wet.connect(rev).connect(g).connect(M)
      return g
    })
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
  /** Two-note chime; call it when something opens. pan: -1 left, 1 right. */
  chime(pan = 0) {
    if (this.ctx)
      for (const [i, f] of [987.8, 784].entries()) {
        this.tone(f, i * 0.42, 0.7, 0.05, pan)
        this.tone(f * 2, i * 0.42, 0.35, 0.012, pan)
      }
  }
  step() {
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
    g.gain.linearRampToValueAtTime(0.36, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.11)
    s.connect(f).connect(g)
    g.connect(this.master)
    g.connect(this.wet)
    s.start(t, Math.random() * 3, 0.2)
    this.tone(85, 0, 0.07, 0.07)
  }
  update(night: number, at: { x: number; y: number; z: number }) {
    if (!this.ctx) return
    const now = this.ctx.currentTime,
      p = [at.x, at.y, at.z]
    let here = 0
    ECHO.forEach((e, i) => {
      if (p.every((v, k) => v >= (e.lo?.[k] ?? -1e9) && v <= (e.hi?.[k] ?? 1e9))) here = i
    })
    this.echoes.forEach((g, i) => g.gain.setTargetAtTime(i === here ? 1 : 0, now, 0.25))
    this.hum.gain.setTargetAtTime(0.012 * (1 - night * 0.55), now, 0.3)
    this.vent.gain.setTargetAtTime(0.32 * (1 - night * 0.35), now, 0.3)
  }
}
