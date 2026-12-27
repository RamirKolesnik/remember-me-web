/**
 * The wall's sounds, made on the spot with Web Audio (no audio files).
 * Each recipe takes an AudioContext and plays at once; whether a sound may play
 * (the visitor's sound switch, a hidden tab, the heart's one voice) is decided
 * by the caller in WallCanvas.vue.
 */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// Building blocks: a gliding tone, a filtered noise burst, a lowpass, a small reverb.
export interface Tone { f0: number; f1: number; g: number; att: number; dec: number; glide: number; type?: OscillatorType }

export function tone(ac: AudioContext, out: AudioNode, t: number, o: Tone) {
  const osc = ac.createOscillator()
  const v = ac.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.f0, t)
  osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.glide)
  v.gain.setValueAtTime(0.0001, t)
  v.gain.exponentialRampToValueAtTime(o.g, t + o.att)
  v.gain.exponentialRampToValueAtTime(0.0001, t + o.att + o.dec)
  osc.connect(v).connect(out)
  osc.start(t)
  osc.stop(t + o.att + o.dec + 0.05)
}

export function noise(ac: AudioContext, out: AudioNode, t: number, o: { g: number; dec: number; f0: number; f1: number }) {
  const len = Math.floor(ac.sampleRate * (o.dec + 0.05))
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource()
  src.buffer = buf
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = 0.7
  f.frequency.setValueAtTime(o.f0, t)
  f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dec)
  const v = ac.createGain()
  v.gain.setValueAtTime(0.0001, t)
  v.gain.exponentialRampToValueAtTime(o.g, t + 0.008)
  v.gain.exponentialRampToValueAtTime(0.0001, t + o.dec)
  src.connect(f).connect(v).connect(out)
  src.start(t)
  src.stop(t + o.dec + 0.05)
}

export function lowpass(ac: AudioContext, out: AudioNode, hz: number) {
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = hz
  f.connect(out)
  return f
}

export function reverb(ac: AudioContext, out: AudioNode, secs: number, wet: number) {
  const len = Math.floor(ac.sampleRate * secs)
  const buf = ac.createBuffer(2, len, ac.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  }
  const conv = ac.createConvolver()
  conv.buffer = buf
  const w = ac.createGain()
  w.gain.value = wet
  const input = ac.createGain()
  input.connect(out)
  input.connect(conv).connect(w).connect(out)
  return input
}

/** A heartbeat as through a stethoscope: a muffled lub-dub (owner's pick, 09.12.2026), `strength` 0.2..1.5. */
export function stethoscope(ac: AudioContext, strength = 1, pace = 1) {
  const t = ac.currentTime + 0.01
  const k = clamp(strength, 0.2, 1.5)
  // A racing heart beats tighter: lub and dub come closer and ring shorter.
  const q = clamp(pace / 0.85, 0.35, 1)
  const dub = 0.24 * q
  const f = lowpass(ac, ac.destination, 260)
  tone(ac, f, t, { f0: 62, f1: 40, g: 0.5 * k, att: 0.012, dec: 0.16 * q, glide: 0.12 * q })
  noise(ac, f, t, { g: 0.18 * k, dec: 0.09 * q, f0: 180, f1: 60 })
  tone(ac, f, t + dub, { f0: 70, f1: 48, g: 0.3 * k, att: 0.01, dec: 0.12 * q, glide: 0.1 * q })
  noise(ac, f, t + dub, { g: 0.1 * k, dec: 0.07 * q, f0: 220, f1: 80 })
}

/** The explosion: an 8-bit blast (owner's pick, 09.12.2026), crunchy noise and a falling square tone over a low thud. */
export function blast(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 1.2, 0.2)
  tone(ac, r, t, { f0: 440, f1: 40, type: 'square', g: 0.12, att: 0.003, dec: 0.7, glide: 0.6 })
  noise(ac, lowpass(ac, r, 1800), t, { g: 0.3, dec: 0.9, f0: 4000, f1: 200 })
  tone(ac, lowpass(ac, r, 200), t, { f0: 60, f1: 35, g: 0.5, att: 0.01, dec: 0.4, glide: 0.3 })
}

