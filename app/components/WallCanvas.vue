<script setup lang="ts">
import { cellsOf, HEART, isHeart, isHeartArea, WALL_SIZE, ZONES, zoneOfCell } from '~/shared/wall'
import { readMine } from '~/shared/mine'
import type { WallFrame } from '~/composables/useWall'
import type { CommunityShape } from '~/composables/useCommunities'
import { outlineOf } from '~/shared/perimeter'
import { beatShape, smooth } from '~/canvas/motion'
import { COLORS, PIXEL_FONT } from '~/canvas/art'
import { lap, type View } from '~/canvas/bench'
import { createGestures, keyGesture, wheelGesture } from '~/canvas/input'
import { createPhotos } from '~/canvas/photos'
import { framesNear, indexFrames, type CellBox, type FrameIndex } from '~/canvas/chunks'
import { createTiles } from '~/canvas/tiles'
import { createHeartFx, type HeartFrame } from '~/canvas/heartFx'
import { boxInRoom, boxView, centerOn as centerCam, clampCenter, clampScale, createCamera, fitSquarePx, heartFitPx, panBy, revealAbove, toCell, viewOf, zoomAt as zoomCam, type Camera, type Room } from '~/canvas/camera'
import { makeScene, prune, type Ring } from '~/canvas/layers/scene'
import { drawClosed, drawEdge, drawFence, drawGround, drawVessels, drawVesselsOver, openArea } from '~/canvas/layers/grid'
import { drawFrames, drawFresh, FRESH_MS, type Face } from '~/canvas/layers/frames'
import { drawHints, drawMarks, drawZones } from '~/canvas/layers/overlays'
import { bloodSpent, drawBlood, drawBoomFlash, drawDrops, drawHeart, drawHoldEdge, drawLocket, dropSpent, heartOnScreen } from '~/canvas/layers/heart'
import { BEAT_SHOW, collectRings, drawRingLight, drawRings, drawSplashes, pulseSpent, waveSpent, type Pulse } from '~/canvas/layers/waves'
import { createLifts } from '~/canvas/lifts'
import { COMMUNITY_LOOSE_PX, COMMUNITY_PICK_PX, drawCommunities, drawPatches, type PatchInput } from '~/canvas/layers/communities'
import { CEREMONY_MS, drawCeremony, drawJoy, JOY_MS } from '~/canvas/layers/ceremony'
import { createFlights, type Finale, type FlightTarget } from '~/canvas/flight'
import { drawFlight, drawFlightGlow } from '~/canvas/layers/flight'
import { createMonument } from '~/canvas/monument'
import { drawMonument, drawMonumentHud, drawMonumentPlate, drawTileFace } from '~/canvas/layers/monument'
import { createUnion, type UnionGroup } from '~/canvas/union'
import { drawUnion, drawUnionTop, pictureShown } from '~/canvas/layers/union'
import type { StageGeo, StageLook } from '~/canvas/stage'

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
  /** The free cell whose card is open: the pewter rim of a selected frame round it. */
  pickedCell?: { x: number; y: number } | null
  initialCellPx?: number
  /** Tint the prestige zones and outline their borders. Off: one plain wall. */
  showZones?: boolean
  /** Rings not on sale yet: hatched, fenced off and labelled. */
  closed?: ClosedZone[]
  /** Frames this visitor bought (remembered in the browser): new ones do not pulse for them. */
  mine?: number[]
  /** A frame just bought by this visitor: it gets its own gold heartbeat. */
  celebrate?: number | null
  /** A frame just bought whose deed is still being sealed (useDeed): its cell stays empty until the finale drops it there. */
  unborn?: number | null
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
   * Named communities: their outlines and pictures. Far out (no faces to see)
   * each is one picture, raised under the pointer, and a tap on one picks the
   * whole community.
   */
  communities?: CommunityShape[]
  /** The community lit on the wall (a member's card or its plate is open): its whole edge glows; far out it is raised. */
  communityId?: number | null
  /** The community picked in the Communities panel: its whole edge in the spotlight yellow. */
  spotCommunity?: number | null
}>(), { communities: () => [], communityId: null, spotCommunity: null, fitHeart: false, effects: true, sound: false, ceremonySound: true, heartActive: false, highlightZone: null, spotlight: null, suggest: () => [], mine: () => [], celebrate: null, unborn: null, selectedId: null, placing: false, ghost: null, ghostSize: 1, pickedCell: null, initialCellPx: 32, showZones: false, closed: () => [] })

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

