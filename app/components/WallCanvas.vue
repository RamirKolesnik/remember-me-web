<script setup lang="ts">
import { CELL_PX, cellsOf, HEART, HEART_ART, HEART_COLORS, isHeart, isHeartArea, isHeartGlow, WALL_SIZE, ZONES, zoneOfCell } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { makeVessels } from '~/shared/vessels'
import { pointAt, routeTo, routeUpTo, smoothZoom, type Route } from '~/shared/flight'
import { beatStep, purchasesLastHour } from '~/shared/heartbeat'
import { readMine } from '~/shared/mine'
import { frameAccent } from '~/shared/tags'
import type { WallFrame } from '~/composables/useWall'
import type { CommunityShape } from '~/composables/useCommunities'

export interface Ghost { x: number; y: number; size: number; valid: boolean }
export interface WallView { cx: number; cy: number; w: number; h: number }
/** A zone that is not on sale yet, with the line that says when it opens. */
export interface ClosedZone { id: number; title: string; detail: string }

const props = withDefaults(defineProps<{
  frames: WallFrame[]
  frameAt: (x: number, y: number) => WallFrame | null
  selectedId?: number | null
  /** Placement mode: taps pick a spot instead of opening frames. */
  placing?: boolean
  ghost?: Ghost | null
  ghostSize?: number
  initialCellPx?: number
  /** Tint the prestige zones and outline their borders. Off: one plain wall. */
  showZones?: boolean
  /** Rings not on sale yet: hatched, fenced off and labelled. */
  closed?: ClosedZone[]
  /** Frames this visitor bought (remembered in the browser): new ones do not pulse for them. */
  mine?: number[]
  /** A frame just bought by this visitor: it gets its own gold heartbeat. */
  celebrate?: number | null
  /** Show the heart's labels (its card is open, or its owner's frame is selected). */
  heartActive?: boolean
  /** A zone to light up on the wall (hovered in the stats panel). */
  highlightZone?: number | null
  /** Free cells to point out ("claim a spot nearby"): dashed green squares. */
  suggest?: { x: number; y: number }[]
  /** The wall's filter: these frames glow in the colour, the rest fade back. */
  spotlight?: { ids: ReadonlySet<number>; color: string } | null
  /**
   * The wall's effects: the heartbeat, the glow around the heart, pulses and
   * lit rims for new frames. Off: a still, plain wall. What the visitor asks
   * for (the selected frame, the filter, zones) still shows.
   */
  effects?: boolean
  /** A soft heartbeat sound when the heart is tapped or held (off by default; the settings menu turns it on). */
  sound?: boolean
  /** The sounds of the visitor's own purchase (the drop, the celebration): on unless they muted the heart. */
  ceremonySound?: boolean
  /** Open on the heart, zoomed so all of it fits on screen (the wall's front page). */
  fitHeart?: boolean
  /**
   * Named communities: their outlines. Far out (no faces to see) each shows
   * faintly and a tap on one picks the whole community.
   */
  communities?: CommunityShape[]
  /** The community lit on the wall (a member's card or its plate is open): its whole edge glows. */
  communityId?: number | null
}>(), { communities: () => [], communityId: null, fitHeart: false, effects: true, sound: false, ceremonySound: true, heartActive: false, highlightZone: null, spotlight: null, suggest: () => [], mine: () => [], celebrate: null, selectedId: null, placing: false, ghost: null, ghostSize: 1, initialCellPx: 32, showZones: false, closed: () => [] })

const emit = defineEmits<{
  select: [frame: WallFrame | null]
  /** A tap on the heart while nobody owns it. */
  heart: []
  pick: [cell: { x: number; y: number }]
  /** A tap on a free cell of the wall (not in placement mode). */
  empty: [cell: { x: number; y: number }]
  hover: [cell: { x: number; y: number } | null]
  nudge: [delta: { dx: number; dy: number }]
  view: [view: WallView]
  /** A tap on a community while zoomed far out. */
  community: [id: number]
}>()

const MIN_CELL_PX = 0.6
// Zoomed all the way in, a cell is three times its 100% size.
const MAX_CELL_PX = CELL_PX * 3

const wrap = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

// View state: the cell at the center of the screen and the size of a cell in CSS px.
let cx = HEART.cx
let cy = HEART.cy
let s = props.initialCellPx
let width = 0
let height = 0
let dpr = 1
let frameRequested = false

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// Photos load lazily, only for frames big enough on screen to show them.
const images = new Map<string, HTMLImageElement | 'error'>()
function photo(url: string): HTMLImageElement | null {
  const got = images.get(url)
  if (got === 'error') return null
  if (got) return got.complete && got.naturalWidth ? got : null
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => requestDraw()
  img.onerror = () => images.set(url, 'error')
  img.src = url
  images.set(url, img)
  return null
}

function toCell(px: number, py: number) {
  return { fx: cx + (px - width / 2) / s, fy: cy + (py - height / 2) / s }
}

function topLeftFor(fx: number, fy: number) {
  const n = props.ghostSize
  return { x: Math.floor(fx - n / 2 + 0.5), y: Math.floor(fy - n / 2 + 0.5) }
}

function requestDraw() {
  if (frameRequested) return
  frameRequested = true
  requestAnimationFrame(() => {
    frameRequested = false
    draw()
  })
}

/** A wrapped gift, seen from above: a red box, a gold ribbon cross and a bow. */
const GIFT_BOX = '#D8283F'
const GIFT_RIBBON = '#FFD27A'
function drawGiftBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, r: number) {
  ctx.save()
  roundRectPath(ctx, x, y, w, w, r)
  ctx.clip()
  // The lid: lighter towards the top left.
  const g = ctx.createLinearGradient(x, y, x + w, y + w)
  g.addColorStop(0, '#F0485C')
  g.addColorStop(1, '#B01E33')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, w)
  const band = Math.max(1, w * 0.16)
  const mid = x + w / 2, midY = y + w / 2
  ctx.fillStyle = GIFT_RIBBON
  ctx.fillRect(mid - band / 2, y, band, w)
  ctx.fillRect(x, midY - band / 2, w, band)
  if (w >= 14) {
    // The bow: two loops and a knot.
    const lw = w * 0.2, lh = w * 0.13
    ctx.fillStyle = '#FFE3A3'
    ctx.strokeStyle = '#C8902E'
    ctx.lineWidth = Math.max(0.8, w / 48)
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(mid + side * lw * 0.75, midY - lh * 0.15, lw * 0.8, lh, side * -0.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(mid, midY, Math.max(1.5, w * 0.08), 0, Math.PI * 2)
    ctx.fillStyle = GIFT_RIBBON
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * A rectangle with pixel corners: a staircase instead of a curve, like the
 * rest of the site (--px-soft in main.css). r is how far the corner reaches;
 * from 4px it steps twice (r, then r/2), below that once.
 */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const a = Math.min(r, w / 2, h / 2)
  if (a <= 0) { ctx.beginPath(); ctx.rect(x, y, w, h); return }
  const b = a >= 4 ? a / 2 : a
  const x1 = x + w, y1 = y + h
  ctx.beginPath()
  ctx.moveTo(x + a, y)
  ctx.lineTo(x1 - a, y); ctx.lineTo(x1 - a, y + a - b); ctx.lineTo(x1 - b, y + a - b); ctx.lineTo(x1 - b, y + a); ctx.lineTo(x1, y + a)
  ctx.lineTo(x1, y1 - a); ctx.lineTo(x1 - b, y1 - a); ctx.lineTo(x1 - b, y1 - a + b); ctx.lineTo(x1 - a, y1 - a + b); ctx.lineTo(x1 - a, y1)
  ctx.lineTo(x + a, y1); ctx.lineTo(x + a, y1 - a + b); ctx.lineTo(x + b, y1 - a + b); ctx.lineTo(x + b, y1 - a); ctx.lineTo(x, y1 - a)
  ctx.lineTo(x, y + a); ctx.lineTo(x + b, y + a); ctx.lineTo(x + b, y + a - b); ctx.lineTo(x + a, y + a - b)
  ctx.closePath()
}

/** Numbers drawn on the wall: the site's dot-matrix face (--font-pixel). */
const PIXEL_FONT = "800 14px Doto, Inter, system-ui, sans-serif"

// Users who ask for less motion get a still heart and no pulses.
const prefersStill = import.meta.client && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Nothing moves: the system asks for less motion, or the effects switch is off. */
const still = () => prefersStill || !props.effects
/** No glow, no pulses, no lit new frames: the effects switch is off. */
const calm = () => !props.effects

// The living wall: a dark body, blood in the seams between the photos, vessels
// running out from the heart and a pulse on every new frame.
const COLORS = {
  outside: '#07050A',
  wall: '#140B0F',
  heart: '#E0344B',
  fresh: '#FFE2DC',
}

/**
 * The heart beats at a pace set by purchases in the last hour (see
 * shared/heartbeat.ts): once every 10 s at rest, faster as frames go live.
 * Every new frame also makes it beat at once.
 */
let beatEvery = 10
let lastBeat = -Infinity
let perHour = 0
/** Strength of the beat (0..~1.1) `dt` seconds after it started: "lub", then a softer "dub". */
function beatShape(dt: number) {
  const g = (c: number, w: number) => Math.exp(-(((dt - c) / w) ** 2))
  return g(0.07, 0.06) + 0.55 * g(0.33, 0.07)
}
/** How long one beat shows (shape and the ring it sends out), in seconds. */
const BEAT_SHOW = 1.4
/**
 * The heart answers the visitor (09.12.2026).
 * Hover: it beats faster, glows (easing in and out) and every beat sends blood
 * down the vessels; after the pointer leaves, the last blood runs on to the
 * end of its path. A tap: one beat and a wave that lights the frames it passes.
 * Held down (the easter egg): the pace climbs for EPIC_MS, then the heart
 * explodes by itself (let go earlier: a wave as strong as the hold was long). All motion rests when the system asks for less
 * motion or the effects are off; the sound (if on) still plays.
 */
let heartHold: { at: number } | null = null
/** Shorter than this a press is a tap (the card opens). */
const HOLD_MS = 600
/** The easter egg: the pace climbs for 12 s, then the heart explodes by itself. */
const EPIC_MS = 12000
const HOLD_FULL_MS = EPIC_MS
let holdTimer: ReturnType<typeof setTimeout> | null = null
/** The heart has already exploded under this press: letting go does nothing more. */
let holdSpent = false
function startHold() {
  heartHold = { at: performance.now() }
  holdSpent = false
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = setTimeout(() => {
    holdTimer = null
    if (!heartHold) return
    heartHold = null
    holdSpent = true
    boomSound()
    quietUntil = performance.now() + 1500
    if (!still()) explode(performance.now())
    requestDraw()
  }, EPIC_MS)
}
function endHold() {
  heartHold = null
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = null
}
/** Waves across the wall: from the heart, or (x, y in cells) from a frame just bought. */
const heartWaves: { at: number; speed: number; max: number; a: number; w: number; rgb: string; x?: number; y?: number }[] = []
/** Blood sent down the vessels: one per beat while the visitor is on the heart. */
const bloods: { at: number; speed: number; power: number }[] = []
/** The explosion: shake, flash, heart pump (ms timestamps). */
let boom: { at: number } | null = null
const BOOM_MS = 1400
/** Pixel drops thrown out by the explosion, in cells from the heart's center. */
/** Pixel drops: the explosion's blood from the heart, or the celebration's confetti from a frame (ox, oy in cells; g: fall, cells/s²). */
const drops: { at: number; vx: number; vy: number; life: number; size: number; color: string; ox?: number; oy?: number; g?: number }[] = []
/** How stirred the heart is (0..1), eased so the glow fades in and out. */
let stirLevel = 0
let lastDrawAt = 0
const holdK = (now: number) => (heartHold ? clamp((now - heartHold.at) / HOLD_FULL_MS, 0, 1) : 0)
/** Seconds between beats right now: the wall's own pace, quicker while the visitor is on the heart. */
function paceNow(now: number) {
  // During the game the heart beats from stepSync, once a second.
  if (syncLive()) return 1e6
  if (heartHold && now - heartHold.at > HOLD_MS) {
    const k = holdK(now)
    return 0.85 - 0.6 * (1 - (1 - k) ** 2)
  }
  if (heartHover || heartHold) return Math.min(beatEvery, 0.9)
  return beatEvery
}
/** 0..1: how much the visitor wants the heart stirred right now. */
function stirTarget(now: number) {
  if (heartHold && now - heartHold.at > HOLD_MS) return 0.55 + 0.45 * holdK(now)
  return heartHover || heartHold ? 0.55 : 0
}
/** A beat starts now; while the visitor is on the heart it sends blood down the vessels. */
function beatNow(now: number) {
  lastBeat = now
  if (!still() && (heartHover || heartHold)) sendBlood(now, heartHold ? 1 + holdK(now) : 1)
}
function sendBlood(now: number, power = 1) {
  // Screen px per second, kept in cells so zooming does not change the path.
  bloods.push({ at: now, speed: (360 + 120 * power) / s, power })
}

// The sound of the heart, made on the spot (no audio file): soft and low.
let audio: AudioContext | null = null
function audioCtx(): AudioContext | null {
  if (!props.sound || !import.meta.client) return null
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    return audio
  } catch {
    return null // no Web Audio here: the heart beats in silence
  }
}
// Building blocks of the sounds: a gliding tone, a filtered noise burst, a small reverb.
interface Tone { f0: number; f1: number; g: number; att: number; dec: number; glide: number; type?: OscillatorType }
function tone(ac: AudioContext, out: AudioNode, t: number, o: Tone) {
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
function noise(ac: AudioContext, out: AudioNode, t: number, o: { g: number; dec: number; f0: number; f1: number }) {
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
function lowpass(ac: AudioContext, out: AudioNode, hz: number) {
  const f = ac.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = hz
  f.connect(out)
  return f
}
function reverb(ac: AudioContext, out: AudioNode, secs: number, wet: number) {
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
function thump(strength = 1, pace = 1) {
  const ac = audioCtx()
  if (!ac) return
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
/**
 * The heart has one voice. Its own beats (quiet, at the wall's bpm), the quicker
 * beats while the pointer is on it, the beats of new purchases (louder), a tap
 * and a hold all ask for a beat here, and the heart never sounds two beats on
 * top of each other: a beat asked for while the last one still sounds (a
 * lub-dub is ~0.36 s) is dropped, the heart has just beaten. A tap may follow
 * sooner. After the explosion the heart is silent for a moment. Nothing plays
 * in a hidden tab.
 */
let lastVoiceAt = -Infinity
let quietUntil = 0
const VOICE: Record<'wall' | 'hover' | 'buy' | 'tap', number> = { wall: 0.28, hover: 0.4, buy: 0.65, tap: 1 }
function heartVoice(level: number, kind: 'wall' | 'hover' | 'hold' | 'buy' | 'tap', pace = 1) {
  if (!props.sound || !import.meta.client || document.hidden) return
  const now = performance.now()
  if (now < quietUntil) return
  // Held, the heart races: every quickened beat is heard, each a shorter lub-dub.
  const gap = kind === 'hold' ? Math.min(420, pace * 1000 * 0.8) : kind === 'tap' ? 250 : 420
  if (now - lastVoiceAt < gap) return
  lastVoiceAt = now
  thump(level, kind === 'hold' ? pace : 1)
}
// Browsers keep sound off until the visitor touches the page: wake it then.
function wakeAudio() {
  if (props.sound && audio?.state === 'suspended') void audio.resume()
  else if (props.sound && !audio) audioCtx()
}

/** The explosion: an 8-bit blast (owner's pick, 09.12.2026), crunchy noise and a falling square tone over a low thud. */
function boomSound() {
  const ac = audioCtx()
  if (!ac) return
  const t = ac.currentTime + 0.01
  const r = reverb(ac, ac.destination, 1.2, 0.2)
  tone(ac, r, t, { f0: 440, f1: 40, type: 'square', g: 0.12, att: 0.003, dec: 0.7, glide: 0.6 })
  noise(ac, lowpass(ac, r, 1800), t, { g: 0.3, dec: 0.9, f0: 4000, f1: 200 })
  tone(ac, lowpass(ac, r, 200), t, { f0: 60, f1: 35, g: 0.5, att: 0.01, dec: 0.4, glide: 0.3 })
}

/** Blood, tail to head: [share of the drop's length behind the head, colour, alpha]. */
const BLOOD: [number, string, number][] = [
  [1, '90, 10, 22', 0.55],
  [0.75, '130, 14, 30', 0.7],
  [0.5, '175, 20, 38', 0.85],
  [0.28, '215, 36, 48', 0.95],
  [0.12, '245, 62, 62', 1],
]

/**
 * The visitor's own frame is born (a purchase) or unwrapped (a gift): joy.
 * A golden flash from the frame, confetti bursting out of it and drifting
 * down, one red wave across the wall lighting every frame it passes,
 * the heart's big beat with blood surging down every vessel, and a fanfare.
 */
let joy: { at: number; x: number; y: number } | null = null
const JOY_MS = 1600
function celebrateAt(x: number, y: number, at: number) {
  joy = { at, x, y }
  lastBeat = at
  bloods.push({ at, speed: 700 / s, power: 2.2 }, { at: at + 220, speed: 560 / s, power: 1.6 })
  // One red wave, like the heart's (owner, 09.12.2026: not a lot of golden ones).
  heartWaves.push({ at, speed: 820, max: 3000, a: 0.7, w: 26, rgb: '255, 80, 105', x, y })
  const palette = ['#FFD27A', '#FFE9A8', '#FFFFFF', '#FF6B6B', '#CF312A', '#4D8BFF', '#3FBF7A', '#FFB347']
  for (let i = 0; i < 240; i++) {
    const a = -Math.PI / 2 + (Math.random() * 2 - 1) * Math.PI * 0.95
    const sp = (220 + Math.random() * 900) / s
    drops.push({
      at: at + Math.random() * 180,
      ox: x, oy: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      g: 260 / s,
      life: 1600 + Math.random() * 1600,
      size: 3 + Math.floor(Math.random() * 3) * 2,
      color: palette[i % palette.length]!,
    })
  }
}
/** Ceremony sounds play when the heart's sound is on, or simply not muted by the visitor. */
function ceremonyCtx(): AudioContext | null {
  if (!props.ceremonySound || !import.meta.client || document.hidden) return null
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    return audio
  } catch {
    return null
  }
}
/** A drop of blood landing on the heart: a small wet "plip", then the heart answers (lub-dub). */
function dropSound() {
  const ac = ceremonyCtx()
  if (!ac) return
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
  lastVoiceAt = performance.now() + 400
}
/** The celebration's fanfare: a bright 8-bit arpeggio up to a held chord, with a sparkle. */
function fanfare() {
  const ac = ceremonyCtx()
  if (!ac) return
  const t = ac.currentTime + 0.02
  const r = reverb(ac, ac.destination, 1.6, 0.25)
  const notes = [523.25, 659.25, 783.99, 1046.5] // C E G C
  notes.forEach((f, i) => tone(ac, r, t + i * 0.09, { f0: f, f1: f, type: 'square', g: 0.07, att: 0.005, dec: 0.16, glide: 0.05 }))
  for (const f of notes) tone(ac, lowpass(ac, r, 2600), t + 0.38, { f0: f, f1: f, type: 'triangle', g: 0.06, att: 0.02, dec: 1.3, glide: 0.1 })
  for (let i = 0; i < 6; i++) tone(ac, r, t + 0.42 + i * 0.07, { f0: 1568 + i * 220, f1: 1568 + i * 220, g: 0.025, att: 0.003, dec: 0.12, glide: 0.05 })
  tone(ac, lowpass(ac, r, 200), t + 0.38, { f0: 65, f1: 40, g: 0.35, att: 0.01, dec: 0.4, glide: 0.3 })
  quietUntil = performance.now() + 1800
}

/** Let go after the easter egg: flash, shake, shock waves, a burst of drops and blood. */
function explode(now: number) {
  boom = { at: now }
  lastBeat = now
  const waves = [
    { d: 0, speed: 1300, w: 22, a: 0.85, rgb: '255, 230, 230' },
    { d: 140, speed: 1050, w: 16, a: 0.75, rgb: '255, 90, 110' },
    { d: 320, speed: 850, w: 12, a: 0.6, rgb: '255, 70, 95' },
    { d: 600, speed: 650, w: 8, a: 0.45, rgb: '255, 140, 150' },
  ]
  for (const w of waves) heartWaves.push({ at: now + w.d, speed: w.speed, max: 4200, a: w.a, w: w.w, rgb: w.rgb })
  for (let k = 0; k < 4; k++) bloods.push({ at: now + k * 160, speed: (900 - k * 120) / s, power: 2.4 - k * 0.4 })
  const palette = ['#FF4A5C', '#E5453A', '#CF312A', '#FF8A8A', '#FFD0D0', '#8E1B22']
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = (250 + Math.random() * 1100) / s // cells per second
    drops.push({
      at: now + Math.random() * 120,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1100 + Math.random() * 1500,
      size: 3 + Math.floor(Math.random() * 4) * 2,
      color: palette[i % palette.length]!,
    })
  }
}

function countPurchases() {
  perHour = purchasesLastHour(props.frames, Date.now())
  beatEvery = beatStep(perHour).every
}
let sleepTimer: ReturnType<typeof setTimeout> | null = null

/** The gold heartbeat of a frame this visitor just bought. */
const MINE_COLOR = '#FFD27A'
const SUGGEST_COLOR = '#8BDB96'
/** Communities: their outlines and the glow of the one lit. Same as --community in main.css. */
const COMMUNITY_COLOR = '#6FE0F0'
/** Below this cell size photos are not drawn: a tap picks a community, not a frame. */
const COMMUNITY_PICK_PX = 8
let ceremony: { id: number; at: number } | null = null
const CEREMONY_MS = 12000

/**
 * One pulse per new frame bought by someone else: a ring that leaves the
 * frame itself (x, y in cells), so you see where on the wall it happened.
 * Several frames in one update go one after another, PULSE_GAP_MS apart,
 * and the heart answers each with a beat.
 */
const PULSE_MS = 1800
const PULSE_SPEED = 320 // screen px per second
const PULSE_GAP_MS = 900
const pulses: { x: number; y: number; at: number }[] = []
const beatQueue: number[] = []
/** How long a new frame stays lit, in ms. */
const FRESH_MS = 9000
const fresh = new Map<number, number>()

const VESSELS_RAW = makeVessels().map((v) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < v.points.length; i += 2) {
    x0 = Math.min(x0, v.points[i]!); x1 = Math.max(x1, v.points[i]!)
    y0 = Math.min(y0, v.points[i + 1]!); y1 = Math.max(y1, v.points[i + 1]!)
  }
  return { ...v, box: { x0, y0, x1, y1 } }
})
/**
 * Each vessel with its length and `from`: how far blood has run (in cells)
 * when it reaches the vessel's start. Main vessels start at the heart (0);
 * a branch starts where it leaves its parent.
 */
