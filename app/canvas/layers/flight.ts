/**
 * The flight's marks on the wall (canvas/flight.ts): under the frames, the
 * light's foot round the flight's frame; over them, the neighbours the
 * landing's ripple lifts, the frame hopping towards the viewer and the rim
 * that marks it until its card's own rim takes over. The glow and the ripple
 * go with the effects switch; the mark stays. The pillar of light itself
 * stands on the 3D stage (components/WallMonument.vue).
 * Covered by tests/canvasFlight.test.ts.
 */
import { isHeart } from '../../shared/wall.ts'
import type { WallFrame } from '../../composables/useWall.ts'
import type { CellBox } from '../chunks.ts'
import { RIPPLE_MAX, rippleLift, type FlightLook, type FlightPlan } from '../flight.ts'
import { drawLifted } from './frames.ts'
import type { Scene } from './scene.ts'

export interface FlightInput {
  plan: FlightPlan
  look: FlightLook
  /** The flight's frame as the wall has it; null when it is not on the wall's list (then it does not hop). */
  frame: WallFrame | null
  /** The frames in a box of cells (the ripple's reach). */
  near: (box: CellBox) => Iterable<WallFrame>
  photo: (url: string) => CanvasImageSource | null
  /** Effects off or reduced motion: no ripple. */
  still: boolean
}

/** Under the frames: the light's foot on the wall round the flight's frame (not with the effects off). */
export function drawFlightGlow(ctx: CanvasRenderingContext2D, sc: Scene, input: FlightInput) {
  const { plan, look } = input
  const a = Math.max(look.beam?.a ?? 0, 0.6 * look.mark)
  if (sc.calm || a <= 0.005) return
  const x = sc.sx(plan.c.x), y = sc.sy(plan.c.y), R = Math.max(40, sc.s * 6)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(x, y, 0, x, y, R)
  g.addColorStop(0, `rgba(255, 120, 130, ${0.75 * a})`)
  g.addColorStop(0.25, `rgba(255, 120, 130, ${0.28 * a})`)
  g.addColorStop(1, 'rgba(255, 120, 130, 0)')
  ctx.fillStyle = g
  ctx.fillRect(x - R, y - R, 2 * R, 2 * R)
  ctx.restore()
}

/** Over the frames: the neighbours the ripple lifts, then the frame hopping or its mark in its cell. */
export function drawFlight(ctx: CanvasRenderingContext2D, sc: Scene, input: FlightInput) {
  const { plan, look, frame } = input
  if (look.ripple !== null && !input.still && sc.s >= 3) drawRipple(ctx, sc, input, look.ripple)
  if (look.hop > 0 && frame) {
    drawLifted(ctx, sc, frame, look.hop, input.photo, 'rgba(255, 226, 220, A)', Math.max(0.95 * look.hop, look.mark))
  } else {
    drawMark(ctx, sc, plan.box, look.mark)
  }
}

/** The neighbours the ripple is passing under: lifted towards the viewer, lit, their shadow on the wall. */
function drawRipple(ctx: CanvasRenderingContext2D, sc: Scene, input: FlightInput, ripple: number) {
  const { plan } = input
  const { s } = sc
  const ccx = sc.sx(plan.c.x), ccy = sc.sy(plan.c.y)
  const reach = (RIPPLE_MAX + 3 * Math.max(16, s * 1.6)) / s
  const lifted: [WallFrame, number][] = []
  for (const f of input.near({ x0: plan.c.x - reach, x1: plan.c.x + reach, y0: plan.c.y - reach, y1: plan.c.y + reach })) {
    // The heart's owner shows in the locket: it does not jump.
    if (f.id === plan.id || isHeart(f.x, f.y, f.size)) continue
    const L = rippleLift(ripple, Math.hypot(sc.sx(f.x + f.size / 2) - ccx, sc.sy(f.y + f.size / 2) - ccy), s)
    if (L > 0.02) lifted.push([f, L])
  }
  lifted.sort((a, b) => a[1] - b[1])
  for (const [f, L] of lifted) drawLifted(ctx, sc, f, L, input.photo)
}

/** The light rim that marks the flight's frame in its cell (its red glow with the effects). */
function drawMark(ctx: CanvasRenderingContext2D, sc: Scene, box: { x: number; y: number; size: number }, a: number) {
  if (a <= 0.01) return
  const size = Math.max(box.size * sc.s, 3)
  const px = sc.sx(box.x), py = sc.sy(box.y)
  ctx.save()
  if (!sc.calm) {
    ctx.shadowColor = `rgba(255, 70, 95, ${0.95 * a})`
    ctx.shadowBlur = 18
  }
  ctx.strokeStyle = `rgba(255, 226, 220, ${a})`
  ctx.lineWidth = 2.5
  ctx.strokeRect(px - 2.25, py - 2.25, size + 4.5, size + 4.5)
  ctx.restore()
}
