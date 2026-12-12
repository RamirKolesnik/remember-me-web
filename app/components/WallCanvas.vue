<script setup lang="ts">
import { cellsOf, HEART, isHeartArea, WALL_SIZE, ZONES, zoneOfCell } from '~/shared/wall'
import { routeTo, routeUpTo, smoothZoom } from '~/shared/flight'
import { readMine } from '~/shared/mine'
import type { WallFrame } from '~/composables/useWall'
import type { CommunityShape } from '~/composables/useCommunities'
import { beatShape, clamp, cruise } from '~/canvas/motion'
import { BLOOD, COLORS, drawCongrats, drawSleepingHeart, PIXEL_FONT } from '~/canvas/art'
import type { View } from '~/canvas/bench'
import { createGestures, keyGesture, wheelGesture } from '~/canvas/input'
import { createPhotos } from '~/canvas/photos'
import { createHeartFx } from '~/canvas/heartFx'
import { boxView, centerOn as centerCam, clampCenter, clampScale, createCamera, fitSquarePx, heartFitPx, panBy, toCell, viewOf, zoomAt as zoomCam } from '~/canvas/camera'
import { makeScene, prune, type Ring } from '~/canvas/layers/scene'
import { drawClosed, drawEdge, drawFence, drawGround, drawVessels, openArea } from '~/canvas/layers/grid'
import { drawFrames, drawFresh, FRESH_MS } from '~/canvas/layers/frames'
import { drawHints, drawMarks } from '~/canvas/layers/overlays'
import { bloodSpent, drawBlood, drawBoomFlash, drawDrops, drawFall, drawHeart, drawHoldEdge, drawLocket, dropSpent, heartOnScreen } from '~/canvas/layers/heart'
import { BEAT_SHOW, collectRings, drawRings, drawSplashes, pulseSpent, waveSpent, type Pulse } from '~/canvas/layers/waves'
import { COMMUNITY_PICK_PX, drawCommunities } from '~/canvas/layers/communities'
import { CEREMONY_MS, drawCeremony, drawJoy, JOY_MS } from '~/canvas/layers/ceremony'
import { centerOf, createFlights, type Finale, type Flight, type FlightTarget } from '~/canvas/flight'
import { drawFlight } from '~/canvas/layers/flight'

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
 * The heart's reactions and voice (app/canvas/heartFx.ts): its pace, hover,
 * tap, hold → explosion, the joy of the visitor's own frame, its sounds.
 */
const fx = createHeartFx({
  still,
  cellPx: () => cam.s,
  sound: () => props.sound,
  ceremonySound: () => props.ceremonySound,
  syncLive: () => syncLive(),
  redraw: () => requestDraw(),
  hidden: () => document.hidden,
  newAudio: import.meta.client ? () => new AudioContext() : undefined,
})
const countPurchases = () => fx.countPurchases(props.frames, Date.now())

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
const fresh = new Map<number, number>()

/** A cell of the heart: once someone owns it, frameAt finds them there. */
const HEART_CELL0 = cellsOf(HEART)[0]!
// What the pointer is over, for labels shown on hover (desktop) or tap (phones).
let pointerAt: { x: number; y: number } | null = null
let zoneTip: { id: number; x: number; y: number; until: number } | null = null

