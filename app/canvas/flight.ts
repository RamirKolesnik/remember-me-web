/**
 * The flight to a frame (search, its link, "See it on the wall"): the view
 * closes in on the heart, the heart beats and sends a drop of blood along the
 * vessels to the frame; the view follows it, zooming out on long ways. Then
 * the arrival: a ring from the cell and, for a frame just bought, the photo
 * comes out of the light ("birth"); for a gift just opened, the lid flies off
 * the box ("unwrap"). Esc, Space, Enter, a tap or the wheel skip to the end.
 *
 * createFlights(deps) holds the flight and the arrival, plans a flight
 * (planFlight), moves the camera along it once a frame (step), skips it on a
 * key or a press, and says how the flight's frame looks (finaleState). The
 * drawing is layers/flight.ts. A purchase or a gift ends in the "wake the
 * heart" game: its state rides on the flight (SyncState), its logic is the
 * component's (deps.game) for now. Covered by tests/canvasFlight.test.ts.
 */
import { HEART, isHeart } from '../shared/wall.ts'
import { pointAt, routeTo, smoothZoom, type Route } from '../shared/flight.ts'
import { clamp, cruise, wayAt, wayScale } from './motion.ts'
import { clampCenter, clampScale, heartFitPx, type Camera } from './camera.ts'

export type Finale = 'select' | 'birth' | 'unwrap'
export interface FlightTarget { id?: number | null; x: number; y: number; size: number }

/** The "wake the heart" game's state (see the game in WallCanvas.vue). */
export interface SyncState {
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

export interface Flight {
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
  /** A purchase or a gift: the "wake the heart" game at the end. */
  sync: SyncState | null
  /** Its view: the whole way, heart and frame both in sight. */
  syncView: { x: number; y: number; s: number }
  done: (arrived: boolean) => void
}

/** After the arrival: the lit way fades, the ring spreads, the finale plays. */
export interface Arrival { id: number | null; x: number; y: number; size: number; finale: Finale; route: Route; at: number }

export const ARRIVE_MS = 1800
/**
 * Timing (owner, 09.12.2026: slower, so a visitor sees what happens). A frame
 * just bought or a gift just opened: ~14 s in all (20 s before 09.12 evening) — the view settles on the
 * heart, a drop falls onto it, an impulse runs through it, then the blood
 * leaves slowly and the view follows it. Search, Live, a link: 7-9 s (09.12: faster).
 * Any key, click or tap (a drag or a pinch on a phone) skips to the end.
 */
export const FALL_MS = 1500
export const IMPULSE_MS = 1050
export const FINALE_MS = { select: 0, birth: 1000, unwrap: 1100 }
export const BUY_TOTAL_MS = 14000
/** A purchase rests on the heart this long before the drop falls. */
export const SETTLE_MS = 400
/** From the widest view (the whole way) in to the frame, for a purchase. */
export const BUY_ZOOM_IN_MS = 1550

/** The view's center for a frame: the heart's own center for the heart. */
export const centerOf = (f: { x: number; y: number; size: number }) =>
  isHeart(f.x, f.y, f.size) ? { x: HEART.cx, y: HEART.cy } : { x: f.x + f.size / 2, y: f.y + f.size / 2 }

/** The view at the frame, once the flight is over. */
export const endScale = (cam: Camera, size: number) => clampScale(Math.min(48, (Math.min(cam.width, cam.height) * 0.6) / size))

/** Plans a flight from the camera as it is now to the target; t0 is its start. */
export function planFlight(cam: Camera, target: FlightTarget, finale: Finale, t0: number): Omit<Flight, 'done'> {
  const sEnd = endScale(cam, target.size)
  const { x: tx, y: ty } = centerOf(target)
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
  return {
    id: target.id ?? null, x: target.x, y: target.y, size: target.size, finale, route,
    t0, aEnd, fallEnd, beatEnd, bEnd, cEnd, fall, zoomToHeart, sHeart, sEnd,
    sClose, sPeak, mid, pace, zoomToFrame, sync: null, syncView,
  }
}

/** How the flight's frame shows now: hidden before a birth, still wrapped before an unwrap. */
export interface FinaleState { hide?: boolean; box?: boolean; k?: number; kind?: Finale }

export interface FlightDeps {
  cam: Camera
  /** The heart's beat clock and its drop sound (canvas/heartFx.ts). */
  heart: { lastBeat: number; dropSound(): void }
  /** The visitor's own frame has arrived (or the flight to it was skipped): the celebration. */
  celebrate(f: { x: number; y: number; size: number }, now: number): void
  redraw(): void
  /** The system asks for less motion: no flight, the view jumps to the frame. */
  reduced(): boolean
  /** Window listeners for onKey / onPress: on while a flight is on. */
  listen(on: boolean): void
  /** The "wake the heart" game at the end of a purchase or a gift. */
  game: {
    /** Runs the game a frame, once the drop has reached the frame; it calls land() when it is over. */
    step(f: Flight, now: number): void
    /** A press anywhere during the game. */
    press(e: PointerEvent): void
    /** Space or Enter during the game. */
    beat(): void
  }
  now?: () => number
  later?: (fn: () => void, ms: number) => void
}

export type Flights = ReturnType<typeof createFlights>

export function createFlights(deps: FlightDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())
  const later = deps.later ?? ((fn: () => void, ms: number) => { setTimeout(fn, ms) })
  let flight: Flight | null = null
  let arrival: Arrival | null = null

