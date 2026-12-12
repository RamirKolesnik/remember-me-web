<script setup lang="ts">
import { cellsOf, HEART, isHeart, isHeartArea, WALL_SIZE, ZONES, zoneOfCell } from '~/shared/wall'
import { pointAt, routeTo, routeUpTo, smoothZoom, type Route } from '~/shared/flight'
import { beatStep, purchasesLastHour } from '~/shared/heartbeat'
import { readMine } from '~/shared/mine'
import type { WallFrame } from '~/composables/useWall'
import type { CommunityShape } from '~/composables/useCommunities'
import { blast, ceremonyBeat, chime, fanfareNotes, plip, stethoscope } from '~/canvas/sound'
import { beatShape, clamp, cruise, smooth, wayAt, wayScale } from '~/canvas/motion'
import { BLOOD, COLORS, drawCongrats, drawGiftBox, drawSleepingHeart, GIFT_RIBBON, PIXEL_FONT, roundRectPath } from '~/canvas/art'
import type { View } from '~/canvas/bench'
import { createGestures, keyGesture, wheelGesture } from '~/canvas/input'
import { createPhotos } from '~/canvas/photos'
import { boxView, centerOn as centerCam, clampCenter, clampScale, createCamera, fitSquarePx, heartFitPx, panBy, toCell, viewOf, zoomAt as zoomCam } from '~/canvas/camera'
import { makeScene, prune, type Ring } from '~/canvas/layers/scene'
import { drawClosed, drawEdge, drawFence, drawGround, drawVessels, openArea } from '~/canvas/layers/grid'
import { drawFrames, drawFresh, FRESH_MS } from '~/canvas/layers/frames'
import { drawHints, drawMarks } from '~/canvas/layers/overlays'
import { bloodSpent, drawBlood, drawBoomFlash, drawDrops, drawFall, drawHeart, drawHoldEdge, drawLocket, dropSpent, heartOnScreen, type Blood, type Drop } from '~/canvas/layers/heart'
import { BEAT_SHOW, collectRings, drawRings, drawSplashes, pulseSpent, waveSpent, type Pulse, type Wave } from '~/canvas/layers/waves'
import { COMMUNITY_PICK_PX, drawCommunities } from '~/canvas/layers/communities'
import { CEREMONY_MS, drawCeremony, drawJoy, JOY_MS } from '~/canvas/layers/ceremony'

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

const wrap = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

// View state: the cell at the center of the screen and the size of a cell in CSS px (app/canvas/camera.ts).
const cam = createCamera(props.initialCellPx)
let dpr = 1
let frameRequested = false
// The load test (app/canvas/bench.ts) drives the view and times each draw itself.
let benching = false
let firstDrawn = false

// Photos load lazily, only for frames big enough on screen to show them (app/canvas/photos.ts).
const photos = createPhotos(() => requestDraw())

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

// Users who ask for less motion get a still heart and no pulses.
const prefersStill = import.meta.client && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Nothing moves: the system asks for less motion, or the effects switch is off. */
const still = () => prefersStill || !props.effects
/** No glow, no pulses, no lit new frames: the effects switch is off. */
const calm = () => !props.effects

/**
 * The heart beats at a pace set by purchases in the last hour (see
 * shared/heartbeat.ts): once every 10 s at rest, faster as frames go live.
 * Every new frame also makes it beat at once.
 */
