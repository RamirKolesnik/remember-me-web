/**
 * "Wake the heart" (owner, 09.12.2026; was "beat in time" with an ECG monitor):
 * after a purchase or a gift the drop reaches the frame, the view widens to the
 * whole way, and the frame is a small sleeping heart. Each of three taps on it
 * (or Space / Enter) wakes it a bit and sends blood back to the big heart,
 * which beats when it arrives. The third arrival closes the circle: one red
 * wave, confetti, the frame's number, then the view closes in on the frame.
 * Esc skips; with no taps the heart finishes by itself after SYNC_AUTO_MS.
 *
 * createFinale(deps) runs the game once the flight hands over to it
 * (canvas/flight.ts, deps.game): step moves the view and the beats, tap is a
 * tap on the little heart, hit says whether a press is on it. Its state rides
 * on the flight (Flight.sync). The drawing is layers/finale.ts.
 * Covered by tests/finale.test.ts.
 */
import { smoothZoom } from '../shared/flight.ts'
import { cruise } from './motion.ts'
import { screenX, screenY, type Camera } from './camera.ts'
import { centerOf, type Flight } from './flight.ts'

export const SYNC_IN_MS = 1300
export const SYNC_BEAT_MS = 1000
export const SYNC_RETURN_MS = 1200
export const SYNC_AUTO_MS = 20000
/** How long the congratulation stays up before the view closes in (owner: a little longer). */
export const SYNC_HOLD_MS = 4200
export const SYNC_OUT_MS = 1500

/** The game's state, on the flight while it plays. */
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

/** What cellBox needs of the view: a cell's size, the canvas width, cell → screen px. */
export interface CellView { s: number; width: number; sx: (x: number) => number; sy: (y: number) => number }

/**
 * The little heart on screen (CSS px of the canvas): its center, its side and
 * how far a tap on it reaches (with a little slack around it, for fingers).
 */
export function cellBox(v: CellView, f: { x: number; y: number; size: number }) {
  const c = centerOf(f)
  const narrow = v.width < 720
  const cs = Math.max(f.size * v.s, narrow ? 44 : 72)
  return { x: v.sx(c.x), y: v.sy(c.y), cs, r: cs / 2 + (narrow ? 16 : 10) }
}

export interface FinaleDeps {
  cam: Camera
  /** The heart's beat clock and its ceremony sounds (canvas/heartFx.ts). */
  heart: { lastBeat: number; ceremonyThump(k?: number): void; chime(i: number): void }
  /** The flight playing now (canvas/flight.ts). */
  flight(): Flight | null
  /** The circle is closed: the celebration from the frame. */
  celebrate(f: Flight, now: number): void
  /** The game is over: the view on the frame, the flight done (flights.land). */
  land(f: Flight): void
  redraw(): void
  now?: () => number
}

export type FinaleGame = ReturnType<typeof createFinale>

export function createFinale(deps: FinaleDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())

  /** The game is on and waiting for taps. */
  function live() {
    const sy = deps.flight()?.sync
    return !!sy?.live && !sy.doneAt
  }

  /** A press at (px, py), CSS px of the canvas, is on the little heart. */
  function hit(px: number, py: number) {
    const f = deps.flight()
    if (!f?.sync || f.sync.doneAt) return false
    const b = cellBox({ s: cam.s, width: cam.width, sx: (x) => screenX(cam, x), sy: (y) => screenY(cam, y) }, f)
    return Math.abs(px - b.x) <= b.r && Math.abs(py - b.y) <= b.r
  }

  /** A tap on the little heart (or Space / Enter) while the game is on: it wakes a bit, blood goes back. */
  function tap() {
    const sy = deps.flight()?.sync
    if (!sy || !sy.live || sy.doneAt || sy.hits >= 3) return
    const t = now()
    // A double tap is one tap.
    if (t - sy.cellBeat < 250) return
    sy.hits++
    sy.cellBeat = t
    sy.back.push({ at: t, n: sy.hits })
    heart.chime(sy.hits - 1)
    deps.redraw()
  }

  /** The circle is closed (or the game timed out): the celebration from the frame. */
  function finish(f: Flight, t: number) {
    const sy = f.sync!
    if (sy.doneAt) return
    sy.doneAt = t
    heart.lastBeat = t
    deps.celebrate(f, t)
  }

  /** The game's part of the flight: the view, the big heart's beats, blood coming back. */
  function step(f: Flight, t: number) {
    const sy = (f.sync ??= {
      at: t, live: false, liveAt: 0, beatAt: 0, nextBeat: 0, hits: 0, back: [],
      cellBeat: -1e9, doneAt: 0,
      zoomOut: smoothZoom({ x: cam.cx, y: cam.cy, w: cam.width / cam.s }, { x: f.syncView.x, y: f.syncView.y, w: cam.width / f.syncView.s }),
      zoomIn: null,
    })
    if (!sy.doneAt) {
      const k = (t - sy.at) / SYNC_IN_MS
      const v = sy.zoomOut!.at(cruise(Math.min(1, k), 0.35))
      cam.cx = v.x; cam.cy = v.y; cam.s = cam.width / v.w
      if (k >= 1 && !sy.live) {
        sy.live = true
        sy.liveAt = t
        sy.nextBeat = t + 500
      }
      if (sy.live && t >= sy.nextBeat) {
        sy.beatAt = sy.nextBeat
        sy.nextBeat += SYNC_BEAT_MS
        heart.lastBeat = t
        heart.ceremonyThump(0.7)
      }
      for (const b of sy.back) {
        if (b.arrived || t - b.at < SYNC_RETURN_MS) continue
        b.arrived = true
        heart.lastBeat = t
        heart.ceremonyThump(1)
        if (b.n === 3) finish(f, t)
      }
      if (sy.live && !sy.doneAt && t - sy.liveAt > SYNC_AUTO_MS && !sy.back.length) finish(f, t)
      return
    }
    // After the celebration: in to the frame, then the card.
    const k = (t - sy.doneAt - SYNC_HOLD_MS) / SYNC_OUT_MS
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
    deps.land(f)
  }

  return { live, hit, tap, step }
}