function draw() {
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const now = performance.now()
  flights.step(now)
  const { width, height } = cam
  // The heart's beats, glow, shake and pump for this frame (canvas/heartFx.ts).
  const hf = fx.step(now)
  const { pace, boomK, hk } = hf
  const dt = (now - fx.lastBeat) / 1000
  // The heart still beats once for a flight with the effects off.
  const b = still() && !flights.flight ? 0 : beatShape(dt)
  const sc = makeScene(cam, openArea(new Set(props.closed.map((c) => c.id))), b, calm())
  const { sx, sy } = sc
  const hasClosed = props.closed.length > 0

  ctx.fillStyle = COLORS.outside
  ctx.fillRect(0, 0, width, height)
  if (hf.shake > 0.05) ctx.translate((Math.random() * 2 - 1) * hf.shake, (Math.random() * 2 - 1) * hf.shake)
  // The wall, the warmth round the heart, zones and seams (canvas/layers/grid.ts).
  drawGround(ctx, sc, props.showZones)

  // Rings: red from the heart on every beat, the visitor's waves, light pink
  // from every new frame bought by someone else (canvas/layers/waves.ts).
  let rings: Ring[] = []
  if (!still()) {
    prune(fx.waves, (w) => waveSpent(w, now))
    prune(pulses, (p) => pulseSpent(sc, p, now))
    rings = collectRings(sc, { dt, waves: fx.waves, pulses, now })
    drawRings(ctx, sc, rings)
  }

  if (hasClosed) drawClosed(ctx, sc)
  drawVessels(ctx, sc, hasClosed)
  // Blood from the heart down the vessels (canvas/layers/heart.ts).
  if (fx.bloods.length && !still()) {
    prune(fx.bloods, (bl) => bloodSpent(sc, bl, now))
    drawBlood(ctx, sc, fx.bloods, now)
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
    finale: flights.active ? (id) => flights.finaleState(id, now) : null,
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

  drawFlight(ctx, sc, flights.flight, flights.arrival, now)

  // The heart: always beating. Its owner, once there is one, in the locket on it (canvas/layers/heart.ts).
  const owner = props.frameAt(HEART_CELL0.x, HEART_CELL0.y)
  const heartVisible = heartOnScreen(sc)
  if (heartVisible) {
    drawHeart(ctx, sc, { beat: still() ? b : Math.max(b, hf.boomBeat), stir: hf.stir, pump: hf.pump })
    if (owner) drawLocket(ctx, sc, owner, owner.id === props.selectedId, (url) => photos.get(url))
  }
  drawFall(ctx, sc, flights.flight, now)
  // No labels round the heart (09.12.2026): its price is in Prices, its pace (bpm) in Live.

  // A frame this visitor just bought: a gold rim and rings (canvas/layers/ceremony.ts).
  if (ceremony && now - ceremony.at > CEREMONY_MS) ceremony = null
  drawCeremony(ctx, sc, { frames: props.frames, ceremony, spot, still: still(), now })

  // The lit zone's outline, closed-ring labels (only on demand) and the ghost
  // of the frame being placed (canvas/layers/overlays.ts).
  if (zoneTip && now > zoneTip.until) zoneTip = null
  drawMarks(ctx, sc, { highlightZone: props.highlightZone, closed: props.closed, tip: zoneTip, cx: cam.cx, cy: cam.cy, ghost: props.ghost })
  // The explosion's drops, then its flash; a red edge grows while the heart is held.
  prune(fx.drops, (p) => still() || dropSpent(p, now))
  drawDrops(ctx, sc, fx.drops, now)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!still() && fx.boom && boomK < 0.6) drawBoomFlash(ctx, sc, boomK / 0.6)
  if (fx.joy) {
    const k = (now - fx.joy.at) / JOY_MS
    if (k >= 1) fx.joy = null
    else if (k >= 0 && !still()) drawJoy(ctx, sc, fx.joy, k)
  }
  if (!still() && fx.hold && hk > 0.05) drawHoldEdge(ctx, sc, hk)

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
  } else if (flights.active) {
    requestDraw()
  } else if (still()) {
    if ((!calm() && fresh.size) || ceremony || zoneTip) sleepTimer = setTimeout(requestDraw, 1000)
  } else if (pulses.length || fx.moving() || fresh.size || ceremony || zoneTip || (heartVisible && dt < BEAT_SHOW)) {
    requestDraw()
  } else {
    sleepTimer = setTimeout(requestDraw, Math.max(16, fx.lastBeat + pace * 1000 - now))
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
  flights.skip()
  centerCam(cam, x, y, cellPx)
  requestDraw()
}

/**
 * The flight to a frame and its arrival (app/canvas/flight.ts); the drawing is
 * canvas/layers/flight.ts. The game at the end of a purchase stays here for now.
 */
const flights = createFlights({
  cam,
  heart: fx,
  celebrate: (f, now) => celebrate(f, now),
  redraw: () => requestDraw(),
  reduced: () => prefersStill,
  listen(on) {
    if (on) {
      window.addEventListener('keydown', flights.onKey, true)
      window.addEventListener('pointerdown', flights.onPress, true)
    } else {
      window.removeEventListener('keydown', flights.onKey, true)
      window.removeEventListener('pointerdown', flights.onPress, true)
    }
  },
  game: {
    step: (f, now) => stepSync(f, now),
    press: (e) => { if (onSyncCell(e)) syncTap() },
    beat: () => syncTap(),
  },
})