  /** Puts the view on the frame. */
  function atFrame(f: Flight) {
    const c = centerOf(f)
    cam.cx = c.x; cam.cy = c.y; cam.s = f.sEnd
  }

  function stop() {
    flight = null
    deps.listen(false)
  }

  function flyTo(target: FlightTarget, finale: Finale = 'select'): Promise<boolean> {
    skip(false)
    arrival = null
    // The flight answers the visitor's own action: it plays with the effects
    // off too. Only the system's "reduce motion" skips it.
    if (deps.reduced() || !cam.width) {
      const c = centerOf(target)
      cam.cx = c.x; cam.cy = c.y; cam.s = endScale(cam, target.size)
      clampCenter(cam)
      deps.redraw()
      return Promise.resolve(true)
    }
    const plan = planFlight(cam, target, finale, now())
    return new Promise((resolve) => {
      flight = { ...plan, done: resolve }
      deps.listen(true)
      deps.redraw()
    })
  }

  /** Ends the flight now: the view jumps to the frame. `arrived` false: a new flight replaces it. */
  function skip(arrived = true) {
    const f = flight
    if (!f) return
    stop()
    if (arrived) {
      atFrame(f)
      clampCenter(cam)
    }
    arrival = null
    if (arrived && f.finale !== 'select' && !f.sync?.doneAt) deps.celebrate(f, now())
    deps.redraw()
    f.done(arrived)
  }

  /** The game is over: the view on the frame, the flight done. */
  function land(f: Flight) {
    stop()
    atFrame(f)
    f.done(true)
  }

  /** Moves the view along the flight, once a frame before drawing. */
  function step(t1: number) {
    if (arrival && t1 - arrival.at >= ARRIVE_MS) arrival = null
    const f = flight
    if (!f) return
    const t = t1 - f.t0
    if (t < f.aEnd) {
      // A purchase rests on the heart a moment before the drop falls.
      const settle = f.fall ? f.aEnd - SETTLE_MS : f.aEnd
      const v = f.zoomToHeart.at(cruise(Math.min(1, t / settle), 0.35))
      cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
    } else if (t < f.beatEnd) {
      cam.cx = HEART.cx; cam.cy = HEART.cy; cam.s = f.sHeart
      // The heart beats as the view arrives, or when the drop lands on it.
      if (t >= f.fallEnd && heart.lastBeat < f.t0 + f.fallEnd - 1) {
        heart.lastBeat = f.t0 + f.fallEnd
        if (f.fall) heart.dropSound()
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
      // A purchase or a gift: the "wake the heart" game, then in to the frame.
      deps.game.step(f, t1)
      return
    } else if (t < f.cEnd) {
      // The drop has arrived; the view, at its widest, closes in on the frame.
      const v = f.zoomToFrame.at(cruise((t - f.bEnd) / (f.cEnd - f.bEnd), 0.35))
      cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
    } else {
      stop()
      atFrame(f)
      arrival = { id: f.id, x: f.x, y: f.y, size: f.size, finale: f.finale, route: f.route, at: t1 }
      if (f.finale !== 'select') deps.celebrate(f, t1)
      // A plain arrival opens the card at once; a birth or an unwrap after it plays.
      if (f.finale === 'select') f.done(true)
      else later(() => f.done(true), FINALE_MS[f.finale])
    }
    clampCenter(cam)
  }

  /** A click or a tap anywhere (the wall, a panel, the header) skips the flight. */
  function onPress(e: PointerEvent) {
    if (!flight || now() - flight.t0 < 250) return
    // In the game only a tap on the little heart counts; elsewhere a tap does nothing.
    if (flight.sync) {
      deps.game.press(e)
      return
    }
    skip()
  }

  function onKey(e: KeyboardEvent) {
    if (!flight) return
    // The Enter that started a search flight reaches here too: let it pass.
    if (now() - flight.t0 < 150) return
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
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') deps.game.beat()
      else if (e.key === 'Escape') skip()
      return
    }
    skip()
  }

  /** How the flight's frame shows now: hidden before a birth, still wrapped before an unwrap. */
  function finaleState(id: number, t1: number): FinaleState | null {
    if (flight && flight.id === id) {
      if (flight.sync?.doneAt) {
        const k = (t1 - flight.sync.doneAt) / 700
        return k < 1 ? { k: Math.max(0, k), kind: 'birth' } : null
      }
      if (flight.finale === 'birth') return { hide: true }
      if (flight.finale === 'unwrap') return { box: true }
      return null
    }
    if (arrival && arrival.id === id && arrival.finale !== 'select') {
      const k = (t1 - arrival.at) / FINALE_MS[arrival.finale]
      if (k < 1) return { k: Math.max(0, k), kind: arrival.finale }
    }
    return null
  }

  return {
    get flight() { return flight },
    get arrival() { return arrival },
    /** A flight or its arrival is playing: keep drawing. */
    get active() { return !!(flight || arrival) },
    flyTo, skip, land, step, onPress, onKey, finaleState,
  }
}
