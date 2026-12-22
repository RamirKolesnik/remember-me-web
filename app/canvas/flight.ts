/**
 * The flight to a frame (search, its link, Live, a tour): the view closes in
 * on the heart, the heart beats and sends a drop of blood along the vessels to
 * the frame; the view follows it, zooming out on long ways. Then the arrival:
 * a ring from the cell, and the card opens. Esc, Space, Enter, a tap or the
 * wheel skip to the end. A frame just bought or a gift just opened has its own
 * finale instead (canvas/monument.ts, 22.12.2026).
 *
 * createFlights(deps) holds the flight and the arrival, plans a flight
 * (planFlight), moves the camera along it once a frame (step) and skips it on
 * a key or a press. The drawing is layers/flight.ts.
 * Covered by tests/canvasFlight.test.ts.
 */
import { HEART, isHeart } from '../shared/wall.ts'
import { pointAt, routeTo, smoothZoom, type Route } from '../shared/flight.ts'
import { clamp, cruise, wayAt, wayScale } from './motion.ts'
import { clampCenter, clampScale, heartFitPx, type Camera } from './camera.ts'

/** How a flight to a frame ends: its card ('select'), or the purchase finale for a frame just bought or a gift just opened. */
export type Finale = 'select' | 'birth' | 'unwrap'
export interface FlightTarget { id?: number | null; x: number; y: number; size: number }

export interface Flight {
  id: number | null
  x: number; y: number; size: number
  route: Route
  t0: number
  /**
   * Phase ends, in ms from t0: the view reaches the heart, its beat, the drop
   * arrives (the view at its widest), the view has closed in on the frame.
   */
  aEnd: number; beatEnd: number; bEnd: number; cEnd: number
  zoomToHeart: ReturnType<typeof smoothZoom>
  /** Cell size at the heart and at the frame. */
  sHeart: number; sEnd: number
  /** Close on the drop for the first stretch of the way; at the widest when it arrives, the whole way in view. */
  sClose: number; sPeak: number
  /** Time share → share of the way, so the drop moves at an even pace on screen while the zoom changes. */
  pace: Float64Array
  /** From the widest view to the frame. */
  zoomToFrame: ReturnType<typeof smoothZoom>
  done: (arrived: boolean) => void
}

/** After the arrival: the lit way fades, the ring spreads. */
export interface Arrival { id: number | null; x: number; y: number; size: number; route: Route; at: number }

export const ARRIVE_MS = 1800

/** The view's center for a frame: the heart's own center for the heart. */
export const centerOf = (f: { x: number; y: number; size: number }) =>
  isHeart(f.x, f.y, f.size) ? { x: HEART.cx, y: HEART.cy } : { x: f.x + f.size / 2, y: f.y + f.size / 2 }

/** The view at the frame, once the flight is over. */
export const endScale = (cam: Camera, size: number) => clampScale(Math.min(48, (Math.min(cam.width, cam.height) * 0.6) / size))

/**
 * Plans a flight from the camera as it is now to the target; t0 is its start.
 * Timing (owner, 09.12.2026): 7-9 s, so a visitor sees what happens.
 */
export function planFlight(cam: Camera, target: FlightTarget, t0: number): Omit<Flight, 'done'> {
  const sEnd = endScale(cam, target.size)
  const { x: tx, y: ty } = centerOf(target)
  const route = routeTo(target.x, target.y, target.size)
  const sHeart = Math.min(heartFitPx(cam), sEnd)
  const zoomToHeart = smoothZoom({ x: cam.cx, y: cam.cy, w: cam.width / cam.s }, { x: HEART.cx, y: HEART.cy, w: cam.width / sHeart })
  // To the heart: unhurried, longer from far away; then its beat.
  const aEnd = clamp(900 + zoomToHeart.S * 300, 1100, 1700)
  const beatEnd = aEnd + 500
  // Along the vessels: 4.5-6 s.
  const travel = route.length ? clamp(3800 + route.length * 4, 4500, 6000) : 0
  const bEnd = beatEnd + travel
  const cEnd = bEnd + 1500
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
  const sPeak = Math.min(sClose, clampScale(Math.min((cam.width * 0.45) / hx, (cam.height * 0.42) / hy)))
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
    id: target.id ?? null, x: target.x, y: target.y, size: target.size, route,
    t0, aEnd, beatEnd, bEnd, cEnd, zoomToHeart, sHeart, sEnd, sClose, sPeak, pace, zoomToFrame,
  }
}