// The frames by chunk of the wall (app/canvas/chunks.ts), rebuilt when the list changes,
// and the far view kept in pictures (app/canvas/tiles.ts).
let index: FrameIndex<WallFrame> = indexFrames([])
let indexedFrom: readonly WallFrame[] | null = null
function frameIndex() {
  if (props.frames !== indexedFrom) {
    index = indexFrames(props.frames)
    indexedFrom = props.frames
  }
  return index
}
const tiles = createTiles((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }))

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
  finaleLive: () => monument.active || union.active,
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

  const now = performance.now()
  flights.step(now)
  monument.step(now)
  union.step(now)
  // Far out the community under the pointer rises off the wall, and the lit one.
  const lifting = lifts.step([hoveredCommunity(), props.communityId], now, still())
  // The heart's beats, glow, shake and pump for this frame (canvas/heartFx.ts).
  const hf = fx.step(now)
  const dt = (now - fx.lastBeat) / 1000
  // The frame that falls in the purchase finale shows its photo once it has come.
  if (monument.active && !facePhoto && face?.photoUrl && photos.get(face.photoUrl)) paintTile()
  // The purchase finale or the flight with the wall tilted: the 3D stage covers this canvas.
  let heartVisible = true
  if (!paintStage(now, hf, dt)) {
    stage.value?.hide()
    heartVisible = paintFlat(ctx, now, hf, dt)
  }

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
  } else if (flights.active || monument.active || union.active || lifting) {
    requestDraw()
  } else if (still()) {
    if ((!calm() && fresh.size) || ceremony || zoneTip) sleepTimer = setTimeout(requestDraw, 1000)
  } else if (pulses.length || fx.moving() || fresh.size || ceremony || zoneTip || (heartVisible && dt < BEAT_SHOW)) {
    requestDraw()
  } else {
    sleepTimer = setTimeout(requestDraw, Math.max(16, fx.lastBeat + hf.pace * 1000 - now))
  }

  emit('view', viewOf(cam))
}

/** The wall on this canvas, as usual (the purchase finale's flat parts too). True when the heart is on screen. */
function paintFlat(ctx: CanvasRenderingContext2D, now: number, hf: HeartFrame, dt: number): boolean {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const { width, height } = cam
  ctx.fillStyle = COLORS.outside
  ctx.fillRect(0, 0, width, height)
  if (hf.shake > 0.05) ctx.translate((Math.random() * 2 - 1) * hf.shake, (Math.random() * 2 - 1) * hf.shake)
  const sc = paintWall(ctx, cam, dpr, now, hf, dt)
  // Over the screen: the explosion's flash, the joy's, the red edge of a long hold.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!still() && fx.boom && hf.boomK < 0.6) drawBoomFlash(ctx, sc, hf.boomK / 0.6)
  if (fx.joy) {
    const k = (now - fx.joy.at) / JOY_MS
    if (k >= 1) fx.joy = null
    else if (k >= 0 && !still()) drawJoy(ctx, sc, fx.joy, k)
  }
  if (!still() && fx.hold && hf.hk > 0.05) drawHoldEdge(ctx, sc, hf.hk)
  // "Heartbeat #N" at the end of the purchase finale, over everything (canvas/layers/monument.ts).
  const look = monument.look
  if (look) drawMonumentPlate(ctx, look.t, width, height, faceNumber, monument.plan?.finale === 'gift')
  // The union finale's seal and the community's name (canvas/layers/union.ts).
  if (union.look && union.plan) drawUnionTop(ctx, sc, { plan: union.plan, look: union.look })
  lap('top')
  return heartOnScreen(sc)
}

