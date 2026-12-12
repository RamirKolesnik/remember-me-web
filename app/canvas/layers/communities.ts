/**
 * Communities on the wall. Far out, a faint outline and tint round each (a tap
 * there picks it). The one lit (a member's card or its plate is open) glows all
 * round its edge, along the seams: the patch, not every frame in it.
 * Covered by tests/layers.test.ts.
 */
import type { Outline } from '../../shared/perimeter.ts'
import { clamp } from '../motion.ts'
import type { Scene } from './scene.ts'

/** Communities: their outlines and the glow of the one lit. Same as --community in main.css. */
export const COMMUNITY_COLOR = '#6FE0F0'
/** Below this cell size photos are not drawn: a tap picks a community, not a frame. */
export const COMMUNITY_PICK_PX = 8

export function drawCommunities(ctx: CanvasRenderingContext2D, sc: Scene,
  communities: readonly (Outline & { id: number })[], litId: number | null) {
  const { s, sx, sy, x0, x1, y0, y1 } = sc
  const far = s < COMMUNITY_PICK_PX
  if (!communities.length || !(far || litId)) return
  for (const c of communities) {
    const on = c.id === litId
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
