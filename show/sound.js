// Plays the songs and the VJs, and turns what's playing into numbers the pictures can follow.

export const N = 64                              // how many frequency bands the pictures see

export class Sound {
  constructor() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)()
    this.an = ctx.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = 0.6
    this.out = ctx.createDynamicsCompressor(); this.out.threshold.value = -8; this.out.ratio.value = 4
    this.out.connect(ctx.destination)
    this.music = ctx.createGain(); this.music.gain.value = 0.82; this.music.connect(this.out); this.music.connect(this.an)
    this.voice = ctx.createGain(); this.voice.gain.value = 1.2; this.voice.connect(this.out)
    const tap = ctx.createGain(); tap.gain.value = 0.5; this.voice.connect(tap); tap.connect(this.an)         // the pictures hear the VJ a little too
    const mute = ctx.createGain(); mute.gain.value = 0; this.an.connect(mute); mute.connect(ctx.destination)
    this.raw = new Float32Array(this.an.frequencyBinCount); this.wave = new Float32Array(1024)
    this.spec = new Float32Array(N); this.peak = new Float32Array(N).fill(0.25)
    this.bass = this.mid = this.high = this.level = 0; this.beat = 0; this.beats = 0
    this.hist = []; this.last = 0; this.energy = 0
    // log-spaced bands from 35 Hz to 14 kHz
    const hz = ctx.sampleRate / this.an.fftSize
    this.edges = Array.from({ length: N + 1 }, (_, i) => 35 * Math.pow(400, i / N) / hz)
  }
  get asleep() { return this.ctx.state !== 'running' }
  wake() { return this.ctx.resume() }

  // One song. Returns handles to fade it, and promises for its ending.
  song(url, volume = 1) {
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto'; el.src = url
    const src = this.ctx.createMediaElementSource(el), g = this.ctx.createGain(); g.gain.value = volume
    src.connect(g); g.connect(this.music)
    const s = { el, level: volume }
    s.ended = new Promise(r => { el.onended = () => r('end'); el.onerror = () => r('error') })
    s.ready = new Promise(r => { el.oncanplay = () => r(true); s.ended.then(() => r(false)); setTimeout(() => r(el.readyState > 1), 15000) })
    s.fade = (to, secs) => { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + secs) }
    s.play = () => el.play().catch(() => {})
    s.close = () => { el.onended = el.onerror = el.oncanplay = null; el.pause(); el.removeAttribute('src'); el.load(); src.disconnect(); g.disconnect() }
    return s
  }
  async speech(url) {
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('no voice ' + r.status)
    const buf = await this.ctx.decodeAudioData(await r.arrayBuffer())
    return { buf, secs: buf.duration, jaw: jawTrack(buf), say: () => {
      const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.voice); s.start(); const t0 = this.ctx.currentTime
      return { now: () => this.ctx.currentTime - t0, stop: () => { try { s.stop() } catch (e) {} } }
    } }
  }

  // Called once per frame. Everything comes out between 0 and about 1, whatever the song's loudness.
  listen(dt) {
    this.an.getFloatFrequencyData(this.raw); this.an.getFloatTimeDomainData(this.wave)
    const hold = Math.pow(0.5, dt / 6), fall = Math.pow(0.5, dt / 0.09)
    for (let i = 0; i < N; i++) {
      let a = this.edges[i], b = Math.max(a + 1, this.edges[i + 1]), m = -200
      for (let k = Math.floor(a); k < b; k++) m = Math.max(m, this.raw[k])
      const v = Math.max(0, (m + 92 + i * 0.28) / 70)          // quieter highs count for more
      this.peak[i] = Math.max(0.22, v, this.peak[i] * hold)
      const n = Math.pow(v / this.peak[i], 2.2)
      this.spec[i] = Math.max(n, this.spec[i] * fall)
    }
    const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += this.spec[i]; return s / (b - a) }
    const bass = avg(0, 13); this.mid = avg(13, 40); this.high = avg(40, 62)
    this.level += ((bass + this.mid + this.high) / 3 - this.level) * Math.min(1, dt * 6)
    // a beat is a jump in the bass over its own last half second
    this.hist.push(bass); if (this.hist.length > 24) this.hist.shift()
    const mean = this.hist.reduce((a, b) => a + b, 0) / this.hist.length; this.last += dt
    this.beat *= Math.pow(0.5, dt / 0.12)
    if (bass > mean * 1.18 + 0.05 && bass > this.bass && this.last > 0.26) { this.beat = 1; this.beats++; this.last = 0 }
    this.bass += (bass - this.bass) * Math.min(1, dt * 22)
    this.energy += (this.level - this.energy) * Math.min(1, dt * 0.5)
  }
}