/** How dark the far wall gets, at 0, 0.3 and 0.62 of the way down to the anchor (clear from 0.85): the finale's, the flight's (lighter: the frame ahead shows). */
const MONUMENT_FOG = [1, 0.9, 0.3] as const
const FLIGHT_FOG = [0.85, 0.6, 0.18] as const

/**
 * The wall on the 3D stage (WallMonument.vue), if the purchase finale or the
 * flight has it tilted now; then the finale's flash and grit over it. False
 * when the wall lies flat (or the stage is not there): it is drawn flat then.
 */
function paintStage(now: number, hf: HeartFrame, dt: number): boolean {
  const mLook = monument.look, mPlan = monument.plan
  if (mLook?.tilted && mPlan) {
    if (!paintTilted(mPlan, mLook, MONUMENT_FOG, now, hf, dt)) return false
    const hud = stage.value?.hudContext()
    if (hud && !still()) drawMonumentHud(hud, mLook, mPlan.W, mPlan.H)
    return true
  }
  const fLook = flights.look, fPlan = flights.plan
  return !!(fLook?.tilted && fPlan && paintTilted(fPlan, fLook, FLIGHT_FOG, now, hf, dt))
}

/**
 * The wall tilted (canvas/monument.ts, canvas/flight.ts): drawn on the stage's
 * plane, turned round the anchor so that what matters lies straight ahead (the
 * heart for the finale, the frame for the flight) and fading into the dark far
 * away; the stage tilts it and stands on it what the moment has (the heart and
 * the frame in the air, the pillar of light). False when the stage is not there.
 */