/** The celebration's fanfare: a bright 8-bit arpeggio up to a held chord, with a sparkle. */
export function fanfareNotes(ac: AudioContext) {
  const t = ac.currentTime + 0.02
  const r = reverb(ac, ac.destination, 1.6, 0.25)
  const notes = [523.25, 659.25, 783.99, 1046.5] // C E G C
  notes.forEach((f, i) => tone(ac, r, t + i * 0.09, { f0: f, f1: f, type: 'square', g: 0.07, att: 0.005, dec: 0.16, glide: 0.05 }))
  for (const f of notes) tone(ac, lowpass(ac, r, 2600), t + 0.38, { f0: f, f1: f, type: 'triangle', g: 0.06, att: 0.02, dec: 1.3, glide: 0.1 })
  for (let i = 0; i < 6; i++) tone(ac, r, t + 0.42 + i * 0.07, { f0: 1568 + i * 220, f1: 1568 + i * 220, g: 0.025, att: 0.003, dec: 0.12, glide: 0.05 })
  tone(ac, lowpass(ac, r, 200), t + 0.38, { f0: 65, f1: 40, g: 0.35, att: 0.01, dec: 0.4, glide: 0.3 })
}

// The purchase finale (canvas/monument.ts, 22.12.2026): the wall tilting back
// and rising, the frame showing in the air, hanging, falling and landing.

/** White noise, `secs` long, ready to start. */
function noiseSource(ac: AudioContext, secs: number) {
  const len = Math.floor(ac.sampleRate * secs)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource()
  src.buffer = buf
  return src
}

/** Air: a band of noise sweeping from one pitch to another (the wall tilting back, rising again; the flight's view going up and coming down). */
export function whoosh(ac: AudioContext, secs: number, from: number, to: number, g: number) {
  const t = ac.currentTime + 0.01
  const src = noiseSource(ac, secs + 0.1)
  const f = ac.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 1.4
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + secs)
  const v = ac.createGain()
  v.gain.setValueAtTime(0.0001, t)
  v.gain.exponentialRampToValueAtTime(g, t + secs * 0.45)
  v.gain.exponentialRampToValueAtTime(0.0001, t + secs)
  src.connect(f).connect(v).connect(ac.destination)
  src.start(t)
  src.stop(t + secs + 0.1)
}

/** A few high bell notes: the frame shows in the air. */
export function sparkle(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 1.5, 0.3)
  ;[1568, 2093, 2637, 3136].forEach((f, i) => tone(ac, r, t + i * 0.06, { f0: f, f1: f, g: 0.035, att: 0.003, dec: 0.35, glide: 0.05 }))
}

/** A low hum while the frame hangs in the air. */
export function hum(ac: AudioContext, secs: number) {
  const t = ac.currentTime + 0.01
  for (const [f, g] of [[110, 0.06], [165.5, 0.03], [220.8, 0.02]] as const) {
    const o = ac.createOscillator()
    const v = ac.createGain()
    o.type = 'triangle'
    o.frequency.setValueAtTime(f, t)
    v.gain.setValueAtTime(0.0001, t)
    v.gain.exponentialRampToValueAtTime(g, t + secs * 0.4)
    v.gain.exponentialRampToValueAtTime(0.0001, t + secs)
    o.connect(v).connect(ac.destination)
    o.start(t)
    o.stop(t + secs + 0.05)
  }
}

/** A falling whistle: the frame dropping towards its cell. */
export function whistle(ac: AudioContext, secs: number) {
  tone(ac, ac.destination, ac.currentTime + 0.01, { f0: 1500, f1: 260, g: 0.05, att: 0.03, dec: secs, glide: secs })
}

// The deed (components/PurchaseScroll.vue, 27.12.2026): the parchment, the pen, the wax and the stamp.

