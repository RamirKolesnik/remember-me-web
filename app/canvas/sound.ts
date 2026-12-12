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

/** A drop of blood landing on the heart: a small wet "plip", then the heart answers (lub-dub). */
export function plip(ac: AudioContext) {
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 0.9, 0.18)
  tone(ac, r, t, { f0: 1100, f1: 320, g: 0.16, att: 0.004, dec: 0.12, glide: 0.08 })
  tone(ac, lowpass(ac, r, 260), t, { f0: 90, f1: 50, g: 0.3, att: 0.006, dec: 0.15, glide: 0.1 })
  // The heart's beat right after, in the chosen stethoscope voice.
  const f = lowpass(ac, ac.destination, 260)
  const b = t + 0.18
  tone(ac, f, b, { f0: 62, f1: 40, g: 0.55, att: 0.012, dec: 0.16, glide: 0.12 })
  noise(ac, f, b, { g: 0.2, dec: 0.09, f0: 180, f1: 60 })
  tone(ac, f, b + 0.24, { f0: 70, f1: 48, g: 0.33, att: 0.01, dec: 0.12, glide: 0.1 })
  noise(ac, f, b + 0.24, { g: 0.11, dec: 0.07, f0: 220, f1: 80 })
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

/** The big heart's beat during the finale game, `k` its loudness. */
export function ceremonyBeat(ac: AudioContext, k = 1) {
  const t = ac.currentTime + 0.01
  const f = lowpass(ac, ac.destination, 260)
  tone(ac, f, t, { f0: 62, f1: 40, g: 0.5 * k, att: 0.012, dec: 0.16, glide: 0.12 })
  noise(ac, f, t, { g: 0.18 * k, dec: 0.09, f0: 180, f1: 60 })
  tone(ac, f, t + 0.24, { f0: 70, f1: 48, g: 0.3 * k, att: 0.01, dec: 0.12, glide: 0.1 })
}

/** One tap on the little heart: a rising 8-bit note (C, E, G for the three taps). */
export function chime(ac: AudioContext, i: number) {
  const fr = [523.25, 659.25, 783.99][i] ?? 1046.5
  tone(ac, ac.destination, ac.currentTime + 0.01, { f0: fr, f1: fr, type: 'square', g: 0.05, att: 0.004, dec: 0.22, glide: 0.05 })
}