// Pretend music, for looking at the show without any songs.
export class Pretend {
  constructor() { this.t = 0; this.spec = new Float32Array(N); this.wave = new Float32Array(1024); this.beats = 0; this.beat = 0; this.asleep = false; this.bass = this.mid = this.high = this.level = this.energy = 0.4 }
  wake() {}
  listen(dt) {
    this.t += dt; const b = this.t * 2, f = b % 1, k = Math.exp(-f * 5)
    if (Math.floor(b) > this.beats) { this.beats = Math.floor(b); this.beat = 1 } else this.beat *= Math.pow(0.5, dt / 0.12)
    for (let i = 0; i < N; i++) this.spec[i] = Math.min(1, Math.max(0, (i < 12 ? k : 0.25) * (1 - i / 90) + 0.35 * Math.abs(Math.sin(i * 0.41 + this.t * 1.7) * Math.sin(i * 0.13 - this.t * 2.3)) + (i > 40 && (b * 2) % 1 < 0.2 ? 0.3 : 0)))
    for (let i = 0; i < 1024; i++) this.wave[i] = 0.4 * Math.sin(i * 0.03 + this.t * 9) * Math.sin(i * 0.0031 + this.t) + 0.14 * Math.sin(i * 0.17 + this.t * 20)
    this.bass = 0.3 + k * 0.65; this.mid = 0.45 + 0.2 * Math.sin(this.t); this.high = 0.4; this.level = this.energy = 0.5
  }
}

// How far open the puppet's mouth is, 100 times a second: one smooth open-and-close per syllable,
// the way a puppeteer's hand does it. (Same rules as tools/render_segment.py.)
export function jawTrack(buf) {
  const x = buf.getChannelData(0), hop = Math.round(buf.sampleRate / 100), m = Math.floor(x.length / hop), db = new Float32Array(m)
  for (let i = 0; i < m; i++) { let s = 1e-12; for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k] * x[k]; db[i] = 10 * Math.log10(s / hop) }
  const sorted = Float32Array.from(db).sort(), lo = sorted[Math.floor(m * 0.25)], hi = sorted[Math.floor(m * 0.99)]
  const smooth = (a, w) => a.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - (w >> 1)); k <= Math.min(a.length - 1, i + (w >> 1)); k++) { s += a[k]; n++ } return s / n })
  const loud = smooth(db.map(v => Math.min(1, Math.max(0, (v - lo) / Math.max(1e-3, hi - lo)))), 4)
  const peaks = []
  for (let i = 1; i < m - 1; i++) if (loud[i] >= loud[i - 1] && loud[i] > loud[i + 1] && loud[i] > 0.25) {
    let l = loud[i], r = loud[i]
    for (let k = i; k >= 0 && loud[k] <= loud[i]; k--) l = Math.min(l, loud[k])
    for (let k = i; k < m && loud[k] <= loud[i]; k++) r = Math.min(r, loud[k])
    if (loud[i] - Math.max(l, r) > 0.1) { if (peaks.length && i - peaks.at(-1) < 12) { if (loud[i] > loud[peaks.at(-1)]) peaks[peaks.length - 1] = i } else peaks.push(i) }
  }
  const jaw = new Float32Array(m)
  for (const p of peaks) {
    const amp = 0.38 + 0.62 * loud[p]
    for (let k = Math.max(0, p - 14); k < Math.min(m, p + 12); k++) {
      const d = k - (p - 4), s = d < 0 ? 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, d + 10) / 10) : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, d / 15))
      jaw[k] = Math.max(jaw[k], amp * s)
    }
  }
  const held = smooth(loud.map(v => v > 0.45 ? 1 : 0), 15)
  for (let i = 0; i < m; i++) jaw[i] = Math.max(jaw[i], 0.3 * held[i])
  for (let i = 1; i < m; i++) jaw[i] = jaw[i - 1] + Math.min(0.09, Math.max(-0.07, jaw[i] - jaw[i - 1]))
  return { jaw, energy: smooth(loud, 50) }
}
