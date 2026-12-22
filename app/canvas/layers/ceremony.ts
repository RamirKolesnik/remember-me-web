/**
 * The visitor's own frame. The ceremony: a frame they just bought gets a gold
 * rim for a few seconds and three gold rings leave it. The joy: a golden flash
 * from a frame just born (a purchase) or unwrapped (a gift), added to the wall
 * (22.12.2026: not washed over it, which turned the wall brown).
 * Covered by tests/layers.test.ts.
 */
import type { WallFrame } from '../../composables/useWall.ts'
import { roundRectPath } from '../art.ts'
import { boxOf, type Scene } from './scene.ts'
import { MINE_COLOR } from './heart.ts'

/** How long the ceremony lasts, ms. */
export const CEREMONY_MS = 12000
/** How long the joy's flash lasts, ms. */
export const JOY_MS = 1400

export interface CeremonyInput {
  frames: readonly WallFrame[]
  ceremony: { id: number; at: number } | null
  /** While a filter is on, its rims are the only ones. */
  spot: unknown
  /** Nothing moves: no rings, the rim stays. */
  still: boolean
  now: number
}

/**
 * A frame this visitor just bought: a gold rim for a few seconds (no label:
 * owner, 09.12.2026). Their frames carry no lasting mark: "My" in the filter bar finds them.
 */
export function drawCeremony(ctx: CanvasRenderingContext2D, sc: Scene, input: CeremonyInput) {
  const { ceremony, spot, still, now } = input
  if (!ceremony || spot) return
  const { s, sx, sy, x0, x1, y0, y1 } = sc
  for (const f of input.frames) {
    if (f.id !== ceremony.id) continue
    const q = boxOf(f)
    if (q.x + q.size < x0 || q.x > x1 || q.y + q.size < y0 || q.y > y1) continue
    const px = sx(q.x), py = sy(q.y), size = Math.max(q.size * s, 3)
    const fcx = px + size / 2, fcy = py + size / 2
    // Three gold rings leave the frame itself, clearly not from the heart.
    if (!still) {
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
}

/** The joy's golden flash from the frame (x, y in cells); k: 0 → 1 as it fades. */
export function drawJoy(ctx: CanvasRenderingContext2D, sc: Scene, at: { x: number; y: number }, k: number) {
  drawGoldFlash(ctx, sc.sx(at.x), sc.sy(at.y), k, Math.max(sc.width, sc.height) * 0.55)
}

/**
 * Golden light at (x, y), screen px, added to what is under it (so the wall
 * lights up and does not turn brown); k: 0 → 1 as it fades, R: its reach.
 */
export function drawGoldFlash(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, R: number) {
  if (k <= 0 || k >= 1) return
  const a = (1 - k) ** 2
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(x, y, 0, x, y, R)
  g.addColorStop(0, `rgba(255, 244, 214, ${0.85 * a})`)
  g.addColorStop(0.12, `rgba(255, 206, 120, ${0.42 * a})`)
  g.addColorStop(0.45, `rgba(255, 150, 70, ${0.12 * a})`)
  g.addColorStop(1, 'rgba(255, 140, 60, 0)')
  ctx.fillStyle = g
  ctx.fillRect(x - R, y - R, 2 * R, 2 * R)
  ctx.restore()
}