function paintTilted(geo: StageGeo, look: StageLook, fog: readonly number[], now: number, hf: HeartFrame, dt: number): boolean {
  const target = stage.value?.place(look, { calm: calm(), still: still() })
  if (!target) return false
  const { ctx, dpr: pdpr } = target
  ctx.setTransform(pdpr, 0, 0, pdpr, 0, 0)
  ctx.fillStyle = COLORS.outside
  ctx.fillRect(0, 0, geo.PW, geo.PH)
  ctx.translate(geo.AX, geo.AY)
  ctx.rotate(look.theta)
  ctx.translate(-geo.R, -geo.R)
  planeCam.cx = look.cx
  planeCam.cy = look.cy
  planeCam.s = look.s
  planeCam.width = planeCam.height = 2 * geo.R
  paintWall(ctx, planeCam, pdpr, now, hf, dt)
  // Far away the wall fades into the dark (on the plane, so what stands on it stays bright).
  if (look.fog > 0) {
    ctx.setTransform(pdpr, 0, 0, pdpr, 0, 0)
    const g = ctx.createLinearGradient(0, 0, 0, geo.AY)
    g.addColorStop(0, `rgba(7, 5, 10, ${fog[0]! * look.fog})`)
    g.addColorStop(0.3, `rgba(7, 5, 10, ${fog[1]! * look.fog})`)
    g.addColorStop(0.62, `rgba(7, 5, 10, ${fog[2]! * look.fog})`)
    g.addColorStop(0.85, 'rgba(7, 5, 10, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, geo.PW, geo.AY)
  }
  return true
}
/** The tilted wall's camera: the cell at the middle of a square round the anchor. */
const planeCam = createCamera(1)

/**
 * The wall itself, layer by layer, with `view` as its camera: this canvas's
 * own, or the purchase finale's plane. `pdpr`: the pixel ratio drawn at.
 */
function paintWall(ctx: CanvasRenderingContext2D, view: Camera, pdpr: number, now: number, hf: HeartFrame, dt: number) {
  // The heart still beats once for a flight or the finale with the effects off.
  const b = still() && !flights.active && !monument.active && !union.active ? 0 : beatShape(dt)
  const sc = makeScene(view, openArea(new Set(props.closed.map((c) => c.id))), b, calm())
  const hasClosed = props.closed.length > 0

  // The wall, the warmth round the heart and seams (canvas/layers/grid.ts).
  drawGround(ctx, sc)
  lap('ground')

  // Rings: red from the heart on every beat, the visitor's waves, light pink
  // from every new frame bought by someone else (canvas/layers/waves.ts).
  let rings: Ring[] = []
  if (!still()) {
    prune(fx.waves, (w) => waveSpent(w, now))
    prune(pulses, (p) => pulseSpent(sc, p, now))
    rings = collectRings(sc, { dt, waves: fx.waves, pulses, now })
    drawRings(ctx, sc, rings)
  }
  lap('rings')

  if (hasClosed) drawClosed(ctx, sc)
  drawVessels(ctx, sc, hasClosed)
  // Blood from the heart down the vessels (canvas/layers/heart.ts). Far out
  // (sc.far) the frames would hide it: then it runs over them, further down.
  const bleeding = fx.bloods.length > 0 && !still()
  if (bleeding) prune(fx.bloods, (bl) => bloodSpent(sc, bl, now))
  if (bleeding && !sc.far) drawBlood(ctx, sc, fx.bloods, now)

  if (hasClosed) drawFence(ctx, sc)
  if (!sc.far) drawSplashes(ctx, sc, rings)
  drawEdge(ctx, sc)
  lap('vessels')

  // Frames (canvas/layers/frames.ts); the new ones among them get lit further up.
  // Far out, from pictures (canvas/tiles.ts), with the frames that change by themselves
  // drawn live over them; closer in, only the chunks on screen (canvas/chunks.ts).
  const spot = props.spotlight
  const idx = frameIndex()
  const live = new Set(fresh.keys())
  if (props.selectedId !== null) live.add(props.selectedId)
  const fPlan = flights.plan, fLook = flights.look
  if (fPlan?.id != null) live.add(fPlan.id)
  if (monument.plan?.id != null) live.add(monument.plan.id)
  if (props.unborn !== null) live.add(props.unborn)
  // The flight's marks (canvas/layers/flight.ts): the light's foot round its frame goes under the frames.
  const fInput = fPlan && fLook
    ? { plan: fPlan, look: fLook, frame: fPlan.id != null ? idx.byId.get(fPlan.id) ?? null : null, near: (box: CellBox) => framesNear(idx, box), photo: (url: string) => photos.get(url), still: still() }
    : null
  if (fInput) drawFlightGlow(ctx, sc, fInput)
  const tiled = tiles.draw(ctx, sc, { index: idx, spot, live, dpr: pdpr })
  const lit = drawFrames(ctx, sc, {
    frames: tiled ? [...live].flatMap((id) => idx.byId.get(id) ?? []) : framesNear(idx, sc),
    mine: props.mine.length ? new Set(props.mine) : null,
    spot,
    selectedId: props.selectedId,
    rings,
    hidden: monument.active || flights.active || props.unborn !== null
      ? (id) => id === props.unborn || !!monument.frameLook(id, now) || flights.hides(id)
      : null,
    photo: (url) => photos.get(url),
    fresh,
    now,
  })
  for (const [id, at] of fresh) if (now - at > FRESH_MS) fresh.delete(id)
  // The purchase finale on the wall: the empty cell, then the frame landed and
  // its neighbours jumping (canvas/layers/monument.ts). The heart's own frame
  // lands in the locket: over the heart, further down.
  const mLook = monument.look, mPlan = monument.plan
  const mInput = mLook && mPlan
    ? { plan: mPlan, look: mLook, face, near: (box: CellBox) => framesNear(idx, box), photo: (url: string) => photos.get(url), still: still() }
    : null
  const inLocket = !!mPlan && isHeart(mPlan.x, mPlan.y, mPlan.size)
  if (mInput && !inLocket) drawMonument(ctx, sc, mInput)
  // Far out each community is one picture over its frames (canvas/layers/communities.ts); a filter needs the frames themselves.
  const uPlan = union.plan, uLook = union.look
  const patches: PatchInput = {
    communities: spot ? [] : props.communities,
    photo: (url) => photos.get(url),
    raised: lifts.of,
    shown: (id) => (uPlan && uLook && uPlan.id === id ? pictureShown(uPlan, uLook.t) : 1),
  }
  drawPatches(ctx, sc, patches)
  lap('frames')

  // Far out the frames cover the seams: the vessels, the blood, the beat's
  // light and its spray on the fence go over them, thicker and brighter
  // (canvas/layers/grid.ts, heart.ts, waves.ts).
  if (sc.far) {
    drawVesselsOver(ctx, sc, spot ? 0.45 : 1)
    if (bleeding) drawBlood(ctx, sc, fx.bloods, now)
    drawRingLight(ctx, sc, rings)
    drawSplashes(ctx, sc, rings)
  }
  lap('over')

  // The zones over the frames: the switch, the zone lit from Prices (canvas/layers/overlays.ts).
  drawZones(ctx, sc, { show: props.showZones, highlight: props.highlightZone })
  lap('zones')

  // Suggested free cells and the filter's rims (canvas/layers/overlays.ts).
  drawHints(ctx, sc, { frames: spot ? [...spot.ids].flatMap((id) => idx.byId.get(id) ?? []) : [], suggest: props.suggest, spot })
  lap('hints')

  // Communities: the raised ones far out, the lit one's outline close up (canvas/layers/communities.ts).
  drawCommunities(ctx, sc, uPlan ? { ...patches, communities: [] } : { ...patches, communities: props.communities, raised: spot ? () => 0 : lifts.of }, props.communityId, props.spotCommunity)
  lap('communities')

  drawFresh(ctx, sc, lit)

  // The flight's frame: marked, then hopping, its neighbours jumping (canvas/layers/flight.ts).
  if (fInput) drawFlight(ctx, sc, fInput)
  lap('fresh')

  // The heart: always beating. Its owner, once there is one, in the locket on it (canvas/layers/heart.ts).
  const owner = props.frameAt(HEART_CELL0.x, HEART_CELL0.y)
  if (heartOnScreen(sc)) {
    drawHeart(ctx, sc, { beat: still() ? b : Math.max(b, hf.boomBeat), stir: hf.stir, pump: hf.pump })
    if (owner && !monument.frameLook(owner.id, now)) drawLocket(ctx, sc, owner, owner.id === props.selectedId, (url) => photos.get(url))
  }
  if (mInput && inLocket) drawMonument(ctx, sc, mInput)
  lap('heart')
  // No labels round the heart (09.12.2026): its price is in Prices, its pace (bpm) in Live.

  // A frame this visitor just bought: a gold rim and rings (canvas/layers/ceremony.ts).
  if (ceremony && now - ceremony.at > CEREMONY_MS) ceremony = null
  drawCeremony(ctx, sc, { frames: props.frames, ceremony, spot, still: still(), now })
  // A community just named: the blood joins its frames, all else in the dark (canvas/layers/union.ts).
  if (uPlan && uLook) {
    drawUnion(ctx, sc, { plan: uPlan, look: uLook, loops: unionLoops, frame: (id) => idx.byId.get(id) ?? null, photo: (url) => photos.get(url), still: still() })
  }
  lap('ceremony')

  // Closed-ring labels (only on demand), the free cell whose card is open and
  // the ghost of the frame being placed (canvas/layers/overlays.ts).
  if (zoneTip && now > zoneTip.until) zoneTip = null
  drawMarks(ctx, sc, { highlightZone: props.highlightZone, closed: props.closed, tip: zoneTip, cx: view.cx, cy: view.cy, ghost: props.ghost, picked: props.pickedCell })
  // The explosion's drops, the finale's dust and confetti.
  prune(fx.drops, (p) => still() || dropSpent(p, now))
  drawDrops(ctx, sc, fx.drops, now)
  return sc
}

function zoomAt(px: number, py: number, factor: number) {
  zoomCam(cam, px, py, factor)
  requestDraw()
}

function zoomBy(factor: number) {
  zoomAt(cam.width / 2, cam.height / 2, factor)
}

function centerOn(x: number, y: number, cellPx?: number) {
  skipFlights()
  centerCam(cam, x, y, cellPx)
  requestDraw()
}

/**
 * The flight to a frame over the tilted wall, and its landing
 * (app/canvas/flight.ts); its marks on the wall are canvas/layers/flight.ts. A
 * frame just bought or a gift just opened has the purchase finale instead
 * (app/canvas/monument.ts). Both tilt the wall on the 3D stage
 * WallMonument.vue; the wall on it is drawn here (paintTilted).
 */
const flights = createFlights({
  cam,
  heart: fx,
  still,
  reduced: () => prefersStill,
  stage(plan) {
    if (plan) stage.value?.prepare(plan, dpr)
    else stage.value?.release()
  },
  redraw: () => requestDraw(),
  listen(on) {
    if (on) {
      window.addEventListener('keydown', flights.onKey, true)
      window.addEventListener('pointerdown', flights.onPress, true)
    } else {
      window.removeEventListener('keydown', flights.onKey, true)
      window.removeEventListener('pointerdown', flights.onPress, true)
    }
  },
})

/** What WallMonument.vue exposes. */
interface Stage {
  prepare(geo: StageGeo, dpr: number): void
  tileCanvas(): { ctx: CanvasRenderingContext2D; size: number } | null
  place(look: StageLook, o: { calm: boolean; still: boolean }): { ctx: CanvasRenderingContext2D; dpr: number } | null
  hudContext(): CanvasRenderingContext2D | null
  hide(): void
  release(): void
}
const stage = ref<Stage | null>(null)
/** The finale's frame as it will show, whether the tile that falls has its photo yet, its heartbeat number. */
let face: Face | null = null
let facePhoto = false
let faceNumber: number | null = null

const monument = createMonument({
  cam,
  heart: fx,
  still,
  reduced: () => prefersStill,
  celebrate: (f, now) => celebrate(f, now),
  stage(plan) {
    if (!plan) {
      stage.value?.release()
      return
    }
    stage.value?.prepare(plan, dpr)
    paintTile()
  },
  redraw: () => requestDraw(),
  listen(on) {
    if (on) {
      window.addEventListener('keydown', monument.onKey, true)
      window.addEventListener('pointerdown', monument.onPress, true)
    } else {
      window.removeEventListener('keydown', monument.onKey, true)
      window.removeEventListener('pointerdown', monument.onPress, true)
    }
  },
})

/** A community of the visitor's has its name: the blood joins its frames, a seal comes down on it (canvas/union.ts). */
const union = createUnion({
  cam,
  heart: fx,
  still,
  reduced: () => prefersStill,
  redraw: () => requestDraw(),
  listen(on) {
    if (on) {
      window.addEventListener('keydown', union.onKey, true)
      window.addEventListener('pointerdown', union.onPress, true)
    } else {
      window.removeEventListener('keydown', union.onKey, true)
      window.removeEventListener('pointerdown', union.onPress, true)
    }
  },
})
let unionLoops: readonly number[][] = []
/** Plays it for a group, its head first; true once it is over. */
function unite(group: UnionGroup): Promise<boolean> {
  skipFlights(false)
  unionLoops = outlineOf(group.cells)?.loops ?? []
  return union.play(group)
}

/** The frame that falls in the finale: its face on the stage's tile (a gift: its chest), again once its photo has come. */
function paintTile() {
  const plan = monument.plan
  const t = plan && stage.value?.tileCanvas()
  if (!plan || !t) return
  const wrapped = plan.finale !== 'birth'
  drawTileFace(t.ctx, t.size, face, wrapped, (url) => photos.get(url))
  facePhoto = wrapped || !face?.photoUrl || !!photos.get(face.photoUrl)
}

/** A flight's target; for the finale, what the page knows of the frame (one bought a moment ago may not be on the wall's list yet). */
type FlyTarget = FlightTarget & Partial<Pick<WallFrame, 'number' | 'color' | 'ink' | 'initials' | 'photoUrl'>>

function flyTo(target: FlyTarget, finale: Finale = 'select'): Promise<boolean> {
  stopGlide()
  union.skip(false)
  if (finale === 'select') {
    monument.skip(false)
    return flights.flyTo(target)
  }
  flights.skip(false)
  const known = target.id != null ? frameIndex().byId.get(target.id) : undefined
  face = known ?? (target.color
    ? { color: target.color, ink: target.ink ?? '#FFFFFF', initials: target.initials ?? '', photoUrl: target.photoUrl ?? null }
    : null)
  faceNumber = known?.number ?? target.number ?? null
  return monument.play(target, finale)
}

/** Any flight or finale ends now, the view on its frame; `arrived` false: something else replaces it. */
function skipFlights(arrived = true) {
  stopGlide()
  flights.skip(arrived)
  monument.skip(arrived)
  union.skip(arrived)
}

// A card covers part of the screen, a phone's its bottom, a wide screen's its
// right side: the view glides (a third of a second; at once when still) so what
// the card is about, a frame or a whole community, shows in the room left.
let glideRaf = 0
function stopGlide() {
  if (glideRaf) cancelAnimationFrame(glideRaf)
  glideRaf = 0
}
function reveal(x: number, y: number, size: number, top: number, bottom: number) {
  const to = revealAbove(cam, y, size, top, bottom)
  if (to !== null) glideTo(cam.cx, to)
}
function revealBox(box: { x0: number; y0: number; x1: number; y1: number }, room: Partial<Room>) {
  const to = boxInRoom(cam, box, { left: 0, top: 0, right: cam.width, bottom: cam.height, ...room })
  if (to) glideTo(to.x, to.y, to.s)
}
function glideTo(x: number, y: number, s = cam.s) {
  if (flights.flight || monument.active || union.active) return
  stopGlide()
  const { cx, cy, s: s0 } = cam
  if (still()) {
    centerCam(cam, x, y, s)
    requestDraw()
    return
  }
  const t0 = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / 320), k = smooth(t)
    centerCam(cam, cx + (x - cx) * k, cy + (y - cy) * k, s0 + (s - s0) * k)
    requestDraw()
    glideRaf = t < 1 ? requestAnimationFrame(step) : 0
  }
  glideRaf = requestAnimationFrame(step)
}