/**
 * A key during a flight or the purchase finale, `age` ms after it started:
 * true when it skips it. The Enter that started a search reaches here too and
 * passes; typing in a field skips only with Esc or Enter; Esc, Enter and Space
 * go no further.
 */
export function keySkips(e: KeyboardEvent, age: number): boolean {
  if (age < 150) return false
  const el = e.target as HTMLElement | null
  const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
  if (typing && e.key !== 'Escape' && e.key !== 'Enter') return false
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
    e.preventDefault()
    e.stopPropagation()
  }
  return true
}

export interface FlightDeps {
  cam: Camera
  /** The heart's beat clock (canvas/heartFx.ts). */
  heart: { lastBeat: number }
  redraw(): void
  /** The system asks for less motion: no flight, the view jumps to the frame. */
  reduced(): boolean
  /** Window listeners for onKey / onPress: on while a flight is on. */
  listen(on: boolean): void
  now?: () => number
}

export type Flights = ReturnType<typeof createFlights>

export function createFlights(deps: FlightDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())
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

  function flyTo(target: FlightTarget): Promise<boolean> {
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
    const plan = planFlight(cam, target, now())
    return new Promise((resolve) => {
      flight = { ...plan, done: resolve }
      deps.listen(true)
      deps.redraw()
    })
  }

  /** Ends the flight now: the view jumps to the frame. `arrived` false: something else replaces it. */
  function skip(arrived = true) {
    const f = flight
    if (!f) return
    stop()
    if (arrived) {
      atFrame(f)
      clampCenter(cam)
    }
    arrival = null
    deps.redraw()
    f.done(arrived)
  }

  /** Moves the view along the flight, once a frame before drawing. */
  function step(t1: number) {
    if (arrival && t1 - arrival.at >= ARRIVE_MS) arrival = null
    const f = flight
    if (!f) return
    const t = t1 - f.t0
    if (t < f.aEnd) {
      const v = f.zoomToHeart.at(cruise(Math.min(1, t / f.aEnd), 0.35))
      cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
    } else if (t < f.beatEnd) {
      cam.cx = HEART.cx; cam.cy = HEART.cy; cam.s = f.sHeart
      // The heart beats as the view arrives.
      if (heart.lastBeat < f.t0 + f.aEnd - 1) heart.lastBeat = f.t0 + f.aEnd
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
    } else if (t < f.cEnd) {
      // The drop has arrived; the view, at its widest, closes in on the frame.
      const v = f.zoomToFrame.at(cruise((t - f.bEnd) / (f.cEnd - f.bEnd), 0.35))
      cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
    } else {
      stop()
      atFrame(f)
      arrival = { id: f.id, x: f.x, y: f.y, size: f.size, route: f.route, at: t1 }
      f.done(true)
    }
    clampCenter(cam)
  }

  /** A click or a tap anywhere (the wall, a panel, the header) skips the flight. */
  function onPress() {
    if (!flight || now() - flight.t0 < 250) return
    skip()
  }

  function onKey(e: KeyboardEvent) {
    if (flight && keySkips(e, now() - flight.t0)) skip()
  }

  return {
    get flight() { return flight },
    get arrival() { return arrival },
    /** A flight or its arrival is playing: keep drawing. */
    get active() { return !!(flight || arrival) },
    flyTo, skip, step, onPress, onKey,
  }
}