/** Parchment unrolling or rolling up: a dry rustle that crackles as it goes. */
export function rustle(ac: AudioContext, secs: number) {
  const t = ac.currentTime + 0.01
  const src = noiseSource(ac, secs + 0.1)
  const f = ac.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 0.8
  f.frequency.setValueAtTime(1500, t)
  f.frequency.linearRampToValueAtTime(3400, t + secs * 0.6)
  f.frequency.linearRampToValueAtTime(1900, t + secs)
  const v = ac.createGain()
  v.gain.setValueAtTime(0.0001, t)
  const steps = Math.round(secs * 46)
  for (let i = 1; i <= steps; i++) {
    const k = i / steps
    v.gain.linearRampToValueAtTime(0.0001 + 0.1 * Math.sin(Math.PI * k) ** 0.7 * (0.25 + 0.75 * Math.random() ** 2), t + secs * k)
  }
  src.connect(f).connect(v).connect(ac.destination)
  src.start(t)
  src.stop(t + secs + 0.1)
}

/** The nib on parchment: one short scratch. */
export function scratch(ac: AudioContext) {
  const t = ac.currentTime + 0.005, secs = 0.07 + Math.random() * 0.07
  const src = noiseSource(ac, secs + 0.05)
  const f = ac.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 2.2
  f.frequency.setValueAtTime(2600 + Math.random() * 1800, t)
  f.frequency.linearRampToValueAtTime(2200 + Math.random() * 1800, t + secs)
  const v = ac.createGain()
  v.gain.setValueAtTime(0.0001, t)
  v.gain.exponentialRampToValueAtTime(0.05, t + 0.012)
  v.gain.exponentialRampToValueAtTime(0.0001, t + secs)
  src.connect(f).connect(v).connect(ac.destination)
  src.start(t)
  src.stop(t + secs + 0.05)
}

/** A drop of hot wax landing: a soft, thick tap. */
export function drip(ac: AudioContext) {
  const t = ac.currentTime + 0.005
  tone(ac, lowpass(ac, ac.destination, 700), t, { f0: 300 + Math.random() * 60, f1: 110, g: 0.16, att: 0.004, dec: 0.1, glide: 0.07 })
  noise(ac, ac.destination, t, { g: 0.03, dec: 0.05, f0: 1800, f1: 300 })
}

/** The stamp coming down on the wax: a heavy thud, the knock of its grip, the wax squeezed out. */
export function stampDown(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 0.9, 0.2)
  tone(ac, lowpass(ac, r, 260), t, { f0: 92, f1: 36, g: 0.85, att: 0.004, dec: 0.38, glide: 0.26 })
  tone(ac, r, t, { f0: 420, f1: 170, type: 'triangle', g: 0.14, att: 0.002, dec: 0.09, glide: 0.06 })
  noise(ac, lowpass(ac, r, 900), t + 0.02, { g: 0.24, dec: 0.26, f0: 1300, f1: 160 })
}

/** A light frame settling in its cell (the flight's hop, canvas/flight.ts): a click and a short low knock. */
export function knock(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 0.8, 0.18)
  tone(ac, r, t, { f0: 900, f1: 260, g: 0.1, att: 0.003, dec: 0.08, glide: 0.06 })
  tone(ac, lowpass(ac, r, 260), t, { f0: 110, f1: 55, g: 0.4, att: 0.004, dec: 0.2, glide: 0.15 })
}

/** A heavy landing: a deep thud, a crack of grit, a short room. */
export function slam(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 1.3, 0.25)
  tone(ac, lowpass(ac, r, 240), t, { f0: 78, f1: 30, g: 0.95, att: 0.004, dec: 0.55, glide: 0.4 })
  noise(ac, lowpass(ac, r, 1100), t, { g: 0.55, dec: 0.32, f0: 2400, f1: 140 })
  noise(ac, r, t + 0.005, { g: 0.1, dec: 0.08, f0: 7000, f1: 3000 })
}