let beatEvery = 10
let lastBeat = -Infinity
let perHour = 0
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
const heartWaves: Wave[] = []
/** Blood sent down the vessels: one per beat while the visitor is on the heart. */
const bloods: Blood[] = []
/** The explosion: shake, flash, heart pump (ms timestamps). */
let boom: { at: number } | null = null
const BOOM_MS = 1400
/** Pixel drops: the explosion's blood from the heart, or the celebration's confetti from a frame (ox, oy in cells; g: fall, cells/s²). */
const drops: Drop[] = []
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
  bloods.push({ at: now, speed: (360 + 120 * power) / cam.s, power })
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
/** A heartbeat as through a stethoscope (canvas/sound.ts), when the heart's sound is on. */
function thump(strength = 1, pace = 1) {
  const ac = audioCtx()
  if (ac) stethoscope(ac, strength, pace)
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

/** The explosion's sound (canvas/sound.ts). */
function boomSound() {
  const ac = audioCtx()
  if (ac) blast(ac)
}

/**
 * The visitor's own frame is born (a purchase) or unwrapped (a gift): joy.
 * A golden flash from the frame, confetti bursting out of it and drifting
 * down, one red wave across the wall lighting every frame it passes,
 * the heart's big beat with blood surging down every vessel, and a fanfare.
 */
let joy: { at: number; x: number; y: number } | null = null
function celebrateAt(x: number, y: number, at: number) {
  joy = { at, x, y }
  lastBeat = at
  bloods.push({ at, speed: 700 / cam.s, power: 2.2 }, { at: at + 220, speed: 560 / cam.s, power: 1.6 })
  // One red wave, like the heart's (owner, 09.12.2026: not a lot of golden ones).
  heartWaves.push({ at, speed: 820, max: 3000, a: 0.7, w: 26, rgb: '255, 80, 105', x, y })
  const palette = ['#FFD27A', '#FFE9A8', '#FFFFFF', '#FF6B6B', '#CF312A', '#4D8BFF', '#3FBF7A', '#FFB347']
  for (let i = 0; i < 240; i++) {
    const a = -Math.PI / 2 + (Math.random() * 2 - 1) * Math.PI * 0.95
    const sp = (220 + Math.random() * 900) / cam.s
    drops.push({
      at: at + Math.random() * 180,
      ox: x, oy: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      g: 260 / cam.s,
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
/** A drop of blood landing on the heart; the heart's voice rests a moment after its own beat in it. */
function dropSound() {
  const ac = ceremonyCtx()
  if (!ac) return
  plip(ac)
  lastVoiceAt = performance.now() + 400
}
/** The celebration's fanfare; the heart's voice keeps quiet under it. */
function fanfare() {
  const ac = ceremonyCtx()
  if (!ac) return
  fanfareNotes(ac)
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
  for (let k = 0; k < 4; k++) bloods.push({ at: now + k * 160, speed: (900 - k * 120) / cam.s, power: 2.4 - k * 0.4 })
  const palette = ['#FF4A5C', '#E5453A', '#CF312A', '#FF8A8A', '#FFD0D0', '#8E1B22']
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = (250 + Math.random() * 1100) / cam.s // cells per second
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

let ceremony: { id: number; at: number } | null = null

/**
 * One pulse per new frame bought by someone else: a ring that leaves the
 * frame itself (x, y in cells), so you see where on the wall it happened.
 * Several frames in one update go one after another, PULSE_GAP_MS apart,
 * and the heart answers each with a beat.
 */
const PULSE_GAP_MS = 900
const pulses: Pulse[] = []
const beatQueue: number[] = []
const fresh = new Map<number, number>()

/** A cell of the heart: once someone owns it, frameAt finds them there. */
const HEART_CELL0 = cellsOf(HEART)[0]!
/** The view's center for a frame: the heart's own center for the heart. */
const centerOf = (f: { x: number; y: number; size: number }) =>
  isHeart(f.x, f.y, f.size) ? { x: HEART.cx, y: HEART.cy } : { x: f.x + f.size / 2, y: f.y + f.size / 2 }

// What the pointer is over, for labels shown on hover (desktop) or tap (phones).
let pointerAt: { x: number; y: number } | null = null
let heartHover = false
let zoneTip: { id: number; x: number; y: number; until: number } | null = null

function draw() {
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const now = performance.now()
  stepFlight(now)
  const { width, height } = cam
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
  const sc = makeScene(cam, openArea(new Set(props.closed.map((c) => c.id))), b, calm())
  const { sx, sy } = sc
  const hasClosed = props.closed.length > 0

  ctx.fillStyle = COLORS.outside
  ctx.fillRect(0, 0, width, height)
  if (shakeAmp > 0.05) ctx.translate((Math.random() * 2 - 1) * shakeAmp, (Math.random() * 2 - 1) * shakeAmp)
  // The wall, the warmth round the heart, zones and seams (canvas/layers/grid.ts).
  drawGround(ctx, sc, props.showZones)

  // Rings: red from the heart on every beat, the visitor's waves, light pink
  // from every new frame bought by someone else (canvas/layers/waves.ts).
  let rings: Ring[] = []
  if (!still()) {
    prune(heartWaves, (w) => waveSpent(w, now))
    prune(pulses, (p) => pulseSpent(sc, p, now))
    rings = collectRings(sc, { dt, waves: heartWaves, pulses, now })
    drawRings(ctx, sc, rings)
  }

  if (hasClosed) drawClosed(ctx, sc)
  drawVessels(ctx, sc, hasClosed)
  // Blood from the heart down the vessels (canvas/layers/heart.ts).
  if (bloods.length && !still()) {
    prune(bloods, (bl) => bloodSpent(sc, bl, now))
    drawBlood(ctx, sc, bloods, now)
  }

  if (hasClosed) drawFence(ctx, sc)
  drawSplashes(ctx, sc, rings)
  drawEdge(ctx, sc, props.highlightZone)

  // Frames (canvas/layers/frames.ts); the new ones among them get lit further up.
  const spot = props.spotlight
  const lit = drawFrames(ctx, sc, {
    frames: props.frames,
    mine: props.mine.length ? new Set(props.mine) : null,
    spot,
    selectedId: props.selectedId,
    rings,
    finale: flight || arrival ? (id) => finaleState(id, now) : null,
    photo: (url) => photos.get(url),
    fresh,
    now,
  })
  for (const [id, at] of fresh) if (now - at > FRESH_MS) fresh.delete(id)

  // Suggested free cells and the filter's rims (canvas/layers/overlays.ts).
  drawHints(ctx, sc, { frames: props.frames, suggest: props.suggest, spot })

  // Communities: faint far out, the lit one glows (canvas/layers/communities.ts).
  drawCommunities(ctx, sc, props.communities, props.communityId)

  drawFresh(ctx, sc, lit)

  drawFlight(ctx, now, sx, sy)

  // The heart: always beating. Its owner, once there is one, in the locket on it (canvas/layers/heart.ts).
  const owner = props.frameAt(HEART_CELL0.x, HEART_CELL0.y)
  const heartVisible = heartOnScreen(sc)
  if (heartVisible) {
    const pump = still() ? 0 : (boom ? 0.16 * Math.max(0, 1 - boomK * 2.2) : 0) + (heartHold ? 0.012 * hk * Math.sin(now / 38) : 0)
    drawHeart(ctx, sc, { beat: still() ? b : Math.max(b, boom ? 1.6 * (1 - boomK) : 0), stir, pump })
    if (owner) drawLocket(ctx, sc, owner, owner.id === props.selectedId, (url) => photos.get(url))
  }
  drawFall(ctx, sc, flight, now)
  // No labels round the heart (09.12.2026): its price is in Prices, its pace (bpm) in Live.

  // A frame this visitor just bought: a gold rim and rings (canvas/layers/ceremony.ts).
  if (ceremony && now - ceremony.at > CEREMONY_MS) ceremony = null
  drawCeremony(ctx, sc, { frames: props.frames, ceremony, spot, still: still(), now })

  // The lit zone's outline, closed-ring labels (only on demand) and the ghost
  // of the frame being placed (canvas/layers/overlays.ts).
  if (zoneTip && now > zoneTip.until) zoneTip = null
  drawMarks(ctx, sc, { highlightZone: props.highlightZone, closed: props.closed, tip: zoneTip, cx: cam.cx, cy: cam.cy, ghost: props.ghost })
  // The explosion's drops, then its flash; a red edge grows while the heart is held.
  prune(drops, (p) => still() || dropSpent(p, now))
  drawDrops(ctx, sc, drops, now)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!still() && boom && boomK < 0.6) drawBoomFlash(ctx, sc, boomK / 0.6)
  if (joy) {
    const k = (now - joy.at) / JOY_MS
    if (k >= 1) joy = null
    else if (k >= 0 && !still()) drawJoy(ctx, sc, joy, k)
  }
  if (!still() && heartHold && hk > 0.05) drawHoldEdge(ctx, sc, hk)

  // The game on top of everything, flashes included, so its words stay readable.
  drawSync(ctx, now, sx, sy)

  if (!firstDrawn && props.frames.length) {
    firstDrawn = true
    performance.mark('rm:wall:first-draw')
  }

  // Keep it alive while something moves; between beats, sleep until the next one.
  if (sleepTimer) {
    clearTimeout(sleepTimer)
    sleepTimer = null
  }
  if (benching) {
    // The load test asks for every frame itself.
  } else if (flight || arrival) {
    requestDraw()
  } else if (still()) {
    if ((!calm() && fresh.size) || ceremony || zoneTip) sleepTimer = setTimeout(requestDraw, 1000)
  } else if (pulses.length || heartWaves.length || bloods.length || drops.length || boom || joy || heartHold || stir > 0 || fresh.size || ceremony || zoneTip || (heartVisible && dt < BEAT_SHOW)) {
    requestDraw()
  } else {
    sleepTimer = setTimeout(requestDraw, Math.max(16, lastBeat + pace * 1000 - now))
  }

  emit('view', viewOf(cam))
}

function zoomAt(px: number, py: number, factor: number) {
  zoomCam(cam, px, py, factor)
  requestDraw()
}

function zoomBy(factor: number) {
  zoomAt(cam.width / 2, cam.height / 2, factor)
}

function centerOn(x: number, y: number, cellPx?: number) {
  skipFlight()
  centerCam(cam, x, y, cellPx)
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
function flyTo(target: { id?: number | null; x: number; y: number; size: number }, finale: Finale = 'select'): Promise<boolean> {
  skipFlight(false)
  arrival = null
  const sEnd = clampScale(Math.min(48, (Math.min(cam.width, cam.height) * 0.6) / target.size))
  const { x: tx, y: ty } = centerOf(target)
  // The flight answers the visitor's own action: it plays with the effects
  // off too. Only the system's "reduce motion" skips it.
  if (prefersStill || !cam.width) {
    cam.cx = tx; cam.cy = ty; cam.s = sEnd
    clampCenter(cam)
    requestDraw()
    return Promise.resolve(true)
  }
  const route = routeTo(target.x, target.y, target.size)
  const sHeart = Math.min(heartFitPx(cam), sEnd)
  const zoomToHeart = smoothZoom({ x: cam.cx, y: cam.cy, w: cam.width / cam.s }, { x: HEART.cx, y: HEART.cy, w: cam.width / sHeart })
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
  const sClose = clampScale(Math.max(sEnd, Math.min(cam.width, cam.height) / 12))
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
  const sPeak = fall ? sClose : Math.min(sClose, clampScale(Math.min((cam.width * 0.45) / hx, (cam.height * 0.42) / hy)))
  // The game's view: heart and frame both in sight, between the header (~70 px)
  // and the bottom (the dock on phones).
  const topPx = 76, bottomPx = cam.width < 720 ? 112 : 48
  const availH = Math.max(120, cam.height - topPx - bottomPx)
  const syncS = clampScale(Math.min((cam.width * 0.78) / (bx1 - bx0 + 8), (availH * 0.92) / (by1 - by0 + 8)))
  const areaMidY = topPx + availH / 2
  const syncView = { x: (bx0 + bx1) / 2, y: (by0 + by1) / 2 - (areaMidY - cam.height / 2) / syncS, s: syncS }
  const mid = { x: tx, y: ty }
  const zoomToFrame = route.length
    ? smoothZoom({ x: tx, y: ty, w: cam.width / sPeak }, { x: tx, y: ty, w: cam.width / sEnd })
    : smoothZoom({ x: HEART.cx, y: HEART.cy, w: cam.width / sHeart }, { x: tx, y: ty, w: cam.width / sEnd })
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
    syncCell = null
    window.addEventListener('keydown', onFlightKey, true)
    window.addEventListener('pointerdown', onFlightPress, true)
    requestDraw()
  })
}

/** A click or a tap anywhere (the wall, a panel, the header) skips the flight. */
function onFlightPress(e: PointerEvent) {
  if (!flight || performance.now() - flight.t0 < 250) return
  // In the game only a tap on the little heart counts; elsewhere a tap does nothing.
  if (flight.sync) {
    if (onSyncCell(e)) syncTap()
    return
  }
  skipFlight()
}

/**
 * "Wake the heart" (owner, 09.12.2026; was "beat in time" with an ECG monitor):
 * after a purchase or a gift the drop reaches the frame, the view widens to the
 * whole way, and the frame is a small sleeping heart. Each of three taps on it
 * (or Space / Enter) wakes it a bit and sends blood back to the big heart,
 * which beats when it arrives. The third arrival closes the circle: one red
 * wave, confetti, the frame's number, then the view closes in on the frame.
 * Esc skips; with no taps the heart finishes by itself after SYNC_AUTO_MS.
 */
interface SyncState {
  at: number
  live: boolean
  liveAt: number
  beatAt: number
  nextBeat: number
  hits: number
  back: { at: number; n: number; arrived?: boolean }[]
  cellBeat: number
  doneAt: number
  zoomOut: ReturnType<typeof smoothZoom> | null
  zoomIn: ReturnType<typeof smoothZoom> | null
}
const SYNC_IN_MS = 1300
const SYNC_BEAT_MS = 1000
const SYNC_RETURN_MS = 1200
const SYNC_AUTO_MS = 20000
/** How long the congratulation stays up before the view closes in (owner: a little longer). */
const SYNC_HOLD_MS = 4200
const SYNC_OUT_MS = 1500
/** Where the little heart is on screen (CSS px of the canvas), for taps on it. */
let syncCell: { x: number; y: number; r: number } | null = null
/** A press on the little heart (with a little slack around it, for fingers). */
function onSyncCell(e: PointerEvent) {
  if (!syncCell || !canvas.value) return false
  const r = canvas.value.getBoundingClientRect()
  const x = e.clientX - r.left, y = e.clientY - r.top
  return Math.abs(x - syncCell.x) <= syncCell.r && Math.abs(y - syncCell.y) <= syncCell.r
}
const syncLive = () => !!flight?.sync?.live && !flight.sync.doneAt

function ceremonyThump(k = 1) {
  const ac = ceremonyCtx()
  if (ac) ceremonyBeat(ac, k)
}
function syncChime(i: number) {
  const ac = ceremonyCtx()
  if (ac) chime(ac, i)
}

/** A tap on the little heart (or Space / Enter) while the game is on: it wakes a bit, blood goes back. */
function syncTap() {
  const sy = flight?.sync
  if (!sy || !sy.live || sy.doneAt || sy.hits >= 3) return
  const now = performance.now()
  // A double tap is one tap.
  if (now - sy.cellBeat < 250) return
  sy.hits++
  sy.cellBeat = now
  sy.back.push({ at: now, n: sy.hits })
  syncChime(sy.hits - 1)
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
    at: now, live: false, liveAt: 0, beatAt: 0, nextBeat: 0, hits: 0, back: [],
    cellBeat: -1e9, doneAt: 0,
    zoomOut: smoothZoom({ x: cam.cx, y: cam.cy, w: cam.width / cam.s }, { x: f.syncView.x, y: f.syncView.y, w: cam.width / f.syncView.s }),
    zoomIn: null,
  })
  if (!sy.doneAt) {
    const k = (now - sy.at) / SYNC_IN_MS
    const v = sy.zoomOut!.at(cruise(Math.min(1, k), 0.35))
    cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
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
    sy.zoomIn = smoothZoom({ x: cam.cx, y: cam.cy, w: cam.width / cam.s }, { x: c.x, y: c.y, w: cam.width / f.sEnd })
  }
  if (k < 1) {
    const v = sy.zoomIn.at(cruise(k, 0.35))
    cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
    return
  }
  flight = null
  window.removeEventListener('keydown', onFlightKey, true)
  window.removeEventListener('pointerdown', onFlightPress, true)
  const c = centerOf(f)
  cam.cx = c.x; cam.cy = c.y; cam.s = f.sEnd
  f.done(true)
}

/** The game on screen: the sleeping little heart at the frame, blood coming back, the number. */
function drawSync(ctx: CanvasRenderingContext2D, now: number, sx: (x: number) => number, sy0: (y: number) => number) {
  const f = flight
  const sy = f?.sync
  if (!f || !sy) return
  const route = f.route
  // Blood going back: the same blood, its head towards the heart.
  ctx.save()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  const bw = clamp(cam.s * 0.2, 4, 10)
  for (const b of sy.back) {
    const k = (now - b.at) / SYNC_RETURN_MS
    if (k < 0 || k > 1) continue
    const head = route.length * (1 - k)
    const len = Math.max(7 * cam.s, 64) / cam.s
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
  const cs = Math.max(f.size * cam.s, cam.width < 720 ? 44 : 72)
  syncCell = sy.doneAt ? null : { x: fcx, y: fcy, r: cs / 2 + (cam.width < 720 ? 16 : 10) }
  ctx.save()
  if (!sy.doneAt) {
    drawSleepingHeart(ctx, fcx, fcy, cs, sy.hits, Math.max(0, 1 - (now - sy.cellBeat) / 400))
  } else {
    const k = (now - sy.doneAt) / 500
    if (k < 1) {
      ctx.fillStyle = `rgba(255, 245, 230, ${1 - k})`
      ctx.fillRect(fcx - cs / 2 - 8, fcy - cs / 2 - 8, cs + 16, cs + 16)
    }
  }
  ctx.restore()

  // Screen space from here: the number.
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const narrow = cam.width < 720
  if (sy.doneAt) {
    // The number of this heartbeat, big, for a moment.
    const k = (now - sy.doneAt - 450) / (SYNC_HOLD_MS - 200)
    const num = f.id !== null ? props.frames.find((x) => x.id === f.id)?.number ?? null : null
    if (k > 0 && k < 1 && num !== null) {
      ctx.globalAlpha = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1
      drawCongrats(ctx, cam.width / 2, cam.height * 0.2, cam.width - 16, narrow, num)
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
}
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
    cam.cx = c.x; cam.cy = c.y; cam.s = f.sEnd
    clampCenter(cam)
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
    cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
  } else if (t < f.beatEnd) {
    cam.cx = HEART.cx; cam.cy = HEART.cy; cam.s = f.sHeart
    // The heart beats as the view arrives, or when the drop lands on it.
    if (t >= f.fallEnd && lastBeat < f.t0 + f.fallEnd - 1) {
      lastBeat = f.t0 + f.fallEnd
      if (f.fall) dropSound()
    }
  } else if (t < f.bEnd) {
    const p = wayAt(f, cruise((t - f.beatEnd) / (f.bEnd - f.beatEnd)))
    cam.s = wayScale(p, f.sHeart, f.sClose, f.sPeak)
    // The view keeps the drop in the middle of the screen, smoothed a little
    // over the stair steps of the vessels (in screen px, so far out too).
    const l = p * f.route.length
    const span = (60 / cam.s) * Math.min(1, p * 8, (1 - p) * 8)
    let ax = 0, ay = 0
    for (let k = -4; k <= 4; k++) {
      const q = pointAt(f.route, l + (span * k) / 4)
      ax += q.x; ay += q.y
    }
    cam.cx = ax / 9
    cam.cy = ay / 9
  } else if (f.fall) {
    // A purchase or a gift: the "beat in time" game, then in to the frame.
    stepSync(f, now)
    return
  } else if (t < f.cEnd) {
    // The drop has arrived; the view, at its widest, closes in on the frame.
    const v = f.zoomToFrame.at(cruise((t - f.bEnd) / (f.cEnd - f.bEnd), 0.35))
    cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
  } else {
    flight = null
    window.removeEventListener('keydown', onFlightKey, true)
    window.removeEventListener('pointerdown', onFlightPress, true)
    const c = centerOf(f)
    cam.cx = c.x; cam.cy = c.y; cam.s = f.sEnd
    arrival = { id: f.id, x: f.x, y: f.y, size: f.size, finale: f.finale, route: f.route, at: now }
    if (f.finale !== 'select') celebrate(f, now)
    // A plain arrival opens the card at once; a birth or an unwrap after it plays.
    if (f.finale === 'select') f.done(true)
    else setTimeout(() => f.done(true), FINALE_MS[f.finale])
  }
  clampCenter(cam)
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
  const w = clamp(cam.s * 0.12, 3, 6)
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
    const len = Math.max(7 * cam.s, 64) * (0.35 + 0.65 * dropR)
    const bw = clamp(cam.s * 0.2, 4, 10)
    ctx.lineCap = 'butt'
    for (const [share, rgb, a] of BLOOD) {
      const piece = routeUpTo(route, l, Math.max(0, l - (len * share) / cam.s))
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
  const size = Math.max(a.size * cam.s, 4)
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
  centerOn(HEART.cx, HEART.cy, fitSquarePx(cam, z.max - z.min + 1))
}

function centerOnHeart() {
  centerOn(HEART.cx, HEART.cy, heartFitPx(cam))
}

/** Shows a box of cells (a community) whole, in the middle of the screen. */
function fitBox(bx0: number, by0: number, bx1: number, by1: number) {
  const v = boxView(cam, bx0, by0, bx1, by1)
  centerOn(v.x, v.y, v.s)
}

/**
 * The community a far-out tap meant: the one under it, or the nearest within
 * a few screen pixels (cells are tiny there). Null when there is none.
 */
function communityNear(fx: number, fy: number): number | null {
  const r = Math.min(12, Math.ceil(10 / cam.s))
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

/**
 * The load test (app/canvas/bench.ts): draws this view right now and returns
 * how long draw() took, in ms. Null ends the test and lets the wall run on.
 */
function benchRender(v: View | null): number {
  if (!v) {
    benching = false
    requestDraw()
    return 0
  }
  if (!benching) skipFlight(false)
  benching = true
  cam.cx = v.cx
  cam.cy = v.cy
  cam.s = clampScale(v.s)
  const t = performance.now()
  draw()
  return performance.now() - t
}

const viewport = () => ({ w: cam.width, h: cam.height })

defineExpose({ zoomBy, centerOn, centerOnHeart, fitZone, fitBox, flyTo, benchRender, viewport })

// Pointer input (canvas/input.ts): one pointer pans, two pinch-zoom, a short
// tap selects. What a press, a tap or a release means is decided here.
const gestures = createGestures(cam, {
  press(p) {
    const { fx, fy } = toCell(cam, p.x, p.y)
    holdSpent = false
    if (!props.placing && isHeartArea(Math.floor(fx), Math.floor(fy))) {
      startHold()
      requestDraw()
    } else {
      endHold()
    }
  },
  pinchStart: () => endHold(),
  pressMove(p) {
    // Holding the heart: the pointer may wander anywhere over it (its glow
    // too). Only leaving the heart turns the press into a drag of the wall.
    if (!heartHold) return
    const { fx, fy } = toCell(cam, p.x, p.y)
    if (isHeartArea(Math.floor(fx), Math.floor(fy))) return 'hold'
    endHold()
    return 'drag'
  },
  release: onRelease,
  moved: requestDraw,
  cursor(c) {
    if (canvas.value) canvas.value.style.cursor = c === 'rest' ? (props.placing ? 'crosshair' : 'grab') : c
  },
})
// The pointer type of the last release (a tap with a finger shows a closed ring's label).
let releaseType = ''

function localPos(e: PointerEvent | WheelEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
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
  gestures.down(e.pointerId, localPos(e))
}

function onPointerMove(e: PointerEvent) {
  const p = localPos(e)
  if (!gestures.has(e.pointerId)) {
    // Hover with no button pressed.
    const { fx, fy } = toCell(cam, p.x, p.y)
    if (props.placing) {
      emit('hover', topLeftFor(fx, fy))
    } else if (canvas.value) {
      const x = Math.floor(fx), y = Math.floor(fy)
      canvas.value.style.cursor = props.frameAt(x, y) || isHeartArea(x, y) ? 'pointer' : 'grab'
      updateHover(p, x, y)
    }
    return
  }
  gestures.move(e.pointerId, p)
}

function onPointerUp(e: PointerEvent) {
  releaseType = e.pointerType
  gestures.up(e.pointerId, localPos(e))
}

/** A pointer went up. True when a heart hold took the gesture. */
function onRelease(p: { x: number; y: number }, wasTap: boolean): boolean {
  // The heart, tapped: one beat and a wave (no second beat if it is already
  // mid-beat from the pointer arriving). Let go after a hold: a wave as strong
  // as the hold was long (the explosion comes by itself, see startHold). A hold
  // is play, so the heart's card stays closed.
  const held = wasTap && heartHold ? performance.now() - heartHold.at : -1
  const spent = holdSpent
  endHold()
  holdSpent = false
  if (spent) return true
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
    if (held >= HOLD_MS) return true
  }
  if (wasTap) {
    const { fx, fy } = toCell(cam, p.x, p.y)
    if (props.placing) {
      emit('pick', topLeftFor(fx, fy))
    } else if (cam.s < COMMUNITY_PICK_PX && props.communities.length && communityNear(fx, fy) !== null) {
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
      if (!frame && releaseType !== 'mouse') {
        const z = zoneOfCell(cell.x, cell.y)
        zoneTip = inWall && !onHeart && props.closed.some((c) => c.id === z.id)
          ? { id: z.id, x: p.x, y: p.y, until: performance.now() + 4000 }
          : null
        requestDraw()
      }
    }
  }
  return false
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
  if (props.placing && gestures.count === 0) emit('hover', null)
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  skipFlight()
  const p = localPos(e)
  const g = wheelGesture(e.deltaX, e.deltaY, e.ctrlKey)
  if ('zoom' in g) {
    zoomAt(p.x, p.y, g.zoom)
  } else {
    panBy(cam, g.panX, 0)
    requestDraw()
  }
}

function onKey(e: KeyboardEvent) {
  if (flight) {
    skipFlight()
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') return
  }
  const g = keyGesture(e.key)
  if (!g) return
  if ('zoom' in g) {
    zoomBy(g.zoom)
    return
  }
  const [dx, dy] = g.step
  e.preventDefault()
  if (props.placing) {
    emit('nudge', { dx, dy })
  } else {
    panBy(cam, dx * 80, dy * 80)
    requestDraw()
  }
}

let observer: ResizeObserver | null = null

function resize() {
  const el = wrap.value, c = canvas.value
  if (!el || !c) return
  const r = el.getBoundingClientRect()
  cam.width = r.width
  cam.height = r.height
  dpr = window.devicePixelRatio || 1
  c.width = Math.round(cam.width * dpr)
  c.height = Math.round(cam.height * dpr)
  c.style.width = `${cam.width}px`
  c.style.height = `${cam.height}px`
  // The wall's front page opens with the whole heart on screen.
  if (props.fitHeart && !fitted && cam.width && cam.height) {
    fitted = true
    cam.s = heartFitPx(cam)
    clampCenter(cam)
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