/** The visitor's own frame has arrived without the finale's own celebration: the fanfare, and the joy from its center. */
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
 * The community a far-out tap meant: the one under it, or with tiny cells the
 * nearest within a few screen pixels. Null when there is none. With a filter on
 * the pictures are away: a tap picks one only where no frame can be told apart.
 */
function communityNear(fx: number, fy: number): number | null {
  if (cam.s >= (props.spotlight ? COMMUNITY_LOOSE_PX : COMMUNITY_PICK_PX) || !props.communities.length) return null
  if (cam.s >= COMMUNITY_LOOSE_PX) return props.frameAt(Math.floor(fx), Math.floor(fy))?.community ?? null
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

/** Communities rising off the wall and lying down again (canvas/lifts.ts). */
const lifts = createLifts()
/** The community a click under the mouse would pick, far out. */
function hoveredCommunity(): number | null {
  const p = pointerAt
  if (!p || props.placing || props.spotlight || gestures.count) return null
  const { fx, fy } = toCell(cam, p.x, p.y)
  return isHeartArea(Math.floor(fx), Math.floor(fy)) ? null : communityNear(fx, fy)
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
  if (!benching) skipFlights(false)
  benching = true
  cam.cx = v.cx
  cam.cy = v.cy
  cam.s = clampScale(v.s)
  const t = performance.now()
  draw()
  return performance.now() - t
}

const viewport = () => ({ w: cam.width, h: cam.height })

defineExpose({ zoomBy, centerOn, centerOnHeart, fitZone, fitBox, flyTo, unite, reveal, revealBox, deedSound: fx.deedSound, benchRender, viewport })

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
  skipFlights()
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
      updateHover(p, x, y)
      const community = hoveredCommunity()
      canvas.value.style.cursor = community || props.frameAt(x, y) || isHeartArea(x, y) ? 'pointer' : 'grab'
      if (community !== overCommunity) {
        overCommunity = community
        requestDraw()
      }
    }
    return
  }
  gestures.move(e.pointerId, p)
}