const VESSELS = (() => {
  const list = VESSELS_RAW.map((v) => {
    let len = 0
    for (let i = 2; i < v.points.length; i += 2) len += Math.abs(v.points[i]! - v.points[i - 2]!) + Math.abs(v.points[i + 1]! - v.points[i - 1]!)
    return { ...v, len, from: -1 }
  })
  const along = (v: (typeof list)[number], x: number, y: number): number => {
    let acc = 0
    for (let i = 2; i < v.points.length; i += 2) {
      const ax = v.points[i - 2]!, ay = v.points[i - 1]!, bx = v.points[i]!, by = v.points[i + 1]!
      if (Math.min(ax, bx) <= x && x <= Math.max(ax, bx) && Math.min(ay, by) <= y && y <= Math.max(ay, by)) return acc + Math.abs(x - ax) + Math.abs(y - ay)
      acc += Math.abs(bx - ax) + Math.abs(by - ay)
    }
    return -1
  }
  const byWidth = [...list].sort((a, b) => b.width - a.width)
  for (const v of byWidth) {
    if (v.width >= 0.999) { v.from = 0; continue }
    let best = -1
    for (const p of byWidth) {
      if (p === v || p.width <= v.width || p.from < 0) continue
      const a = along(p, v.points[0]!, v.points[1]!)
      if (a >= 0) { best = p.from + a; break }
    }
    v.from = best >= 0 ? best : 0
  }
  return list
})()
/** The farthest blood can run, in cells. */
const VESSEL_REACH = Math.max(0, ...VESSELS.map((v) => v.from + v.len))

/** A cell of the heart: once someone owns it, frameAt finds them there. */
const HEART_CELL0 = cellsOf(HEART)[0]!
/** Once someone owns the heart, their photo hangs on it in a gold locket, over the ventricles. */
const LOCKET = { x: HEART.x + 7, y: HEART.y + 17, size: 10 }
/** Where a frame shows: the heart's owner in the locket, everyone else in their cell. */
const boxOf = (f: { x: number; y: number; size: number }) => (isHeart(f.x, f.y, f.size) ? LOCKET : f)
/** The view's center for a frame: the heart's own center for the heart. */
const centerOf = (f: { x: number; y: number; size: number }) =>
  isHeart(f.x, f.y, f.size) ? { x: HEART.cx, y: HEART.cy } : { x: f.x + f.size / 2, y: f.y + f.size / 2 }

// The heart is pixel art, one pixel per cell: drawn once into a small canvas
// (its glow into another) and scaled up without smoothing, so it stays crisp.
let heartImgs: { art: HTMLCanvasElement; glow: HTMLCanvasElement } | null = null
function heartImages() {
  if (heartImgs) return heartImgs
  const art = document.createElement('canvas')
  art.width = HEART.w
  art.height = HEART.h
  const a = art.getContext('2d')!
  HEART_ART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = HEART_COLORS[row[i]!]
      if (!c) continue
      a.fillStyle = c
      a.fillRect(i, j, 1, 1)
    }
  })
  const glow = document.createElement('canvas')
  glow.width = HEART.w + 2
  glow.height = HEART.h + 2
  const g = glow.getContext('2d')!
  g.fillStyle = '#E5453A'
  for (let j = -1; j <= HEART.h; j++) {
    for (let i = -1; i <= HEART.w; i++) if (isHeartGlow(HEART.x + i, HEART.y + j)) g.fillRect(i + 1, j + 1, 1, 1)
  }
  heartImgs = { art, glow }
  return heartImgs
}

/**
 * The drop of blood that falls onto the heart when a frame is bought or a gift
 * opened: pixel art in the heart's own colours, one pixel per DROP_PX of a cell.
 */
const DROP_ART = [
  '.....o.....',
  '....o3o....',
  '....o3o....',
  '...o233o...',
  '...o234o...',
  '..o12343o..',
  '..o12334o..',
  '.o1223343o.',
  '.o1223334o.',
  'o1122333w3o',
  'o1122333w4o',
  'o112233w44o',
  'o112234443o',
  '.o1223333o.',
  '..ooooooo..',
]
const DROP_COLORS: Readonly<Record<string, string>> = { ...HEART_COLORS, w: '#FFEEEE' }
const DROP_PX = 0.6
/** Where the drop lands: on the heart's upper body, a little above its middle. */
const IMPACT = { x: HEART.cx, y: HEART.y + 14 }
/** Bits of the drop thrown up on impact: (sideways, upwards) speeds. */
const SPLASH = [[-1.4, 1.6], [-0.7, 2.2], [0.6, 2.0], [1.3, 1.5], [0, 2.6]] as const
let dropImg: HTMLCanvasElement | null = null
function dropImage() {
  if (dropImg) return dropImg
  const c = document.createElement('canvas')
  c.width = DROP_ART[0]!.length
  c.height = DROP_ART.length
  const g = c.getContext('2d')!
  DROP_ART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const col = DROP_COLORS[row[i]!]
      if (!col) continue
      g.fillStyle = col
      g.fillRect(i, j, 1, 1)
    }
  })
  dropImg = c
  return c
}

/**
 * A frame just bought or a gift just opened: a glowing drop falls onto the
 * heart, then an impulse of light runs through the heart from where it landed.
 * Drawn over the heart.
 */
function drawFall(ctx: CanvasRenderingContext2D, now: number, sx: (x: number) => number, sy: (y: number) => number) {
  const f = flight
  if (!f || !f.fall) return
  const t = now - f.t0
  if (t < f.aEnd || t >= f.beatEnd) return
  const ix = sx(IMPACT.x), iy = sy(IMPACT.y)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  if (t < f.fallEnd) {
    const k = (t - f.aEnd) / (f.fallEnd - f.aEnd)
    const drop = dropImage()
    // Falling, it speeds up and stretches a little.
    const stretch = 1 + 0.18 * k * k
    const w = (drop.width * DROP_PX * s) / Math.sqrt(stretch), h = drop.height * DROP_PX * s * stretch
    const from = -h - 10
    const bottom = from + (iy - from) * k * k
    // It glows, a little more as it nears the heart.
    ctx.shadowColor = `rgba(255, 60, 90, ${0.55 + 0.35 * k})`
    ctx.shadowBlur = clamp(s * (1 + k), 8, 32)
    ctx.drawImage(drop, ix - w / 2, bottom - h, w, h)
  } else {
    const k = (t - f.fallEnd) / (f.beatEnd - f.fallEnd)
    // The impulse: a band of light spreads through the drawing from the impact.
    const { art } = heartImages()
    const r = Math.hypot(HEART.w, HEART.h) * s * 0.85 * (1 - (1 - k) ** 2)
    const band = Math.max(2.5 * s, 18)
    ctx.save()
    ctx.beginPath()
    ctx.arc(ix, iy, r + band, 0, Math.PI * 2)
    if (r > band) ctx.arc(ix, iy, r - band, 0, Math.PI * 2)
    ctx.clip('evenodd')
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.6 * (1 - k)
    ctx.drawImage(art, sx(HEART.x), sy(HEART.y), HEART.w * s, HEART.h * s)
    ctx.restore()
    // A few bits of the drop splash up and fall back.
    if (k < 0.6) {
      const q = k / 0.6
      const d = Math.max(s * DROP_PX, 3)
      ctx.globalAlpha = 1 - q
      ctx.fillStyle = HEART_COLORS[3]!
      for (const [vx, vy] of SPLASH) {
        ctx.fillRect(ix + vx * s * q * 3 - d / 2, iy - (vy * q - 1.6 * q * q) * s * 3 - d / 2, d, d)
      }
    }
  }
  ctx.restore()
}

/**
 * The heart of the wall, its top-left corner at (x, y) on screen. It beats
 * (lub-dub): the ring of glow around it brightens and the drawing lights up.
 */
