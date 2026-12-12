/**
 * The "wake the heart" game's layer, on top of everything (flashes included,
 * so its words stay readable): blood going back to the heart, the sleeping
 * little heart at the frame, then the frame's number. State and timing:
 * canvas/finale.ts. Covered by tests/finale.test.ts.
 */
import { routeUpTo } from '../../shared/flight.ts'
import { BLOOD, drawCongrats, drawSleepingHeart } from '../art.ts'
import { clamp } from '../motion.ts'
import type { Flight } from '../flight.ts'
import { cellBox, SYNC_HOLD_MS, SYNC_RETURN_MS } from '../finale.ts'
import type { Scene } from './scene.ts'

export interface FinaleInput {
  flight: Flight | null
  /** The number of a frame (shown once the circle closes). */
  numberOf: (id: number) => number | null
  now: number
  dpr: number
}

/** The game on screen: the sleeping little heart at the frame, blood coming back, the number. */
export function drawFinale(ctx: CanvasRenderingContext2D, sc: Scene, { flight: f, numberOf, now, dpr }: FinaleInput) {
  const sy = f?.sync
  if (!f || !sy) return
  const { s, sx, sy: sy0, width, height } = sc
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
  const { x: fcx, y: fcy, cs } = cellBox(sc, f)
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

  // Screen space from here: the number of this heartbeat, big, for a moment.
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (sy.doneAt) {
    const k = (now - sy.doneAt - 450) / (SYNC_HOLD_MS - 200)
    const num = f.id !== null ? numberOf(f.id) : null
    if (k > 0 && k < 1 && num !== null) {
      ctx.globalAlpha = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1
      drawCongrats(ctx, width / 2, height * 0.2, width - 16, width < 720, num)
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
}