function onPointerUp(e: PointerEvent) {
  releaseType = e.pointerType
  gestures.up(e.pointerId, localPos(e))
}

/**
 * A finger lifted. Phones send a click after it, wherever it was: by then a
 * card's sheet may have come up right there, and its button would be pressed.
 * The pointer events have done it all, so there is no click; a field being
 * typed in still lets go, as it would have.
 */
function onTouchEnd(e: TouchEvent) {
  if (e.cancelable) e.preventDefault()
  const el = document.activeElement
  if (el instanceof HTMLElement && el !== canvas.value) el.blur()
}

/** A pointer went up. True when a heart hold took the gesture. */
function onRelease(p: { x: number; y: number }, wasTap: boolean): boolean {
  // The heart, tapped or let go after a hold (canvas/heartFx.ts): a hold is
  // play, so the heart's card stays closed; a short tap goes on to open it.
  if (fx.release(wasTap)) return true
  if (wasTap) {
    const { fx, fy } = toCell(cam, p.x, p.y)
    const community = props.placing ? null : communityNear(fx, fy)
    if (props.placing) {
      emit('pick', topLeftFor(fx, fy))
    } else if (community !== null) {
      // Far out a community is one picture: a tap on it picks all of it.
      emit('community', community)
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

/** The community under the pointer at its last move: a new one is drawn raised. */
let overCommunity: number | null = null

function onPointerLeave() {
  if (pointerAt) {
    pointerAt = null
    overCommunity = null
    fx.hover = false
    zoneTip = null
    requestDraw()
  }
  if (props.placing && gestures.count === 0) emit('hover', null)
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  skipFlights()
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
  if (flights.flight || monument.active || union.active) {
    skipFlights()
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') return
  }
  const g = keyGesture(e.key)
  if (!g) return
  stopGlide()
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
})

onBeforeUnmount(() => {
  stopGlide()
  if (recount) clearInterval(recount)
  if (sleepTimer) clearTimeout(sleepTimer)
  fx.endHold()
  skipFlights(false)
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
    // Only other people's frames pulse; yours, and a gift you just gave, get their own ceremony.
    if (f.number === null || mineSet.has(f.id) || f.id === props.unborn) continue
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
  () => [props.selectedId, props.unborn, props.placing, props.mine, props.heartActive, props.highlightZone, props.frames, props.showZones, props.closed, props.spotlight, props.suggest,
    props.communities, props.communityId, props.spotCommunity,
    props.ghost?.x, props.ghost?.y, props.ghost?.size, props.ghost?.valid, props.pickedCell?.x, props.pickedCell?.y],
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
      @touchend="onTouchEnd"
      @pointerleave="onPointerLeave"
      @contextmenu.prevent
      @keydown="onKey"
    />
    <WallMonument ref="stage" />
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