function flyTo(target: FlightTarget, finale: Finale = 'select'): Promise<boolean> {
  const p = flights.flyTo(target, finale)
  syncCell = null
  return p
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
const syncLive = () => !!flights.flight?.sync?.live && !flights.flight.sync.doneAt

/** A tap on the little heart (or Space / Enter) while the game is on: it wakes a bit, blood goes back. */
function syncTap() {
  const sy = flights.flight?.sync
  if (!sy || !sy.live || sy.doneAt || sy.hits >= 3) return
  const now = performance.now()
  // A double tap is one tap.
  if (now - sy.cellBeat < 250) return
  sy.hits++
  sy.cellBeat = now
  sy.back.push({ at: now, n: sy.hits })
  fx.chime(sy.hits - 1)
  requestDraw()
}

/** The circle is closed (or the game skipped / timed out): the celebration from the frame. */
function finishSync(f: Flight, now: number) {
  const sy = f.sync!
  if (sy.doneAt) return
  sy.doneAt = now
  fx.lastBeat = now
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
      fx.lastBeat = now
      fx.ceremonyThump(0.7)
    }
    for (const b of sy.back) {
      if (b.arrived || now - b.at < SYNC_RETURN_MS) continue
      b.arrived = true
      fx.lastBeat = now
      fx.ceremonyThump(1)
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
  flights.land(f)
}

/** The game on screen: the sleeping little heart at the frame, blood coming back, the number. */
function drawSync(ctx: CanvasRenderingContext2D, now: number, sx: (x: number) => number, sy0: (y: number) => number) {
  const f = flights.flight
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
  fx.fanfare()
  if (!still()) fx.celebrateAt(f.x + f.size / 2, f.y + f.size / 2, now + 250)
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
  if (!benching) flights.skip(false)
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
    const c = toCell(cam, p.x, p.y)
    fx.press(!props.placing && isHeartArea(Math.floor(c.fx), Math.floor(c.fy)))
  },
  pinchStart: () => fx.endHold(),
  pressMove(p) {
    // Holding the heart: the pointer may wander anywhere over it (its glow
    // too). Only leaving the heart turns the press into a drag of the wall.
    if (!fx.hold) return
    const c = toCell(cam, p.x, p.y)
    if (isHeartArea(Math.floor(c.fx), Math.floor(c.fy))) return 'hold'
    fx.endHold()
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
  // The game takes taps on the wall (through flights.onPress): no drag, no skip.
  if (flights.flight?.sync) return
  flights.skip()
  fx.wakeAudio()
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
  // The heart, tapped or let go after a hold (canvas/heartFx.ts): a hold is
  // play, so the heart's card stays closed; a short tap goes on to open it.
  if (fx.release(wasTap)) return true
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
  const before = `${fx.hover}|${zoneTip?.id ?? ''}`
  // The heart notices the visitor at once: a beat as the pointer arrives.
  fx.pointerOnHeart(onHeart)
  zoneTip = closedId ? { id: closedId, x: p.x, y: p.y, until: Infinity } : null
  pointerAt = p
  if (closedId || before !== `${fx.hover}|${zoneTip?.id ?? ''}`) requestDraw()
}

function onPointerLeave() {
  if (pointerAt) {
    pointerAt = null
    fx.hover = false
    zoneTip = null
    requestDraw()
  }
  if (props.placing && gestures.count === 0) emit('hover', null)
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  flights.skip()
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
  if (flights.flight) {
    flights.skip()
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
  fx.endHold()
  flights.skip(false)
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
      fx.queueBeat(at)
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
  if (!still()) fx.lastBeat = performance.now() + 300
  requestDraw()
}, { immediate: true })

// The sound switched on (a click, so audio may start): one soft beat says hello.
watch(() => props.sound, (on) => {
  if (!on) return
  fx.soundOn()
})

// Effects off: waves already on their way are dropped, not paused.
watch(() => props.effects, (on) => {
  if (!on) {
    pulses.length = 0
    fx.clear()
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