function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, b: number, stir = 0, pump = 0) {
  const { art, glow } = heartImages()
  const w = HEART.w * s, h = HEART.h * s
  ctx.save()
  // The explosion swells the heart for a moment; held long, it trembles.
  if (pump) {
    const k = 1 + pump
    ctx.translate(x + w / 2, y + h / 2)
    ctx.scale(k, k)
    ctx.translate(-(x + w / 2), -(y + h / 2))
  }
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = calm() ? 0.14 : Math.min(1, 0.14 + 0.16 * b + 0.22 * stir)
  ctx.drawImage(glow, x - s, y - s, w + 2 * s, h + 2 * s)
  ctx.globalAlpha = 1
  if (!calm()) {
    ctx.shadowColor = `rgba(255, 50, 80, ${Math.min(1, 0.35 + 0.4 * b + 0.3 * stir)})`
    ctx.shadowBlur = clamp(s * (1.5 + 1.5 * b) * (1 + 0.8 * stir), 8, 80)
  }
  ctx.drawImage(art, x, y, w, h)
  ctx.shadowBlur = 0
  if (b > 0.02) {
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.22 * Math.min(1, b)
    ctx.drawImage(art, x, y, w, h)
  }
  ctx.restore()
}

/** The owner's photo in a gold locket on the heart. */
function drawLocket(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, owner: WallFrame, selected: boolean) {
  const pad = Math.max(1.5, size * 0.06)
  ctx.save()
  if (!calm()) {
    ctx.shadowColor = 'rgba(255, 200, 100, 0.7)'
    ctx.shadowBlur = clamp(size * 0.12, 4, 24)
  }
  ctx.beginPath()
  ctx.rect(x, y, size, size)
  ctx.fillStyle = MINE_COLOR
  ctx.fill()
  ctx.restore()
  const ix = x + pad, iy = y + pad, is = size - pad * 2
  const img = owner.photoUrl && is >= 4 ? photo(owner.photoUrl) : null
  ctx.save()
  ctx.beginPath()
  ctx.rect(ix, iy, is, is)
  ctx.clip()
  ctx.fillStyle = owner.color
  ctx.fillRect(ix, iy, is, is)
  if (img) {
    ctx.drawImage(img, ix, iy, is, is)
  } else if (is >= 28) {
    ctx.fillStyle = owner.ink
    ctx.font = `600 ${Math.round(Math.min(is * 0.36, 48))}px 'Space Grotesk', Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(owner.initials, ix + is / 2, iy + is / 2 + 1)
  }
  ctx.restore()
  if (selected) {
    ctx.save()
    ctx.strokeStyle = frameAccent(owner)
    ctx.shadowColor = ctx.strokeStyle
    ctx.shadowBlur = 10
    ctx.lineWidth = 2.5
    ctx.strokeRect(x - 3, y - 3, size + 6, size + 6)
    ctx.restore()
  }
}

/** How far past the barrier a wave keeps breaking, in screen px. */
const SPLASH_PX = 140

/**
 * Waves break on the edge of what is open now (the fence of the closed
 * rings, or the wall's edge once all is open): where a ring meets the edge,
 * the edge flares and spray flies back, sliding along it as the ring grows.
 */
function drawSplashes(ctx: CanvasRenderingContext2D, rings: { x: number; y: number; r: number; a: number }[],
  ox: number, oy: number, ow: number) {
  if (!rings.length) return
  const x0 = ox, y0 = oy, x1 = ox + ow, y1 = oy + ow
  ctx.save()
  ctx.lineCap = 'round'
  for (const ring of rings) {
    // Each side: where it is, which way is inside, and along which axis it runs.
    const sides = [
      { d: ring.x - x0, vertical: true, at: x0, nx: 1, ny: 0 },
      { d: x1 - ring.x, vertical: true, at: x1, nx: -1, ny: 0 },
      { d: ring.y - y0, vertical: false, at: y0, nx: 0, ny: 1 },
      { d: y1 - ring.y, vertical: false, at: y1, nx: 0, ny: -1 },
    ]
    for (const side of sides) {
      if (side.d < 0 || ring.r <= side.d) continue
      const p = ring.r - side.d // how far the wave has pushed into the barrier
      const strength = Math.min(1, ring.a * 1.8) * Math.max(0, 1 - p / SPLASH_PX)
      if (strength < 0.03) continue
      const h = Math.sqrt(ring.r * ring.r - side.d * side.d)
      for (const sign of [-1, 1]) {
        const along = (side.vertical ? ring.y : ring.x) + sign * h
        if (along < (side.vertical ? y0 : x0) || along > (side.vertical ? y1 : x1)) continue
        const hx = side.vertical ? side.at : along
        const hy = side.vertical ? along : side.at
        const tx = side.vertical ? 0 : 1, ty = side.vertical ? 1 : 0
        // The barrier flares where the wave hits it.
        const half = 10 + p * 0.45
        ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
        ctx.shadowBlur = 12
        ctx.strokeStyle = `rgba(255, 150, 165, ${strength})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(hx - tx * half, hy - ty * half)
        ctx.lineTo(hx + tx * half, hy + ty * half)
        ctx.stroke()
        // Spray thrown back into the open part.
        ctx.shadowBlur = 0
        ctx.fillStyle = `rgba(255, 196, 206, ${strength})`
        for (let k = 0; k < 4; k++) {
          const back = p * (0.22 + 0.12 * (k % 2))
          const spread = (k - 1.5) * p * 0.16
          ctx.beginPath()
          ctx.arc(hx + side.nx * back + tx * spread, hy + side.ny * back + ty * spread, 1.8, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }
  ctx.restore()
}

let hatch: CanvasPattern | null = null
function hatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (hatch) return hatch
  const tile = document.createElement('canvas')
  tile.width = 10
  tile.height = 10
  const t = tile.getContext('2d')
  if (!t) return null
  t.strokeStyle = 'rgba(255, 255, 255, 0.035)'
  t.lineWidth = 1.5
  t.beginPath()
  t.moveTo(-2, 12); t.lineTo(12, -2)
  t.moveTo(-2, 2); t.lineTo(2, -2)
  t.moveTo(8, 12); t.lineTo(12, 8)
  t.stroke()
  hatch = ctx.createPattern(tile, 'repeat')
  return hatch
}

/** The part of the wall on sale now: the largest zone whose rings are all open. */
function openArea() {
  const closedIds = new Set(props.closed.map((c) => c.id))
  let open = { min: 0, max: WALL_SIZE - 1 }
  for (const z of ZONES) {
    if (closedIds.has(z.id)) break
    open = { min: z.min, max: z.max }
  }
  return open
}

/**
 * A label on a ring that is not on sale yet, saying when it opens. Shown only
 * on demand: under the pointer, after a tap, or for the zone lit from the
 * stats panel.
 */
function drawZoneLabel(ctx: CanvasRenderingContext2D, info: ClosedZone, X: number, Y: number) {
  const big = 14
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${big}px 'Space Grotesk', Inter, sans-serif`
  const titleW = ctx.measureText(info.title).width
  ctx.font = `400 ${big - 2}px Inter, sans-serif`
  const w = Math.min(Math.max(titleW, ctx.measureText(info.detail).width) + 32, width - 16)
  const h = info.detail ? big * 2 + 26 : big + 22
  X = clamp(X, w / 2 + 8, width - w / 2 - 8)
  Y = clamp(Y, h / 2 + 8, height - h / 2 - 8)
  ctx.fillStyle = 'rgba(22, 14, 18, 0.94)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 1
  roundRectPath(ctx, X - w / 2, Y - h / 2, w, h, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#F3E6E8'
  ctx.font = `600 ${big}px 'Space Grotesk', Inter, sans-serif`
  ctx.fillText(info.title, X, info.detail ? Y - big / 2 - 2 : Y)
  if (info.detail) {
    ctx.fillStyle = '#A89AA0'
    ctx.font = `400 ${big - 2}px Inter, sans-serif`
    ctx.fillText(info.detail, X, Y + big / 2 + 3)
  }
  ctx.restore()
}

/** The point of a ring nearest the middle of the screen, in cells. */
function ringPointNearView(i: number) {
  const z = ZONES[i]!, inner = ZONES[i - 1]!
  const band = inner.min - z.min
  const lo = z.min, hi = z.max + 1, ilo = inner.min, ihi = inner.max + 1
  let px = clamp(cx, lo + band / 2, hi - band / 2)
  let py = clamp(cy, lo + band / 2, hi - band / 2)
  if (px > ilo && px < ihi && py > ilo && py < ihi) {
    const d = [px - ilo, ihi - px, py - ilo, ihi - py]
    const k = d.indexOf(Math.min(...d))
    if (k === 0) px = ilo - band / 2
    else if (k === 1) px = ihi + band / 2
    else if (k === 2) py = ilo - band / 2
    else py = ihi + band / 2
  }
  return { px, py }
}

// What the pointer is over, for labels shown on hover (desktop) or tap (phones).
let pointerAt: { x: number; y: number } | null = null
let heartHover = false
let zoneTip: { id: number; x: number; y: number; until: number } | null = null

function gridPath(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number,
  x0: number, x1: number, y0: number, y1: number) {
  ctx.beginPath()
  for (let x = x0; x <= x1; x++) {
    const px = sx(x)
    ctx.moveTo(px, sy(y0)); ctx.lineTo(px, sy(y1))
  }
  for (let y = y0; y <= y1; y++) {
    const py = sy(y)
    ctx.moveTo(sx(x0), py); ctx.lineTo(sx(x1), py)
  }
}

function vesselsPath(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number,
  width: number, view: { x0: number; x1: number; y0: number; y1: number }) {
  ctx.beginPath()
  for (const v of VESSELS) {
    if (Math.abs(v.width - width) > 1e-9) continue
    const b = v.box
    if (b.x1 < view.x0 || b.x0 > view.x1 || b.y1 < view.y0 || b.y0 > view.y1) continue
    ctx.moveTo(sx(v.points[0]!), sy(v.points[1]!))
    for (let i = 2; i < v.points.length; i += 2) ctx.lineTo(sx(v.points[i]!), sy(v.points[i + 1]!))
  }
}
const VESSEL_WIDTHS = [...new Set(VESSELS.map((v) => v.width))]

function draw() {
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const now = performance.now()
  stepFlight(now)
  let bought = false
  while (beatQueue.length && beatQueue[0]! <= now) {
    lastBeat = beatQueue.shift()!
    bought = true
  }
  if (bought) heartVoice(VOICE.buy, 'buy')
  const pace = paceNow(now)
  if (!still() && now - lastBeat >= pace * 1000) {
    beatNow(now)
    // Every beat is heard (if the sound is on): quietly at the wall's own pace,
    // a little louder under the pointer, louder still as a hold climbs.
    if (heartHold && now - heartHold.at > HOLD_MS) heartVoice(0.35 + 0.65 * holdK(now), 'hold', pace)
    else heartVoice(heartHover || heartHold ? VOICE.hover : VOICE.wall, heartHover || heartHold ? 'hover' : 'wall')
  }
  // The glow eases towards what the visitor asks for, in and out.
  const frameDt = lastDrawAt ? Math.min(0.1, (now - lastDrawAt) / 1000) : 0
  lastDrawAt = now
  const target = still() ? 0 : stirTarget(now)
  stirLevel += (target - stirLevel) * (1 - Math.exp(-frameDt / 0.35))
  if (Math.abs(target - stirLevel) < 0.004) stirLevel = target
  const stir = stirLevel
  // The explosion: a short shake of the whole wall.
  const boomK = boom ? (now - boom.at) / BOOM_MS : 1
  if (boom && boomK >= 1) boom = null
  const hk = holdK(now)
  const shakeAmp = still() ? 0 : (boom ? 16 * (1 - boomK) ** 2 : heartHold ? 2.5 * hk * hk : 0)
  const dt = (now - lastBeat) / 1000
  // The heart still beats once for a flight with the effects off.
  const b = still() && !flight ? 0 : beatShape(dt)
  const sx = (x: number) => (x - cx) * s + width / 2
  const sy = (y: number) => (y - cy) * s + height / 2
  const W = WALL_SIZE * s

  ctx.fillStyle = COLORS.outside
  ctx.fillRect(0, 0, width, height)
  if (shakeAmp > 0.05) ctx.translate((Math.random() * 2 - 1) * shakeAmp, (Math.random() * 2 - 1) * shakeAmp)
  ctx.fillStyle = COLORS.wall
  ctx.fillRect(sx(0), sy(0), W, W)

  const x0 = Math.max(0, Math.floor(cx - width / 2 / s))
  const x1 = Math.min(WALL_SIZE, Math.ceil(cx + width / 2 / s))
  const y0 = Math.max(0, Math.floor(cy - height / 2 / s))
  const y1 = Math.min(WALL_SIZE, Math.ceil(cy + height / 2 / s))

  const open = openArea()
  const ox = sx(open.min), oy = sy(open.min), ow = (open.max - open.min + 1) * s
  const hcx = sx(HEART.cx), hcy = sy(HEART.cy)
  // How far the warmth of the heart reaches, in screen px.
  const reach = Math.max(ow * 0.75, 220)
  const clipOpen = () => { ctx.beginPath(); ctx.rect(ox, oy, ow, ow); ctx.clip() }
  const clipClosed = () => {
    ctx.beginPath(); ctx.rect(sx(0), sy(0), W, W); ctx.rect(ox, oy, ow, ow); ctx.clip('evenodd')
  }
  const hasClosed = props.closed.length > 0

  // Warmth around the heart, over the part of the wall that is open.
  if (!calm()) {
    ctx.save()
    clipOpen()
    const warm = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach)
    warm.addColorStop(0, `rgba(200, 30, 60, ${0.32 + 0.1 * b})`)
    warm.addColorStop(0.45, 'rgba(150, 24, 48, 0.13)')
    warm.addColorStop(1, 'rgba(120, 20, 40, 0.04)')
    ctx.fillStyle = warm
    ctx.fillRect(ox, oy, ow, ow)
    ctx.restore()
  }

  // Zones, when asked for: a light tint and a dashed border in the tier colour.
  if (props.showZones) {
    ctx.save()
    for (const z of [...ZONES].reverse()) {
      if (z.id === 4) continue
      const zx = sx(z.min), zy = sy(z.min), zw = (z.max - z.min + 1) * s
      ctx.globalAlpha = 0.07
      ctx.fillStyle = tierOf(z.id).accent
      ctx.fillRect(zx, zy, zw, zw)
      ctx.globalAlpha = 0.7
      ctx.setLineDash([6, 6])
      ctx.lineWidth = 1.5
      ctx.strokeStyle = tierOf(z.id).accent
      ctx.strokeRect(zx, zy, zw, zw)
    }
    ctx.restore()
  }

  // Seams between the cells: faint everywhere, carrying blood where the wall is open.
  const seam = s >= 6 ? clamp(s * 0.04, 1, 3) : 0
  if (seam) {
    ctx.save()
    ctx.lineWidth = seam
    gridPath(ctx, sx, sy, x0, x1, y0, y1)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)'
    ctx.stroke()
    ctx.restore()
  }
  if (seam && !calm()) {
    ctx.save()
    ctx.lineWidth = seam
    clipOpen()
    const blood = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach * 1.1)
    blood.addColorStop(0, `rgba(255, 70, 95, ${0.45 + 0.2 * b})`)
    blood.addColorStop(0.5, 'rgba(220, 50, 75, 0.24)')
    blood.addColorStop(1, 'rgba(170, 35, 60, 0.1)')
    ctx.strokeStyle = blood
    gridPath(ctx, sx, sy, x0, x1, y0, y1)
    ctx.stroke()
    ctx.restore()
  }

  // Rings: red from the heart on every beat; light pink from every new frame
  // bought by someone else.
  const rings: { x: number; y: number; r: number; a: number; rgb: string; w: number }[] = []
  if (!still()) {
    const near = hcx > -500 && hcy > -500 && hcx < width + 500 && hcy < height + 500
    if (near && dt >= 0 && dt < BEAT_SHOW) {
      const ph = dt / BEAT_SHOW
      rings.push({ x: hcx, y: hcy, r: ph * 420, a: 0.16 * (1 - ph), rgb: '255, 80, 105', w: 26 })
    }
    // The visitor's waves: a tap sends one, the explosion four shock waves.
    for (let i = heartWaves.length - 1; i >= 0; i--) {
      const hw = heartWaves[i]!
      const r = ((now - hw.at) / 1000) * hw.speed
      if (r < 0) continue
      if (r > hw.max) {
        heartWaves.splice(i, 1)
        continue
      }
      rings.push({ x: hw.x === undefined ? hcx : sx(hw.x), y: hw.y === undefined ? hcy : sy(hw.y), r, a: hw.a * (1 - r / hw.max) ** 1.5, rgb: hw.rgb, w: hw.w })
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]!
      const age = now - p.at
      if (age < 0) continue
      // A pulse that has a barrier in reach runs on until it breaks on it.
      const px = sx(p.x), py = sy(p.y)
      const toEdge = Math.min(px - ox, ox + ow - px, py - oy, oy + ow - py)
      const reach = toEdge > 0 && toEdge < 1400 ? toEdge + SPLASH_PX : (PULSE_MS / 1000) * PULSE_SPEED
      const r = Math.max(s / 2, 4) + (age / 1000) * PULSE_SPEED
      if (r > Math.max(reach, (PULSE_MS / 1000) * PULSE_SPEED)) {
        pulses.splice(i, 1)
        continue
      }
      const k = Math.min(1, r / Math.max(reach, 1))
      rings.push({ x: px, y: py, r, a: 0.75 * Math.sqrt(1 - k), rgb: '255, 196, 206', w: 4 })
    }
    if (rings.length) {
      // Waves stay inside the open part of the wall: the closed rings stop them.
      ctx.save()
      clipOpen()
      for (const ring of rings) {
        ctx.beginPath()
        ctx.arc(ring.x, ring.y, Math.max(0, ring.r), 0, Math.PI * 2)
        ctx.lineWidth = ring.w
        ctx.strokeStyle = `rgba(${ring.rgb}, ${ring.a})`
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  // Rings not on sale yet: cold and dim, behind a fence.
  if (hasClosed) {
    ctx.save()
    clipClosed()
    ctx.fillStyle = 'rgba(8, 9, 14, 0.6)'
    ctx.fillRect(sx(0), sy(0), W, W)
    const pattern = hatchPattern(ctx)
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(sx(0), sy(0), W, W)
    }
    ctx.restore()
  }

  // Vessels: red and alive in the open part, grey and dashed where the blood
  // has not reached yet.
  const vw = clamp(s * 0.07, 1.2, 4)
  const viewCells = { x0, x1, y0, y1 }
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (hasClosed) {
    ctx.save()
    clipClosed()
    ctx.strokeStyle = 'rgba(150, 140, 160, 0.28)'
    for (const w of VESSEL_WIDTHS) {
      ctx.lineWidth = vw * w
      ctx.setLineDash([vw * 2, vw * 3])
      vesselsPath(ctx, sx, sy, w, viewCells)
      ctx.stroke()
    }
    ctx.restore()
  }
  clipOpen()
  const vessel = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach * 1.2)
  vessel.addColorStop(0, `rgba(255, ${60 + Math.round(50 * b)}, 88, 0.95)`)
  vessel.addColorStop(0.6, 'rgba(230, 50, 75, 0.6)')
  vessel.addColorStop(1, 'rgba(190, 40, 65, 0.35)')
  ctx.strokeStyle = calm() ? 'rgba(200, 45, 70, 0.55)' : vessel
  for (const w of VESSEL_WIDTHS) {
    ctx.lineWidth = vw * w
    vesselsPath(ctx, sx, sy, w, viewCells)
    ctx.stroke()
  }
  // Blood from the heart: a drop runs down every vessel and on to the end of its
  // path, even after the pointer has left the heart. It is blood, not light:
  // a gradient from dark burgundy at the tail to bright scarlet at the head
  // (owner, 09.12.2026: no white), drawn in steps along the dash.
  if (bloods.length && !still()) {
    const farCorner = Math.max(Math.hypot(hcx, hcy), Math.hypot(width - hcx, hcy), Math.hypot(hcx, height - hcy), Math.hypot(width - hcx, height - hcy))
    ctx.lineCap = 'butt'
    // Tail to head: [share of the drop's length behind the head, colour, alpha].
    for (let i = bloods.length - 1; i >= 0; i--) {
      const bl = bloods[i]!
      const d = ((now - bl.at) / 1000) * bl.speed // cells along the path
      if (d < 0) continue
      // Done at the end of the longest path, or once it is well past the screen's edge.
      if (d > VESSEL_REACH + 10 || d * s > farCorner * 1.6 + 200) {
        bloods.splice(i, 1)
        continue
      }
      const len = Math.max(6 * s, 48) * Math.min(1.4, 0.8 + 0.2 * bl.power)
      for (const v of VESSELS) {
        const local = d - v.from
        if (local <= 0 || local - len / s > v.len) continue
        const b0 = v.box
        if (b0.x1 < viewCells.x0 || b0.x0 > viewCells.x1 || b0.y1 < viewCells.y0 || b0.y0 > viewCells.y1) continue
        const fade = clamp((v.len - local) / 6 + 0.25, 0, 1) * clamp(local / 2, 0, 1)
        const at = local * s
        ctx.beginPath()
        ctx.moveTo(sx(v.points[0]!), sy(v.points[1]!))
        for (let k = 2; k < v.points.length; k += 2) ctx.lineTo(sx(v.points[k]!), sy(v.points[k + 1]!))
        // Each step covers from its point to the head; the brighter ones on top.
        for (const [share, rgb, a] of BLOOD) {
          const seg = len * share
          ctx.setLineDash([seg, 1e7])
          ctx.lineDashOffset = -(at - seg)
          // Wider than the vessel, so the drop reads as blood pushing through it.
          ctx.lineWidth = Math.max(2.5, vw * v.width * (1.7 + 0.9 * (1 - share)))
          ctx.strokeStyle = `rgba(${rgb}, ${a * fade})`
          ctx.stroke()
        }
      }
    }
    ctx.setLineDash([])
    ctx.lineCap = 'round'
  }
  ctx.restore()

  if (hasClosed) {
    ctx.save()
    ctx.setLineDash([8, 6])
    ctx.strokeStyle = 'rgba(255, 90, 110, 0.55)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(ox, oy, ow, ow)
    ctx.restore()
  }
  drawSplashes(ctx, rings, ox, oy, ow)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 1
  ctx.strokeRect(sx(0), sy(0), W, W)

  // The zone lit from the stats panel: its ring glows in its colour.
  if (props.highlightZone) {
    const i = ZONES.findIndex((z) => z.id === props.highlightZone)
    if (i >= 0) {
      const z = ZONES[i]!, inner = ZONES[i - 1]
      ctx.save()
      ctx.beginPath()
      ctx.rect(sx(z.min), sy(z.min), (z.max - z.min + 1) * s, (z.max - z.min + 1) * s)
      if (inner) ctx.rect(sx(inner.min), sy(inner.min), (inner.max - inner.min + 1) * s, (inner.max - inner.min + 1) * s)
      ctx.globalAlpha = 0.2
      ctx.fillStyle = tierOf(z.id).accent
      ctx.fill('evenodd')
      ctx.restore()
    }
  }

  // Frames, inset so the seams show around every photo. The pulse lights
  // their rims as it passes; the photos themselves are never tinted.
  const inset = seam / 2
  const ownIds = props.mine.length ? new Set(props.mine) : null
  const lit: { f: WallFrame; k: number }[] = []
  const spot = props.spotlight
  for (const f of props.frames) {
    if (f.x + f.size < x0 || f.x > x1 || f.y + f.size < y0 || f.y > y1) continue
    // The heart's owner shows in the locket, drawn with the heart.
    if (isHeart(f.x, f.y, f.size)) continue
    ctx.globalAlpha = spot && !spot.ids.has(f.id) ? 0.15 : 1
    const px = sx(f.x), py = sy(f.y), size = f.size * s
    const fx = px + inset, fy = py + inset, fs = size - inset * 2
    // Frames are square cells, like the wall's pixels: no rounded or stepped corners.
    const rr = 0
    // The frame a flight is heading to may wait for its finale.
    const fin = (flight || arrival) ? finaleState(f.id, now) : null
    if (fin?.hide) continue
    const wrapped = f.gift === 'wrapped' || !!fin?.box
    if (fin?.kind === 'birth') ctx.globalAlpha = fin.k!
    ctx.fillStyle = wrapped ? GIFT_BOX : f.color
    if (size >= 6) {
      roundRectPath(ctx, fx, fy, fs, fs, rr)
      ctx.fill()
    } else {
      ctx.fillRect(px, py, Math.max(size, 0.8), Math.max(size, 0.8))
    }
    const img = !wrapped && f.photoUrl && size >= 8 ? photo(f.photoUrl) : null
    if (wrapped) {
      if (size >= 6) drawGiftBox(ctx, fx, fy, fs, rr)
    } else if (img) {
      ctx.save()
      roundRectPath(ctx, fx, fy, fs, fs, rr)
      ctx.clip()
      ctx.drawImage(img, fx, fy, fs, fs)
      ctx.restore()
    } else if (size >= 28) {
      ctx.fillStyle = f.ink
      ctx.font = `600 ${Math.round(Math.min(size * 0.36, 30))}px 'Space Grotesk', Inter, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(f.initials, px + size / 2, py + size / 2 + 1)
    }
    // Your frames do not react to other people's pulses.
    if (rings.length && size >= 6 && !ownIds?.has(f.id)) {
      let a = 0
      for (const ring of rings) {
        const d = Math.hypot(px + size / 2 - ring.x, py + size / 2 - ring.y)
        a = Math.max(a, Math.min(ring.a * 2.2, 0.9) * Math.max(0, 1 - Math.abs(d - ring.r) / 22))
      }
      if (a > 0.03) {
        ctx.strokeStyle = `rgba(255, 150, 160, ${Math.min(1, a)})`
        ctx.lineWidth = 2
        roundRectPath(ctx, fx, fy, fs, fs, rr)
        ctx.stroke()
      }
    }
    // The selected frame: a rim in its zone colour, like its card.
    if (f.id === props.selectedId) {
      ctx.save()
      ctx.globalAlpha = 1
      ctx.strokeStyle = frameAccent(f)
      ctx.shadowColor = ctx.strokeStyle
      ctx.shadowBlur = 10
      ctx.lineWidth = 2.5
      ctx.strokeRect(px - 2, py - 2, size + 4, size + 4)
      ctx.restore()
    }
    const at = fresh.get(f.id)
    if (at !== undefined && now >= at && !calm()) lit.push({ f, k: 1 - (now - at) / FRESH_MS })
  }
  for (const [id, at] of fresh) if (now - at > FRESH_MS) fresh.delete(id)
  ctx.globalAlpha = 1

  // Suggested free cells: a dashed green square each, with a soft fill.
  if (props.suggest.length) {
    ctx.save()
    ctx.strokeStyle = SUGGEST_COLOR
    ctx.fillStyle = 'rgba(139, 219, 150, 0.28)'
    ctx.shadowColor = SUGGEST_COLOR
    ctx.shadowBlur = 6
    ctx.lineWidth = 2
    ctx.setLineDash([4, 3])
    for (const c of props.suggest) {
      const px = sx(c.x), py = sy(c.y)
      if (s >= 6) {
        ctx.fillRect(px + 2, py + 2, s - 4, s - 4)
        ctx.strokeRect(px + 2, py + 2, s - 4, s - 4)
      } else {
        ctx.fillStyle = SUGGEST_COLOR
        ctx.fillRect(px + s / 2 - 1.5, py + s / 2 - 1.5, 3, 3)
      }
    }
    ctx.restore()
  }

  // The filter: matching frames get a rim in its colour; far out, a dot each.
  if (spot) {
    ctx.save()
    ctx.strokeStyle = spot.color
    ctx.fillStyle = spot.color
    ctx.shadowColor = spot.color
    ctx.shadowBlur = 8
    ctx.lineWidth = 2
    for (const f of props.frames) {
      if (!spot.ids.has(f.id)) continue
      const q = boxOf(f)
      if (q.x + q.size < x0 || q.x > x1 || q.y + q.size < y0 || q.y > y1) continue
      const px = sx(q.x), py = sy(q.y), size = q.size * s
      if (size >= 6) {
        roundRectPath(ctx, px - 1, py - 1, size + 2, size + 2, 0)
        ctx.stroke()
      } else {
        const d = 4
        ctx.fillRect(px + size / 2 - d / 2, py + size / 2 - d / 2, d, d)
      }
    }
    ctx.restore()
  }

  // Communities. Far out, a faint outline and tint round each (a tap there
  // picks it). The one lit (a member's card or its plate is open) glows all
  // round its edge, along the seams: the patch, not every frame in it.
  const far = s < COMMUNITY_PICK_PX
  if (props.communities.length && (far || props.communityId)) {
    for (const c of props.communities) {
      const on = c.id === props.communityId
      if (!on && !far) continue
      const b = c.box
      if (b.x1 + 1 < x0 || b.x0 > x1 || b.y1 + 1 < y0 || b.y0 > y1) continue
      ctx.save()
      ctx.beginPath()
      for (const loop of c.loops) {
        ctx.moveTo(sx(loop[0]!), sy(loop[1]!))
        for (let i = 2; i < loop.length; i += 2) ctx.lineTo(sx(loop[i]!), sy(loop[i + 1]!))
        ctx.closePath()
      }
      ctx.lineJoin = 'miter'
      ctx.fillStyle = on ? 'rgba(111, 224, 240, 0.12)' : 'rgba(111, 224, 240, 0.07)'
      ctx.fill('evenodd')
      if (on) {
        ctx.shadowColor = COMMUNITY_COLOR
        ctx.shadowBlur = 12
        ctx.strokeStyle = COMMUNITY_COLOR
        ctx.lineWidth = clamp(s * 0.08, 2, 3.5)
      } else {
        ctx.strokeStyle = 'rgba(111, 224, 240, 0.5)'
        ctx.lineWidth = 1.25
      }
      ctx.stroke()
      ctx.restore()
    }
  }

  // New frames: a bright rim for a few seconds and, close enough, their heartbeat number.
  for (const { f, k } of lit) {
    if (k <= 0) continue
    const q = boxOf(f)
    const px = sx(q.x), py = sy(q.y), size = Math.max(q.size * s, 4)
    ctx.save()
    ctx.globalAlpha = Math.min(1, k * 1.5)
    ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
    ctx.shadowBlur = 14
    ctx.strokeStyle = COLORS.fresh
    ctx.lineWidth = 2.5
    roundRectPath(ctx, px - 2, py - 2, size + 4, size + 4, 0)
    ctx.stroke()
    ctx.restore()
    if (f.number !== null && s >= 10) {
      const label = `Heartbeat #${f.number.toLocaleString('en-US')}`
      ctx.save()
      ctx.globalAlpha = Math.min(1, k * 1.5)
      ctx.font = PIXEL_FONT
      const tw = ctx.measureText(label).width + 20
      const lx = px + size / 2 - tw / 2, ly = py - 32
      ctx.fillStyle = 'rgba(42, 10, 16, 0.95)'
      roundRectPath(ctx, lx, ly, tw, 24, 12)
      ctx.fill()
      ctx.strokeStyle = COLORS.fresh
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = COLORS.fresh
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, lx + tw / 2, ly + 12.5)
      ctx.restore()
    }
  }

  drawFlight(ctx, now, sx, sy)

  // The heart: always beating. Its owner, once there is one, in the locket on it.
  const hx = sx(HEART.x), hy = sy(HEART.y), hw = HEART.w * s, hh = HEART.h * s
  const owner = props.frameAt(HEART_CELL0.x, HEART_CELL0.y)
  const heartVisible = hx + hw > -100 && hy + hh > -100 && hx < width + 100 && hy < height + 100
  if (heartVisible) {
    const pump = still() ? 0 : (boom ? 0.16 * Math.max(0, 1 - boomK * 2.2) : 0) + (heartHold ? 0.012 * hk * Math.sin(now / 38) : 0)
    drawHeart(ctx, hx, hy, still() ? b : Math.max(b, boom ? 1.6 * (1 - boomK) : 0), stir, pump)
    if (owner) drawLocket(ctx, sx(LOCKET.x), sy(LOCKET.y), LOCKET.size * s, owner, owner.id === props.selectedId)
  }
  drawFall(ctx, now, sx, sy)
  // No labels round the heart (09.12.2026): its price is in Prices, its pace (bpm) in Live.

  // A frame this visitor just bought: a gold rim for a few seconds (no label:
  // owner, 09.12.2026). Their frames carry no lasting mark: "My" in the filter bar finds them.
  // While a filter is on, its yellow rims are the only ones.
  if (ceremony && now - ceremony.at > CEREMONY_MS) ceremony = null
  for (const f of props.frames) {
    if (spot || ceremony?.id !== f.id) continue
    const q = boxOf(f)
    if (q.x + q.size < x0 || q.x > x1 || q.y + q.size < y0 || q.y > y1) continue
    const px = sx(q.x), py = sy(q.y), size = Math.max(q.size * s, 3)
    const fcx = px + size / 2, fcy = py + size / 2
    // The ceremony: three gold rings leave the frame itself, clearly not from the heart.
    if (ceremony?.id === f.id && !still()) {
      ctx.save()
      for (let k = 0; k < 3; k++) {
        const age = (now - ceremony.at - 400 - k * 1100) / 1000
        if (age < 0 || age > 1.6) continue
        const r = Math.max(size / 2, 4) + age * 170
        ctx.beginPath()
        ctx.arc(fcx, fcy, r, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(255, 210, 122, ${0.85 * (1 - age / 1.6)})`
        ctx.lineWidth = 3
        ctx.stroke()
      }
      ctx.restore()
    }
    ctx.save()
    ctx.shadowColor = 'rgba(255, 200, 100, 0.8)'
    ctx.shadowBlur = 16
    ctx.strokeStyle = MINE_COLOR
    ctx.lineWidth = 3
    roundRectPath(ctx, px - 2, py - 2, size + 4, size + 4, 0)
    ctx.stroke()
    ctx.restore()
  }

  // The zone lit from the stats panel: a bright outline over the photos.
  const hz = props.highlightZone ? ZONES.findIndex((z) => z.id === props.highlightZone) : -1
  if (hz >= 0) {
    const z = ZONES[hz]!, inner = ZONES[hz - 1]
    const accent = tierOf(z.id).accent
    ctx.save()
    ctx.shadowColor = accent
    ctx.shadowBlur = 12
    ctx.strokeStyle = accent
    ctx.lineWidth = 2.5
    const zw = (z.max - z.min + 1) * s
    ctx.strokeRect(sx(z.min), sy(z.min), zw, zw)
    if (inner) ctx.strokeRect(sx(inner.min), sy(inner.min), (inner.max - inner.min + 1) * s, (inner.max - inner.min + 1) * s)
    ctx.restore()
  }

  // Closed-ring labels, only on demand.
  if (zoneTip && now > zoneTip.until) zoneTip = null
  const tipId = zoneTip?.id ?? null
  for (const info of props.closed) {
    if (zoneTip && info.id === tipId) {
      drawZoneLabel(ctx, info, zoneTip.x, zoneTip.y - 56)
    } else if (info.id === props.highlightZone) {
      const i = ZONES.findIndex((z) => z.id === info.id)
      if (i > 0) {
        const { px, py } = ringPointNearView(i)
        drawZoneLabel(ctx, info, sx(px), sy(py))
      }
    }
  }

  // Ghost of the frame being placed.
  const g = props.ghost
  if (g) {
    const gx = sx(g.x), gy = sy(g.y), gs = Math.max(g.size * s, 4)
    ctx.fillStyle = g.valid ? 'rgba(250, 199, 117, 0.6)' : 'rgba(226, 75, 74, 0.25)'
    ctx.fillRect(gx, gy, gs, gs)
    ctx.save()
    ctx.setLineDash([4, 3])
    ctx.strokeStyle = g.valid ? '#FAC775' : '#E24B4A'
    ctx.lineWidth = 2
    ctx.strokeRect(gx, gy, gs, gs)
    ctx.restore()
    ctx.strokeStyle = g.valid ? 'rgba(250, 199, 117, 0.35)' : 'rgba(226, 75, 74, 0.35)'
    ctx.lineWidth = 4
    ctx.strokeRect(gx - 4, gy - 4, gs + 8, gs + 8)
  }

  // The explosion's drops, then its flash; a red edge grows while the heart is held.
  if (drops.length) {
    ctx.save()
    for (let i = drops.length - 1; i >= 0; i--) {
      const p = drops[i]!
      const t = (now - p.at) / 1000
      if (t < 0) continue
      if (t * 1000 > p.life || still()) {
        drops.splice(i, 1)
        continue
      }
      // They slow down as they fly (drag), then fade.
      const k = 1.6
      const dist = (1 - Math.exp(-k * t)) / k
      const fall = p.g ? 0.5 * p.g * t * t : 0
      const px = sx((p.ox ?? HEART.cx) + p.vx * dist), py = sy((p.oy ?? HEART.cy) + p.vy * dist + fall)
      ctx.globalAlpha = Math.max(0, 1 - (t * 1000) / p.life)
      ctx.fillStyle = p.color
      ctx.fillRect(Math.round(px), Math.round(py), p.size, p.size)
    }
    ctx.restore()
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!still() && boom && boomK < 0.6) {
    const k = boomK / 0.6
    const flash = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, Math.max(width, height))
    flash.addColorStop(0, `rgba(255, 240, 240, ${0.9 * (1 - k)})`)
    flash.addColorStop(0.25, `rgba(255, 80, 95, ${0.55 * (1 - k)})`)
    flash.addColorStop(1, `rgba(120, 10, 25, ${0.35 * (1 - k)})`)
    ctx.fillStyle = flash
    ctx.fillRect(0, 0, width, height)
  }
  if (joy) {
    const k = (now - joy.at) / JOY_MS
    if (k >= 1) joy = null
    else if (k >= 0 && !still()) {
      const jx = sx(joy.x), jy = sy(joy.y)
      const glow = ctx.createRadialGradient(jx, jy, 0, jx, jy, Math.max(width, height) * 0.8)
      const a = (1 - k) ** 2
      glow.addColorStop(0, `rgba(255, 250, 230, ${0.85 * a})`)
      glow.addColorStop(0.2, `rgba(255, 210, 122, ${0.45 * a})`)
      glow.addColorStop(1, 'rgba(255, 170, 60, 0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, width, height)
    }
  }
  if (!still() && heartHold && hk > 0.05) {
    const edge = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75)
    edge.addColorStop(0, 'rgba(160, 10, 30, 0)')
    edge.addColorStop(1, `rgba(160, 10, 30, ${0.45 * hk})`)
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, width, height)
  }

  // The game on top of everything, flashes included, so its words stay readable.
  drawSync(ctx, now, sx, sy)

  // Keep it alive while something moves; between beats, sleep until the next one.
  if (sleepTimer) {
    clearTimeout(sleepTimer)
    sleepTimer = null
  }
  if (flight || arrival) {
    requestDraw()
  } else if (still()) {
    if ((!calm() && fresh.size) || ceremony || zoneTip) sleepTimer = setTimeout(requestDraw, 1000)
  } else if (pulses.length || heartWaves.length || bloods.length || drops.length || boom || joy || heartHold || stir > 0 || fresh.size || ceremony || zoneTip || (heartVisible && dt < BEAT_SHOW)) {
    requestDraw()
  } else {
    sleepTimer = setTimeout(requestDraw, Math.max(16, lastBeat + pace * 1000 - now))
  }

  emit('view', { cx, cy, w: width / s, h: height / s })
}

function zoomAt(px: number, py: number, factor: number) {
  const before = toCell(px, py)
  s = clamp(s * factor, MIN_CELL_PX, MAX_CELL_PX)
  cx = before.fx - (px - width / 2) / s
  cy = before.fy - (py - height / 2) / s
  clampCenter()
  requestDraw()
}

function clampCenter() {
  cx = clamp(cx, -50, WALL_SIZE + 50)
  cy = clamp(cy, -50, WALL_SIZE + 50)
}

function zoomBy(factor: number) {
  zoomAt(width / 2, height / 2, factor)
}

function centerOn(x: number, y: number, cellPx?: number) {
  skipFlight()
  cx = x
  cy = y
  if (cellPx) s = clamp(cellPx, MIN_CELL_PX, MAX_CELL_PX)
  clampCenter()
  requestDraw()
}

/**
 * The flight to a frame (search, its link, "See it on the wall"): the view
 * closes in on the heart, the heart beats and sends a drop of blood along the
 * vessels to the frame; the view follows it, zooming out on long ways. Then
 * the arrival: a ring from the cell and, for a frame just bought, the photo
 * comes out of the light ("birth"); for a gift just opened, the lid flies off
 * the box ("unwrap"). Esc, Space, Enter, a tap or the wheel skip to the end.
 */
export type Finale = 'select' | 'birth' | 'unwrap'
interface Flight {
  id: number | null
  x: number; y: number; size: number
  finale: Finale
  route: Route
  t0: number
  /**
   * Phase ends, in ms from t0: the view reaches the heart, (a frame just
   * bought or unwrapped: a drop falls onto the heart,) the beat, the drop
   * arrives (the view at its widest), the view has closed in on the frame.
   */
  aEnd: number; fallEnd: number; beatEnd: number; bEnd: number; cEnd: number
  /** A drop of blood falls onto the heart first: a frame just bought or a gift just opened. */
  fall: boolean
  zoomToHeart: ReturnType<typeof smoothZoom>
  /** Cell size at the heart and at the frame. */
  sHeart: number; sEnd: number
  /** Close on the drop for the first stretch of the way; at the widest when it arrives, the whole way in view. */
  sClose: number; sPeak: number
  /** Where the view looks at its widest: the frame (the drop has just reached it). */
  mid: { x: number; y: number }
  /** Time share → share of the way, so the drop moves at an even pace on screen while the zoom changes. */
  pace: Float64Array
  /** From the widest view to the frame. */
  zoomToFrame: ReturnType<typeof smoothZoom>
  /** A purchase or a gift: the "beat in time" game at the end (see SYNC_*). */
  sync: SyncState | null
  /** Its view: the whole way, heart and frame both in sight. */
  syncView: { x: number; y: number; s: number }
  done: (arrived: boolean) => void
}
let flight: Flight | null = null
/** After the arrival: the lit way fades, the ring spreads, the finale plays. */
let arrival: { id: number | null; x: number; y: number; size: number; finale: Finale; route: Route; at: number } | null = null
const ARRIVE_MS = 1800
/**
 * Timing (owner, 09.12.2026: slower, so a visitor sees what happens). A frame
 * just bought or a gift just opened: ~14 s in all (20 s before 09.12 evening) — the view settles on the
 * heart, a drop falls onto it, an impulse runs through it, then the blood
 * leaves slowly and the view follows it. Search, Live, a link: 7-9 s (09.12: faster).
 * Any key, click or tap (a drag or a pinch on a phone) skips to the end.
 */
const FALL_MS = 1500
const IMPULSE_MS = 1050
const FINALE_MS = { select: 0, birth: 1000, unwrap: 1100 }
const BUY_TOTAL_MS = 14000
/** A purchase rests on the heart this long before the drop falls. */
const SETTLE_MS = 400
/** From the widest view (the whole way) in to the frame. */
const ZOOM_IN_MS = 2200
const BUY_ZOOM_IN_MS = 1550
/** The first part of the way the view stays close on the drop. */
const CLOSE_SHARE = 0.2
const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
/** Cell size at share p of the way: from the heart in close, held, then out to the widest. */
function wayScale(p: number, sHeart: number, sClose: number, sPeak: number) {
  if (p < CLOSE_SHARE) return Math.exp(Math.log(sHeart) + (Math.log(sClose) - Math.log(sHeart)) * smooth(p / (CLOSE_SHARE * 0.45)))
  return Math.exp(Math.log(sClose) + (Math.log(sPeak) - Math.log(sClose)) * smooth((p - CLOSE_SHARE) / (1 - CLOSE_SHARE)))
}
/** Share of the way covered at time share u of the travel (from the flight's pace table). */
function wayAt(f: { pace: Float64Array }, u: number) {
  const P = f.pace, N = P.length - 1
  u = clamp(u, 0, 1)
  let lo = 0, hi = N
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (P[m]! < u) lo = m
    else hi = m
  }
  const span = P[hi]! - P[lo]!
  return (lo + (span > 0 ? (u - P[lo]!) / span : 0)) / N
}
/** Speeds up gently, keeps an even pace for most of the way, slows gently: never a sudden rush. */
function cruise(t: number, edge = 0.18) {
  t = clamp(t, 0, 1)
  const v = 1 / (1 - edge) // the even pace that covers the way in time
  if (t < edge) return (v / (2 * edge)) * t * t
  if (t > 1 - edge) return 1 - (v / (2 * edge)) * (1 - t) ** 2
  return v * (t - edge / 2)
}

function flyTo(target: { id?: number | null; x: number; y: number; size: number }, finale: Finale = 'select'): Promise<boolean> {
  skipFlight(false)
  arrival = null
  const sEnd = clamp(Math.min(48, (Math.min(width, height) * 0.6) / target.size), MIN_CELL_PX, MAX_CELL_PX)
  const { x: tx, y: ty } = centerOf(target)
  // The flight answers the visitor's own action: it plays with the effects
  // off too. Only the system's "reduce motion" skips it.
  if (prefersStill || !width) {
    cx = tx; cy = ty; s = sEnd
    clampCenter()
    requestDraw()
    return Promise.resolve(true)
  }
  const route = routeTo(target.x, target.y, target.size)
  const sHeart = Math.min(heartFitPx(), sEnd)
  const zoomToHeart = smoothZoom({ x: cx, y: cy, w: width / s }, { x: HEART.cx, y: HEART.cy, w: width / sHeart })
  const fall = finale !== 'select'
  // To the heart: unhurried, longer from far away.
  const aEnd = fall ? clamp(1000 + zoomToHeart.S * 350, 1300, 2200) + SETTLE_MS : clamp(900 + zoomToHeart.S * 300, 1100, 1700)
  const fallEnd = fall ? aEnd + FALL_MS : aEnd
  const beatEnd = fall ? fallEnd + IMPULSE_MS : aEnd + 500
  // Along the vessels: a purchase fills the rest of its ~20 s; a search takes 8-11 s.
  const travel = !route.length ? 0 : fall
    ? Math.max(6000, BUY_TOTAL_MS - beatEnd - BUY_ZOOM_IN_MS)
    : clamp(3800 + route.length * 4, 4500, 6000)
  const bEnd = beatEnd + travel
  const cEnd = bEnd + (fall ? BUY_ZOOM_IN_MS : 1500)
  // The zoom along the way (owner, 09.12.2026): very close on the drop for the
  // first CLOSE_SHARE of the way, then widening steadily until, as the drop
  // reaches the cell, the whole way from the heart is in view; then in to the frame.
  const sClose = clamp(Math.max(sEnd, Math.min(width, height) / 12), MIN_CELL_PX, MAX_CELL_PX)
  let bx0 = Math.min(HEART.x, target.x), by0 = Math.min(HEART.y, target.y)
  let bx1 = Math.max(HEART.x + HEART.w, target.x + target.size), by1 = Math.max(HEART.y + HEART.h, target.y + target.size)
  for (let i = 0; i < route.points.length; i += 2) {
    bx0 = Math.min(bx0, route.points[i]!); bx1 = Math.max(bx1, route.points[i]!)
    by0 = Math.min(by0, route.points[i + 1]!); by1 = Math.max(by1, route.points[i + 1]!)
  }
  // The drop stays in the middle of the screen all the way (owner, 09.12.2026),
  // so at the widest the whole way must fit around the frame, not around its middle.
  const hx = Math.max(tx - bx0, bx1 - tx) + 3, hy = Math.max(ty - by0, by1 - ty) + 3
  // A purchase follows the drop close all the way (then the game shows the whole way).
  const sPeak = fall ? sClose : Math.min(sClose, clamp(Math.min((width * 0.45) / hx, (height * 0.42) / hy), MIN_CELL_PX, MAX_CELL_PX))
  // The game's view: heart and frame both in sight, room left below for the monitor.
  // Fit between the header (~70 px) and the monitor (with the dock below it on phones).
  const mon = syncMonitor()
  const topPx = 76, bottomPx = height - mon.my + mon.above + 16
  const availH = Math.max(120, height - topPx - bottomPx)
  const syncS = clamp(Math.min((width * 0.78) / (bx1 - bx0 + 8), (availH * 0.92) / (by1 - by0 + 8)), MIN_CELL_PX, MAX_CELL_PX)
  const areaMidY = topPx + availH / 2
  const syncView = { x: (bx0 + bx1) / 2, y: (by0 + by1) / 2 - (areaMidY - height / 2) / syncS, s: syncS }
  const mid = { x: tx, y: ty }
  const zoomToFrame = route.length
    ? smoothZoom({ x: tx, y: ty, w: width / sPeak }, { x: tx, y: ty, w: width / sEnd })
    : smoothZoom({ x: HEART.cx, y: HEART.cy, w: width / sHeart }, { x: tx, y: ty, w: width / sEnd })
  // Time spent on each bit of the way grows with the zoom there: the drop then
  // crosses the screen at an even pace, close up and far out alike.
  const N = 240
  const pace = new Float64Array(N + 1)
  for (let i = 1; i <= N; i++) pace[i] = pace[i - 1]! + wayScale(i / N, sHeart, sClose, sPeak)
  for (let i = 1; i <= N; i++) pace[i] = pace[i]! / pace[N]!
  return new Promise((resolve) => {
    flight = {
      id: target.id ?? null, x: target.x, y: target.y, size: target.size, finale, route,
      t0: performance.now(), aEnd, fallEnd, beatEnd, bEnd, cEnd, fall, zoomToHeart, sHeart, sEnd,
      sClose, sPeak, mid, pace, zoomToFrame, sync: null, syncView,
      done: resolve,
    }
    window.addEventListener('keydown', onFlightKey, true)
    window.addEventListener('pointerdown', onFlightPress, true)
    requestDraw()
  })
}

/** A click or a tap anywhere (the wall, a panel, the header) skips the flight. */
function onFlightPress() {
  if (!flight || performance.now() - flight.t0 < 250) return
  // In the game a tap is a beat, not a skip.
  if (flight.sync) {
    syncTap()
    return
  }
  skipFlight()
}

/**
 * "Beat in time" (owner's pick, 09.12.2026): after a purchase or a gift the drop
 * reaches the frame, the view widens to the whole way, and the frame is a
 * small sleeping heart. The big heart beats once a second; a monitor at the
 * bottom scrolls its ECG. A tap (anywhere) or Space when a peak is in the box
 * is a hit: the little heart wakes a bit and sends blood back to the heart,
 * which beats when it arrives. The third arrival closes the circle: one red
 * wave, confetti, the frame's number, then the view closes in on the frame.
 * Esc skips; with no hits the heart finishes by itself after SYNC_AUTO_MS.
 */
interface SyncState {
  at: number
  live: boolean
  liveAt: number
  beatAt: number
  nextBeat: number
  hits: number
  perfect: number
  back: { at: number; n: number; arrived?: boolean }[]
  cellBeat: number
  cellShake: number
  msg: { text: string; at: number; good: boolean } | null
  /** Hit and miss words flying up over the monitor, each at its own spot and tilt. */
  pops: { text: string; at: number; good: boolean; x: number; rot: number }[]
  doneAt: number
  zoomOut: ReturnType<typeof smoothZoom> | null
  zoomIn: ReturnType<typeof smoothZoom> | null
}
const SYNC_IN_MS = 1300
const SYNC_BEAT_MS = 1000
const SYNC_WINDOW_MS = 200
const SYNC_PERFECT_MS = 80
const SYNC_RETURN_MS = 1200
const SYNC_AUTO_MS = 20000
/** How long the congratulation stays up before the view closes in (owner: a little longer). */
const SYNC_HOLD_MS = 4200
const SYNC_OUT_MS = 1500
/**
 * The monitor at the bottom of the screen, its title above it in the pixel
 * font. Bigger on a desktop (owner, 09.12.2026), compact on a phone (above the dock).
 */
function syncMonitor() {
  const narrow = width < 720
  const mw = narrow ? Math.min(560, width - 32) : Math.min(860, width - 160)
  const mh = narrow ? 84 : 128
  const bottom = narrow ? 104 : 36
  const title = narrow ? 18 : 28
  return { narrow, mw, mh, mx: (width - mw) / 2, my: height - mh - bottom, title, above: title + 22 }
}
const syncLive = () => !!flight?.sync?.live && !flight.sync.doneAt

function ceremonyThump(k = 1) {
  const ac = ceremonyCtx()
  if (!ac) return
  const t = ac.currentTime + 0.01
  const f = lowpass(ac, ac.destination, 260)
  tone(ac, f, t, { f0: 62, f1: 40, g: 0.5 * k, att: 0.012, dec: 0.16, glide: 0.12 })
  noise(ac, f, t, { g: 0.18 * k, dec: 0.09, f0: 180, f1: 60 })
  tone(ac, f, t + 0.24, { f0: 70, f1: 48, g: 0.3 * k, att: 0.01, dec: 0.12, glide: 0.1 })
}
function syncChime(i: number) {
  const ac = ceremonyCtx()
  if (!ac) return
  const fr = [523.25, 659.25, 783.99][i] ?? 1046.5
  tone(ac, ac.destination, ac.currentTime + 0.01, { f0: fr, f1: fr, type: 'square', g: 0.05, att: 0.004, dec: 0.22, glide: 0.05 })
}

/** A tap or Space while the game is on: a hit if a beat of the big heart is near. */
function syncTap() {
  const sy = flight?.sync
  if (!sy || !sy.live || sy.doneAt || sy.hits >= 3) return
  const now = performance.now()
  // No spamming: after a miss taps rest a moment; one hit per beat.
  if (now - sy.cellShake < 350 || now - sy.cellBeat < 650) return
  const since = (((now - sy.beatAt) % SYNC_BEAT_MS) + SYNC_BEAT_MS) % SYNC_BEAT_MS
  const off = Math.min(since, SYNC_BEAT_MS - since)
  if (off <= SYNC_WINDOW_MS) {
    const perfect = off <= SYNC_PERFECT_MS
    sy.hits++
    if (perfect) sy.perfect++
    sy.cellBeat = now
    sy.back.push({ at: now, n: sy.hits })
    sy.msg = { text: perfect ? 'Perfect!' : 'Nice', at: now, good: true }
    sy.pops.push({ text: sy.msg.text, at: now, good: true, x: 0.12 + Math.random() * 0.76, rot: (Math.random() * 2 - 1) * 0.32 })
    syncChime(sy.hits - 1)
  } else {
    sy.cellShake = now
    sy.msg = { text: since < SYNC_BEAT_MS / 2 ? 'Late' : 'Early', at: now, good: false }
    sy.pops.push({ text: sy.msg.text, at: now, good: false, x: 0.12 + Math.random() * 0.76, rot: (Math.random() * 2 - 1) * 0.32 })
  }
  requestDraw()
}

/** The circle is closed (or the game skipped / timed out): the celebration from the frame. */
function finishSync(f: Flight, now: number) {
  const sy = f.sync!
  if (sy.doneAt) return
  sy.doneAt = now
  lastBeat = now
  celebrate(f, now)
}

/** The game's part of the flight: the view, the big heart's beats, blood coming back. */
function stepSync(f: Flight, now: number) {
  const sy = (f.sync ??= {
    at: now, live: false, liveAt: 0, beatAt: 0, nextBeat: 0, hits: 0, perfect: 0, back: [],
    cellBeat: -1e9, cellShake: -1e9, msg: null, pops: [], doneAt: 0,
    zoomOut: smoothZoom({ x: cx, y: cy, w: width / s }, { x: f.syncView.x, y: f.syncView.y, w: width / f.syncView.s }),
    zoomIn: null,
  })
  if (!sy.doneAt) {
    const k = (now - sy.at) / SYNC_IN_MS
    const v = sy.zoomOut!.at(cruise(Math.min(1, k), 0.35))
    cx = v.x; cy = v.y; s = width / v.w
    if (k >= 1 && !sy.live) {
      sy.live = true
      sy.liveAt = now
      sy.nextBeat = now + 500
    }
    if (sy.live && now >= sy.nextBeat) {
      sy.beatAt = sy.nextBeat
      sy.nextBeat += SYNC_BEAT_MS
      lastBeat = now
      ceremonyThump(0.7)
    }
    for (const b of sy.back) {
      if (b.arrived || now - b.at < SYNC_RETURN_MS) continue
      b.arrived = true
      lastBeat = now
      ceremonyThump(1)
      if (b.n === 3) finishSync(f, now)
    }
    if (sy.live && !sy.doneAt && now - sy.liveAt > SYNC_AUTO_MS && !sy.back.length) finishSync(f, now)
    return
  }
  // After the celebration: in to the frame, then the card.
  const k = (now - sy.doneAt - SYNC_HOLD_MS) / SYNC_OUT_MS
  if (k < 0) return
  if (!sy.zoomIn) {
    const c = centerOf(f)
    sy.zoomIn = smoothZoom({ x: cx, y: cy, w: width / s }, { x: c.x, y: c.y, w: width / f.sEnd })
  }
  if (k < 1) {
    const v = sy.zoomIn.at(cruise(k, 0.35))
    cx = v.x; cy = v.y; s = width / v.w
    return
  }
  flight = null
  window.removeEventListener('keydown', onFlightKey, true)
  window.removeEventListener('pointerdown', onFlightPress, true)
  const c = centerOf(f)
  cx = c.x; cy = c.y; s = f.sEnd
  f.done(true)
}

/** The game on screen: the sleeping little heart at the frame, blood coming back, the monitor, the number. */
function drawSync(ctx: CanvasRenderingContext2D, now: number, sx: (x: number) => number, sy0: (y: number) => number) {
  const f = flight
  const sy = f?.sync
  if (!f || !sy) return
  const route = f.route
  // Blood going back: the same blood, its head towards the heart.
  ctx.save()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  const bw = clamp(s * 0.2, 4, 10)
  for (const b of sy.back) {
    const k = (now - b.at) / SYNC_RETURN_MS
    if (k < 0 || k > 1) continue
    const head = route.length * (1 - k)
    const len = Math.max(7 * s, 64) / s
    for (const [share, rgb, a] of BLOOD) {
      const piece = routeUpTo(route, Math.min(route.length, head + len * share), head)
      if (piece.length < 4) continue
      ctx.beginPath()
      ctx.moveTo(sx(piece[0]!), sy0(piece[1]!))
      for (let i = 2; i < piece.length; i += 2) ctx.lineTo(sx(piece[i]!), sy0(piece[i + 1]!))
      ctx.strokeStyle = `rgba(${rgb}, ${a})`
      ctx.lineWidth = bw * (1 + 0.6 * (1 - share))
      ctx.stroke()
    }
  }
  ctx.restore()

  // The frame: a sleeping little heart until the circle closes, then the photo out of a flash.
  const c = centerOf(f)
  const fcx = sx(c.x), fcy = sy0(c.y)
  const cs = Math.max(f.size * s, width < 720 ? 44 : 72)
  ctx.save()
  if (!sy.doneAt) {
    const shake = Math.max(0, 1 - (now - sy.cellShake) / 300) * 5
    const wake = Math.max(0, 1 - (now - sy.cellBeat) / 400)
    ctx.fillStyle = 'rgba(40, 24, 30, 0.95)'
    ctx.fillRect(fcx - cs / 2, fcy - cs / 2, cs, cs)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.lineWidth = 2
    ctx.strokeRect(fcx - cs / 2, fcy - cs / 2, cs, cs)
    const life = sy.hits / 3
    const col = `rgb(${Math.round(110 + 120 * life)}, ${Math.round(100 - 50 * life)}, ${Math.round(108 - 50 * life)})`
    const px = (cs * 0.07) * (1 + 0.25 * wake)
    const ox = fcx + (Math.random() * 2 - 1) * shake
    ctx.fillStyle = col
    SYNC_HEART.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') ctx.fillRect(Math.round(ox + (i - 5.5) * px), Math.round(fcy + (j - 5) * px), Math.ceil(px), Math.ceil(px))
    })
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < sy.hits ? '#FF5A6E' : 'rgba(255, 255, 255, 0.22)'
      const d = cs >= 72 ? 11 : 7
      ctx.fillRect(Math.round(fcx - d * 2.1 + i * d * 1.5), Math.round(fcy + cs / 2 + 8), d, d)
    }
  } else {
    const k = (now - sy.doneAt) / 500
    if (k < 1) {
      ctx.fillStyle = `rgba(255, 245, 230, ${1 - k})`
      ctx.fillRect(fcx - cs / 2 - 8, fcy - cs / 2 - 8, cs + 16, cs + 16)
    }
  }
  ctx.restore()

  // Screen space from here: the monitor, the words.
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const { narrow, mw, mh, mx, my, title: titlePx } = syncMonitor()
  if (!sy.doneAt) {
    // In the site's colours (owner, 09.12.2026): a widget panel (--panel, --line), the trace in --accent.
    ctx.fillStyle = 'rgba(24, 14, 18, 0.86)'
    ctx.fillRect(mx, my, mw, mh)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
    ctx.lineWidth = 2
    ctx.strokeRect(mx, my, mw, mh)
    const tx = mx + mw * 0.2, pxPerMs = narrow ? 0.26 : 0.4, base = my + mh * 0.62, amp = mh / 84
    ctx.strokeStyle = sy.live ? 'rgba(238, 106, 85, 0.55)' : 'rgba(255, 255, 255, 0.12)'
    ctx.strokeRect(tx - SYNC_WINDOW_MS * pxPerMs, my + 8, 2 * SYNC_WINDOW_MS * pxPerMs, mh - 16)
    ctx.beginPath()
    ctx.strokeStyle = sy.live ? '#CF312A' : 'rgba(207, 49, 42, 0.4)'
    ctx.lineWidth = narrow ? 2.5 : 3.5
    for (let x = mx + 2; x <= mx + mw - 2; x += 2) {
      let y = base
      if (sy.live) {
        const tm = now + (x - tx) / pxPerMs
        const ph = (((tm - sy.beatAt) % SYNC_BEAT_MS) + SYNC_BEAT_MS) % SYNC_BEAT_MS
        if (ph < 30) y -= ph * 1.3 * amp
        else if (ph < 60) y -= ((60 - ph) * 1.3 - (ph - 30) * 0.35) * amp
        else if (ph < 90) y += 7 * amp * Math.sin(((ph - 60) / 30) * Math.PI)
      }
      if (x === mx + 2) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    // The title above the monitor, big, in the pixel font; no plate (owner), a dark outline keeps it readable.
    const label = !sy.live ? 'Your heart is waking…' : sy.hits >= 3 ? 'Blood returns to the heart…' : `Tap in time with the heart · ${sy.hits} of 3`
    ctx.font = PIXEL_FONT.replace('14px', `${titlePx}px`)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(12, 6, 9, 0.9)'
    ctx.lineWidth = 6
    ctx.strokeText(label, width / 2, my - 12)
    ctx.fillStyle = '#F6ECEE'
    ctx.fillText(label, width / 2, my - 12)
    if (sy.live && now - sy.liveAt > 6000 && sy.hits === 0) {
      ctx.fillStyle = '#A3919A'
      ctx.font = `500 ${narrow ? 12 : 14}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.fillText('Tap anywhere or press Space when a peak is in the box', tx + SYNC_WINDOW_MS * pxPerMs + 16, my + 24)
    }
  }
  // Hit or miss: the word pops out above the monitor at a random spot and tilt,
  // flies up and fades (owner, 09.12.2026). Big enough to read at a glance.
  for (let i = sy.pops.length - 1; i >= 0; i--) {
    const p = sy.pops[i]!
    const k = (now - p.at) / 1000
    if (k > 1) {
      sy.pops.splice(i, 1)
      continue
    }
    const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : 1.15 - Math.min(0.15, (k - 0.12) * 0.4)
    const rise = (1 - (1 - k) ** 2) * (narrow ? 50 : 80)
    const px0 = mx + mw * p.x, py0 = my - titlePx - (narrow ? 28 : 40) - rise
    ctx.save()
    ctx.translate(px0, py0)
    ctx.rotate(p.rot)
    ctx.scale(pop, pop)
    ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4
    ctx.font = PIXEL_FONT.replace('14px', `${narrow ? 30 : 48}px`)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(12, 6, 9, 0.9)'
    ctx.lineWidth = 7
    ctx.strokeText(p.text, 0, 0)
    ctx.fillStyle = p.good ? '#EE6A55' : '#A3919A'
    ctx.fillText(p.text, 0, 0)
    ctx.restore()
  }
  if (sy.doneAt) {
    // The number of this heartbeat, big, for a moment.
    const k = (now - sy.doneAt - 450) / (SYNC_HOLD_MS - 200)
    const num = f.id !== null ? props.frames.find((x) => x.id === f.id)?.number ?? null : null
    if (k > 0 && k < 1 && num !== null) {
      const a = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1
      ctx.globalAlpha = a
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      const title = `Heartbeat #${num.toLocaleString('en-US')}`
      const line = sy.perfect === 3 ? 'Perfect sync · you are part of the heart now' : 'You are part of the heart now'
      // A dark plate behind the words, so the flash and the wall never wash them out.
      ctx.font = PIXEL_FONT.replace('14px', `${narrow ? 28 : 40}px`)
      const pw = Math.min(width - 16, Math.max(ctx.measureText(title).width, narrow ? 300 : 340) + 48)
      // Solid (owner: not see-through), like a widget card: --paper with a --line rim.
      const ph = narrow ? 76 : 92, py = height * 0.2 - (narrow ? 40 : 52)
      // Pixel-stepped corners (owner: a strong pixel rounding): a staircase, not an arc.
      pixelPlate(ctx, Math.round(width / 2 - pw / 2), Math.round(py), Math.round(pw), ph, narrow ? 3 : 4)
      ctx.fillStyle = '#1A1014'
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = '#FFE9A8'
      ctx.fillText(title, width / 2, height * 0.2)
      ctx.fillStyle = '#F3E9EA'
      ctx.font = `500 ${narrow ? 13 : 16}px Inter, system-ui, sans-serif`
      ctx.fillText(line, width / 2, height * 0.2 + 28)
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
}
/** Corner staircase of the pixel plate, in pixel units: how far each row from the edge is inset. */
const PLATE_CORNER = [5, 3, 2, 1, 1]

/** Path of a rectangle whose corners are a pixel staircase (PLATE_CORNER) of `u` px pixels. */
function pixelPlate(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, u: number) {
  const steps = PLATE_CORNER.length
  const inset = (j: number) => PLATE_CORNER[j]! * u
  c.beginPath()
  c.moveTo(x + inset(0), y)
  for (let j = 0; j < steps; j++) { const d = inset(j); c.lineTo(x + w - d, y + j * u); c.lineTo(x + w - d, y + (j + 1) * u) }
  for (let j = steps - 1; j >= 0; j--) { const d = inset(j); c.lineTo(x + w - d, y + h - (j + 1) * u); c.lineTo(x + w - d, y + h - j * u) }
  for (let j = 0; j < steps; j++) { const d = inset(j); c.lineTo(x + d, y + h - j * u); c.lineTo(x + d, y + h - (j + 1) * u) }
  for (let j = steps - 1; j >= 0; j--) { const d = inset(j); c.lineTo(x + d, y + (j + 1) * u); c.lineTo(x + d, y + j * u) }
  c.closePath()
}
const SYNC_HEART = ['..##...##..', '.####.####.', '###########', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....']

/** The visitor's own frame has arrived: the celebration from its center, and the fanfare. */
function celebrate(f: { x: number; y: number; size: number }, now: number) {
  fanfare()
  if (!still()) celebrateAt(f.x + f.size / 2, f.y + f.size / 2, now + 250)
}

/** Ends the flight now: the view jumps to the frame. `arrived` false: a new flight replaces it. */
function skipFlight(arrived = true) {
  const f = flight
  if (!f) return
  flight = null
  window.removeEventListener('keydown', onFlightKey, true)
  window.removeEventListener('pointerdown', onFlightPress, true)
  if (arrived) {
    const c = centerOf(f)
    cx = c.x; cy = c.y; s = f.sEnd
    clampCenter()
  }
  arrival = null
  if (arrived && f.finale !== 'select' && !f.sync?.doneAt) celebrate(f, performance.now())
  requestDraw()
  f.done(arrived)
}

function onFlightKey(e: KeyboardEvent) {
  if (!flight) return
  // The Enter that started a search flight reaches here too: let it pass.
  if (performance.now() - flight.t0 < 150) return
  // Any key skips; typing in a field only with Esc or Enter.
  const el = e.target as HTMLElement | null
  const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
  if (typing && e.key !== 'Escape' && e.key !== 'Enter') return
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
    e.preventDefault()
    e.stopPropagation()
  }
  // In the game Space and Enter are a beat; Esc skips it; other keys do nothing.
  if (flight.sync) {
    if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') syncTap()
    else if (e.key === 'Escape') skipFlight()
    return
  }
  skipFlight()
}

/** Moves the view along the flight; true while the flight goes on. */
function stepFlight(now: number) {
  const f = flight
  if (!f) return
  const t = now - f.t0
  if (t < f.aEnd) {
    // A purchase rests on the heart a moment before the drop falls.
    const settle = f.fall ? f.aEnd - SETTLE_MS : f.aEnd
    const v = f.zoomToHeart.at(cruise(Math.min(1, t / settle), 0.35))
    cx = v.x; cy = v.y; s = width / v.w
  } else if (t < f.beatEnd) {
    cx = HEART.cx; cy = HEART.cy; s = f.sHeart
    // The heart beats as the view arrives, or when the drop lands on it.
    if (t >= f.fallEnd && lastBeat < f.t0 + f.fallEnd - 1) {
      lastBeat = f.t0 + f.fallEnd
      if (f.fall) dropSound()
    }
  } else if (t < f.bEnd) {
    const p = wayAt(f, cruise((t - f.beatEnd) / (f.bEnd - f.beatEnd)))
    s = wayScale(p, f.sHeart, f.sClose, f.sPeak)
    // The view keeps the drop in the middle of the screen, smoothed a little
    // over the stair steps of the vessels (in screen px, so far out too).
    const l = p * f.route.length
    const span = (60 / s) * Math.min(1, p * 8, (1 - p) * 8)
    let ax = 0, ay = 0
    for (let k = -4; k <= 4; k++) {
      const q = pointAt(f.route, l + (span * k) / 4)
      ax += q.x; ay += q.y
    }
    cx = ax / 9
    cy = ay / 9
  } else if (f.fall) {
    // A purchase or a gift: the "beat in time" game, then in to the frame.
    stepSync(f, now)
    return
  } else if (t < f.cEnd) {
    // The drop has arrived; the view, at its widest, closes in on the frame.
    const v = f.zoomToFrame.at(cruise((t - f.bEnd) / (f.cEnd - f.bEnd), 0.35))
    cx = v.x; cy = v.y; s = width / v.w
  } else {
    flight = null
    window.removeEventListener('keydown', onFlightKey, true)
    window.removeEventListener('pointerdown', onFlightPress, true)
    const c = centerOf(f)
    cx = c.x; cy = c.y; s = f.sEnd
    arrival = { id: f.id, x: f.x, y: f.y, size: f.size, finale: f.finale, route: f.route, at: now }
    if (f.finale !== 'select') celebrate(f, now)
    // A plain arrival opens the card at once; a birth or an unwrap after it plays.
    if (f.finale === 'select') f.done(true)
    else setTimeout(() => f.done(true), FINALE_MS[f.finale])
  }
  clampCenter()
}

/** How the flight's frame shows now: hidden before a birth, still wrapped before an unwrap. */
function finaleState(id: number, now: number): { hide?: boolean; box?: boolean; k?: number; kind?: Finale } | null {
  if (flight && flight.id === id) {
    if (flight.sync?.doneAt) {
      const k = (now - flight.sync.doneAt) / 700
      return k < 1 ? { k: Math.max(0, k), kind: 'birth' } : null
    }
    if (flight.finale === 'birth') return { hide: true }
    if (flight.finale === 'unwrap') return { box: true }
    return null
  }
  if (arrival && arrival.id === id && arrival.finale !== 'select') {
    const k = (now - arrival.at) / FINALE_MS[arrival.finale]
    if (k < 1) return { k: Math.max(0, k), kind: arrival.finale }
  }
  return null
}

/** The drop, the way it lit, the ring of the arrival and the finale on top of the frame. */
function drawFlight(ctx: CanvasRenderingContext2D, now: number, sx: (x: number) => number, sy: (y: number) => number) {
  const f = flight
  const a = arrival
  if (!f && !a) return
  const route = f ? f.route : a!.route
  let l = 0, fade = 1, dropR = 0
  if (f) {
    const t = now - f.t0
    if (t >= f.beatEnd) l = wayAt(f, cruise(Math.min(1, (t - f.beatEnd) / Math.max(1, f.bEnd - f.beatEnd)))) * route.length
    // The drop swells out of the heart on its beat (after a falling drop's impulse).
    const swell = f.fall ? f.fallEnd + (f.beatEnd - f.fallEnd) * 0.45 : f.aEnd
    dropR = t < swell ? 0 : Math.min(1, (t - swell) / (f.beatEnd - swell))
  } else {
    l = route.length
    fade = 1 - (now - a!.at) / ARRIVE_MS
    if (fade <= 0) {
      arrival = null
      return
    }
  }
  const w = clamp(s * 0.12, 3, 6)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (l > 0) {
    const way = routeUpTo(route, l)
    ctx.beginPath()
    ctx.moveTo(sx(way[0]!), sy(way[1]!))
    for (let i = 2; i < way.length; i += 2) ctx.lineTo(sx(way[i]!), sy(way[i + 1]!))
    // The way the blood has come: a deep red line, darker than the blood itself.
    ctx.shadowColor = 'rgba(200, 30, 50, 0.6)'
    ctx.shadowBlur = 8
    ctx.strokeStyle = `rgba(185, 28, 44, ${0.85 * fade})`
    ctx.lineWidth = w
    ctx.stroke()
    ctx.shadowBlur = 0
  }
  // The drop: the same blood that runs from the heart when it is tapped,
  // burgundy at the tail to scarlet at the head (owner, 09.12.2026), swelling
  // out of the heart on its beat.
  // (During the game the drop has become the little heart at the frame.)
  if (f && dropR > 0 && !f.sync) {
    const len = Math.max(7 * s, 64) * (0.35 + 0.65 * dropR)
    const bw = clamp(s * 0.2, 4, 10)
    ctx.lineCap = 'butt'
    for (const [share, rgb, a] of BLOOD) {
      const piece = routeUpTo(route, l, Math.max(0, l - (len * share) / s))
      if (piece.length < 4) continue
      ctx.beginPath()
      ctx.moveTo(sx(piece[0]!), sy(piece[1]!))
      for (let i = 2; i < piece.length; i += 2) ctx.lineTo(sx(piece[i]!), sy(piece[i + 1]!))
      ctx.strokeStyle = `rgba(${rgb}, ${a})`
      ctx.lineWidth = bw * (1 + 0.6 * (1 - share))
      ctx.stroke()
    }
    // At the very start it is still a bead at the heart's edge.
    if (l < 0.5) {
      const p = pointAt(route, 0)
      ctx.fillStyle = 'rgb(245, 62, 62)'
      const r = bw * 0.8 * dropR
      ctx.fillRect(sx(p.x) - r, sy(p.y) - r, 2 * r, 2 * r)
    }
  }
  ctx.restore()

  if (!a) return
  const age = (now - a.at) / 1000
  const size = Math.max(a.size * s, 4)
  const px = sx(a.x), py = sy(a.y), fcx = px + size / 2, fcy = py + size / 2
  ctx.save()
  // The ring of the arrival, and a bright rim that fades.
  if (age < 1.2) {
    const k = age / 1.2
    ctx.beginPath()
    ctx.arc(fcx, fcy, size / 2 + k * 160, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 120, 140, ${0.8 * (1 - k)})`
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
  ctx.shadowBlur = 16
  ctx.strokeStyle = `rgba(255, 226, 220, ${fade})`
  ctx.lineWidth = 2.5
  roundRectPath(ctx, px - 2, py - 2, size + 4, size + 4, 0)
  ctx.stroke()
  ctx.restore()

  const k = (now - a.at) / (FINALE_MS[a.finale] || 1)
  if (a.finale === 'birth' && k < 1) {
    // Light that the photo comes out of.
    ctx.save()
    ctx.globalAlpha = 1 - k
    ctx.shadowColor = 'rgba(255, 230, 200, 1)'
    ctx.shadowBlur = 30 * (1 - k)
    ctx.fillStyle = '#FFF4E6'
    const g = size * (1 - 0.4 * k)
    roundRectPath(ctx, fcx - g / 2, fcy - g / 2, g, g, 0)
    ctx.fill()
    ctx.restore()
  } else if (a.finale === 'unwrap' && k < 1) {
    // The lid flies up and away, turning, and the photo shows under it.
    const e = 1 - (1 - k) ** 2
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - k * 1.2)
    ctx.translate(fcx + e * size * 0.25, fcy - e * size * 1.1)
    ctx.rotate(e * 0.6)
    const g = size * (1 + 0.25 * e)
    drawGiftBox(ctx, -g / 2, -g / 2, g, Math.min(3, g / 8))
    ctx.restore()
    // Gold sparks from the box.
    ctx.save()
    ctx.fillStyle = GIFT_RIBBON
    ctx.globalAlpha = 1 - k
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3
      const r = size * 0.4 + e * (40 + (i % 3) * 18)
      ctx.beginPath()
      ctx.arc(fcx + Math.cos(ang) * r, fcy + Math.sin(ang) * r, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

/** Zoom out (or in) so a whole zone fits on screen, centered on the heart. */
function fitZone(id: number) {
  const z = ZONES.find((q) => q.id === id)
  if (!z) return
  const size = z.max - z.min + 1
  centerOn(HEART.cx, HEART.cy, (Math.min(width, height) * 0.9) / size)
}

/** Cell size at which the whole heart sits comfortably on screen. */
function heartFitPx() {
  return clamp(Math.min((width * 0.5) / HEART.w, (height * 0.62) / HEART.h), MIN_CELL_PX, 32)
}

function centerOnHeart() {
  centerOn(HEART.cx, HEART.cy, heartFitPx())
}

/** Shows a box of cells (a community) whole, in the middle of the screen. */
function fitBox(bx0: number, by0: number, bx1: number, by1: number) {
  const w = bx1 - bx0 + 1, h = by1 - by0 + 1
  centerOn(bx0 + w / 2, by0 + h / 2, clamp(Math.min((width * 0.45) / w, (height * 0.45) / h), MIN_CELL_PX, 48))
}

/**
 * The community a far-out tap meant: the one under it, or the nearest within
 * a few screen pixels (cells are tiny there). Null when there is none.
 */
function communityNear(fx: number, fy: number): number | null {
  const r = Math.min(12, Math.ceil(10 / s))
  let best: number | null = null
  let bestD = Infinity
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      const x = Math.floor(fx) + dx, y = Math.floor(fy) + dy
      const id = props.frameAt(x, y)?.community
      if (!id) continue
      const d = Math.hypot(x + 0.5 - fx, y + 0.5 - fy)
      if (d < bestD) { bestD = d; best = id }
    }
  }
  return best
}

defineExpose({ zoomBy, centerOn, centerOnHeart, fitZone, fitBox, flyTo })

// Pointer input: one pointer pans, two pinch-zoom, a short tap selects.
const pointers = new Map<number, { x: number; y: number }>()
let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
let pinch: { dist: number; s: number; fx: number; fy: number } | null = null

function localPos(e: PointerEvent | WheelEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function startPinch() {
  const [a, b] = [...pointers.values()]
  if (!a || !b) return
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const cell = toCell(mid.x, mid.y)
  pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, s, fx: cell.fx, fy: cell.fy }
}

function onPointerDown(e: PointerEvent) {
  // The game takes taps on the wall (through onFlightPress): no drag, no skip.
  if (flight?.sync) return
  skipFlight()
  wakeAudio()
  try {
    canvas.value!.setPointerCapture(e.pointerId)
  } catch {
    // Not a live pointer (e.g. a synthetic event): carry on without capture.
  }
  const p = localPos(e)
  pointers.set(e.pointerId, p)
  if (pointers.size === 1) {
    drag = { x: p.x, y: p.y, cx, cy, moved: false }
    const { fx, fy } = toCell(p.x, p.y)
    holdSpent = false
    if (!props.placing && isHeartArea(Math.floor(fx), Math.floor(fy))) {
      startHold()
      requestDraw()
    } else {
      endHold()
    }
  } else if (pointers.size === 2) {
    if (drag) drag.moved = true
    endHold()
    startPinch()
  }
}

function onPointerMove(e: PointerEvent) {
  const p = localPos(e)
  if (!pointers.has(e.pointerId)) {
    // Hover with no button pressed.
    const { fx, fy } = toCell(p.x, p.y)
    if (props.placing) {
      emit('hover', topLeftFor(fx, fy))
    } else if (canvas.value) {
      const x = Math.floor(fx), y = Math.floor(fy)
      canvas.value.style.cursor = props.frameAt(x, y) || isHeartArea(x, y) ? 'pointer' : 'grab'
      updateHover(p, x, y)
    }
    return
  }
  pointers.set(e.pointerId, p)
  if (pointers.size >= 2 && pinch) {
    const [a, b] = [...pointers.values()]
    const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1
    const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }
    s = clamp(pinch.s * (dist / pinch.dist), MIN_CELL_PX, MAX_CELL_PX)
    cx = pinch.fx - (mid.x - width / 2) / s
    cy = pinch.fy - (mid.y - height / 2) / s
    clampCenter()
    requestDraw()
    return
  }
  if (drag) {
    const dx = p.x - drag.x, dy = p.y - drag.y
    if (heartHold && !drag.moved) {
      // Holding the heart: the pointer may wander anywhere over it (its glow
      // too). Only leaving the heart turns the press into a drag of the wall.
      const { fx, fy } = toCell(p.x, p.y)
      if (isHeartArea(Math.floor(fx), Math.floor(fy))) return
      endHold()
      drag.moved = true
    }
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true
    if (drag.moved) {
      cx = drag.cx - dx / s
      cy = drag.cy - dy / s
      clampCenter()
      if (canvas.value) canvas.value.style.cursor = 'grabbing'
      requestDraw()
    }
  }
}

function onPointerUp(e: PointerEvent) {
  const p = localPos(e)
  const wasTap = pointers.size === 1 && drag && !drag.moved
  pointers.delete(e.pointerId)
  // The heart, tapped: one beat and a wave (no second beat if it is already
  // mid-beat from the pointer arriving). Let go after a hold: a wave as strong
  // as the hold was long (the explosion comes by itself, see startHold). A hold
  // is play, so the heart's card stays closed.
  const held = wasTap && heartHold ? performance.now() - heartHold.at : -1
  const spent = holdSpent
  endHold()
  holdSpent = false
  if (spent) {
    if (pointers.size === 0) {
      drag = null
      pinch = null
      if (canvas.value) canvas.value.style.cursor = 'pointer'
    }
    return
  }
  if (held >= 0) {
    const now = performance.now()
    const k = held < HOLD_MS ? 0 : clamp(held / EPIC_MS, 0, 1)
    heartVoice(VOICE.tap + 0.4 * k, 'tap')
    if (!still()) {
      if (now - lastBeat > 450) lastBeat = now
      sendBlood(now, 1 + k)
      heartWaves.push({ at: now, speed: 700 + 300 * k, max: 1600 + 1200 * k, a: 0.5 + 0.25 * k, w: 8 + 6 * k, rgb: '255, 110, 125' })
    }
    requestDraw()
    if (held >= HOLD_MS) {
      if (pointers.size === 0) {
        drag = null
        pinch = null
        if (canvas.value) canvas.value.style.cursor = 'pointer'
      }
      return
    }
  }
  if (wasTap) {
    const { fx, fy } = toCell(p.x, p.y)
    if (props.placing) {
      emit('pick', topLeftFor(fx, fy))
    } else if (s < COMMUNITY_PICK_PX && props.communities.length && communityNear(fx, fy) !== null) {
      // Far out, no faces to see: a tap on a community picks all of it.
      emit('community', communityNear(fx, fy)!)
    } else {
      const cell = { x: Math.floor(fx), y: Math.floor(fy) }
      const onHeart = isHeartArea(cell.x, cell.y)
      // The glow belongs to the heart: a tap on it opens the heart (or its owner).
      const frame = props.frameAt(cell.x, cell.y) ?? (onHeart ? props.frameAt(HEART_CELL0.x, HEART_CELL0.y) : null)
      const inWall = cell.x >= 0 && cell.y >= 0 && cell.x < WALL_SIZE && cell.y < WALL_SIZE
      if (!frame && onHeart) emit('heart')
      else emit('select', frame)
      if (!frame && inWall && !onHeart) emit('empty', cell)
      if (!frame && e.pointerType !== 'mouse') {
        const z = zoneOfCell(cell.x, cell.y)
        zoneTip = inWall && !onHeart && props.closed.some((c) => c.id === z.id)
          ? { id: z.id, x: p.x, y: p.y, until: performance.now() + 4000 }
          : null
        requestDraw()
      }
    }
  }
  if (pointers.size === 1) {
    // Pinch ended with one finger still down: keep panning from here.
    const [rest] = [...pointers.values()]
    drag = { x: rest!.x, y: rest!.y, cx, cy, moved: true }
    pinch = null
  } else if (pointers.size === 0) {
    drag = null
    pinch = null
    if (canvas.value) canvas.value.style.cursor = props.placing ? 'crosshair' : 'grab'
  }
}

/** Hover on a desktop: the heart shows its labels, a closed ring its label. */
function updateHover(p: { x: number; y: number }, x: number, y: number) {
  const onHeart = isHeartArea(x, y)
  const inWall = x >= 0 && y >= 0 && x < WALL_SIZE && y < WALL_SIZE
  const zone = inWall && !onHeart && !props.frameAt(x, y) ? zoneOfCell(x, y) : null
  const closedId = zone && props.closed.some((c) => c.id === zone.id) ? zone.id : null
  const before = `${heartHover}|${zoneTip?.id ?? ''}`
  // The heart notices the visitor at once: a beat as the pointer arrives.
  if (onHeart && !heartHover && !heartHold && !still() && performance.now() - lastBeat > 450) {
    heartHover = true
    beatNow(performance.now())
  }
  heartHover = onHeart
  zoneTip = closedId ? { id: closedId, x: p.x, y: p.y, until: Infinity } : null
  pointerAt = p
  if (closedId || before !== `${heartHover}|${zoneTip?.id ?? ''}`) requestDraw()
}

function onPointerLeave() {
  if (pointerAt) {
    pointerAt = null
    heartHover = false
    zoneTip = null
    requestDraw()
  }
  if (props.placing && pointers.size === 0) emit('hover', null)
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  skipFlight()
  const p = localPos(e)
  if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)))
  } else {
    cx += e.deltaX / s
    clampCenter()
    requestDraw()
  }
}

function onKey(e: KeyboardEvent) {
  if (flight) {
    skipFlight()
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') return
  }
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (step) {
    e.preventDefault()
    if (props.placing) {
      emit('nudge', { dx: step[0]!, dy: step[1]! })
    } else {
      cx += (step[0]! * 80) / s
      cy += (step[1]! * 80) / s
      clampCenter()
      requestDraw()
    }
  } else if (e.key === '+' || e.key === '=') {
    zoomBy(1.25)
  } else if (e.key === '-') {
    zoomBy(0.8)
  }
}

let observer: ResizeObserver | null = null

function resize() {
  const el = wrap.value, c = canvas.value
  if (!el || !c) return
  const r = el.getBoundingClientRect()
  width = r.width
  height = r.height
  dpr = window.devicePixelRatio || 1
  c.width = Math.round(width * dpr)
  c.height = Math.round(height * dpr)
  c.style.width = `${width}px`
  c.style.height = `${height}px`
  // The wall's front page opens with the whole heart on screen.
  if (props.fitHeart && !fitted && width && height) {
    fitted = true
    s = heartFitPx()
    clampCenter()
  }
  draw()
}
let fitted = false

onMounted(() => {
  // The canvas only draws Doto once the browser has it: ask for it now.
  document.fonts?.load(PIXEL_FONT).catch(() => {})
  recount = setInterval(countPurchases, 60_000)
  observer = new ResizeObserver(resize)
  if (wrap.value) observer.observe(wrap.value)
  canvas.value?.addEventListener('wheel', onWheel, { passive: false })
  resize()
  // Webfonts arrive after the first paint; redraw so initials use them.
  document.fonts?.ready.then(() => requestDraw())
  // Build the vessel network ahead of the first flight (a few dozen ms).
  setTimeout(() => routeTo(0, 0), 1500)
})

onBeforeUnmount(() => {
  if (recount) clearInterval(recount)
  if (sleepTimer) clearTimeout(sleepTimer)
  endHold()
  skipFlight(false)
  observer?.disconnect()
  canvas.value?.removeEventListener('wheel', onWheel)
})

// New frames (from the live feed) start a pulse from the heart and stay lit
// for a while. Frames already on the wall when it loads do not.
const { status: wallStatus } = useWall()
const known = new Set<number>()
let primed = false
function prime() {
  known.clear()
  for (const f of props.frames) known.add(f.id)
  primed = true
}
watch(wallStatus, (st) => {
  if (st === 'ready') prime()
  else primed = false
}, { immediate: true })
watch(() => props.frames, (list) => {
  if (!primed || wallStatus.value !== 'ready') return
  const now = performance.now()
  // Read storage too: a frame bought in another tab is yours before this tab hears of it.
  const mineSet = new Set([...props.mine, ...readMine()])
  // Queue after pulses still waiting, so a busy minute plays out one by one.
  const incoming = list.filter((f) => !known.has(f.id) && f.number !== null && !mineSet.has(f.id)).length
  // A rush plays faster, so it all fits in about 10 seconds.
  const gap = incoming > 10 ? Math.max(150, 10_000 / incoming) : PULSE_GAP_MS
  let at = Math.max(now, ...pulses.map((p) => p.at + gap))
  let added = false
  for (const f of list) {
    if (known.has(f.id)) continue
    known.add(f.id)
    // Only other people's frames pulse; yours get their own ceremony.
    if (f.number === null || mineSet.has(f.id)) continue
    fresh.set(f.id, at)
    if (!still()) {
      pulses.push({ x: f.x + f.size / 2, y: f.y + f.size / 2, at })
      beatQueue.push(at)
    }
    at += gap
    added = true
  }
  if (added) requestDraw()
})

// The pace follows purchases in the last hour; recount as frames arrive and
// once a minute, as old purchases drop out of the hour.
watch(() => props.frames, () => {
  countPurchases()
  requestDraw()
}, { immediate: true })
let recount: ReturnType<typeof setInterval> | null = null

watch(() => [props.celebrate, props.frames] as const, ([id]) => {
  if (!id || ceremony?.id === id || !props.frames.some((f) => f.id === id)) return
  ceremony = { id, at: performance.now() }
  // The heart answers with a beat of its own.
  if (!still()) lastBeat = performance.now() + 300
  requestDraw()
}, { immediate: true })

// The sound switched on (a click, so audio may start): one soft beat says hello.
watch(() => props.sound, (on) => {
  if (!on) return
  wakeAudio()
  lastVoiceAt = -Infinity
  heartVoice(VOICE.hover, 'tap')
})

// Effects off: waves already on their way are dropped, not paused.
watch(() => props.effects, (on) => {
  if (!on) {
    pulses.length = 0
    beatQueue.length = 0
    heartWaves.length = 0
    bloods.length = 0
    drops.length = 0
    boom = null
  }
  requestDraw()
})

watch(
  () => [props.selectedId, props.placing, props.mine, props.heartActive, props.highlightZone, props.frames, props.showZones, props.closed, props.spotlight, props.suggest,
    props.communities, props.communityId,
    props.ghost?.x, props.ghost?.y, props.ghost?.size, props.ghost?.valid],
  requestDraw,
)
</script>

<template>
  <div ref="wrap" class="wall">
    <canvas
      ref="canvas"
      class="wall__canvas"
      :class="{ 'wall__canvas--placing': placing }"
      tabindex="0"
      role="application"
      aria-label="The wall. Drag to move, scroll or pinch to zoom, arrow keys to pan."
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerLeave"
      @contextmenu.prevent
      @keydown="onKey"
    />
  </div>
</template>

<style scoped>
.wall {
  position: relative;
  background: #07050A;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
}
.wall__canvas {
  display: block;
  cursor: grab;
  outline: none;
}
.wall__canvas:focus-visible {
  box-shadow: inset 0 0 0 2px #FF5A6E;
}
.wall__canvas--placing {
  cursor: crosshair;
}
</style>
