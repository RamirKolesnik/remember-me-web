/**
 * Communities on the wall. Far out (cells of PATCH_FROM px and less, whole
 * from PATCH_TO down) each is one picture (the owner's idea, 27.12.2026): its
 * own, else its head's photo, spread over the square its cells would fill and
 * cut to their outline, however ragged that is. A tap there picks it; the one
 * under the pointer, and the one whose card or plate is open, is a slab raised
 * off the wall with a pewter rim, lit from the top left like everything here.
 * Close up the frames are themselves again, and only the lit one's outline
 * shows, along the seams: a selected frame's pewter rim, with the slab's side and
 * shadow on the cells round it. The one picked in the Communities panel (the yellow
 * light, like a lit country) has its edge in the spotlight's yellow.
 * Covered by tests/layers.test.ts.
 */
import type { Outline } from '../../shared/perimeter.ts'
import { SPOTLIGHT_COLOR } from '../../shared/tags.ts'
import { PEWTER_RIM } from '../art.ts'
import { clamp } from '../motion.ts'
import type { Scene } from './scene.ts'

/** The pictures come up over the frames from here, and hide them whole from there down, px a cell: the wall as it opens (about 16) shows them already. */
export const PATCH_FROM = 22
export const PATCH_TO = 15
/** Below this cell size the picture is what one sees: a tap picks the community, not a frame. */
export const COMMUNITY_PICK_PX = 18
/** Below this one a tap that just misses it still picks it. */
export const COMMUNITY_LOOSE_PX = 8
export const patchAlpha = (s: number) => clamp((PATCH_FROM - s) / (PATCH_FROM - PATCH_TO), 0, 1)
/** How high a raised one stands over the wall, px. */
export const LIFT_PX = 7

/** A community as the wall draws it: its outline, its picture and, without one, its head's colour and initials. */
export interface Patch extends Outline {
  id: number
  photoUrl: string | null
  color: string
  ink: string
  initials: string
}

export interface PatchInput {
  communities: readonly Patch[]
  /** The picture once it has loaded, else null. */
  photo: (url: string) => CanvasImageSource | null
  /** How far a community is raised, 0..1. */
  raised: (id: number) => number
  /** How much of a community's picture shows (the union's finale brings it in at its end), 0..1. */
  shown: (id: number) => number
}

type Ctx = CanvasRenderingContext2D

const onScreen = (sc: Scene, { box: b }: Outline) => !(b.x1 + 1 < sc.x0 || b.x0 > sc.x1 || b.y1 + 1 < sc.y0 || b.y0 > sc.y1)

/** The outline as a path on screen, moved by (dx, dy) px; fill it 'evenodd', holes stay empty. */
export function outlinePath(ctx: Ctx, sc: Scene, loops: readonly number[][], dx = 0, dy = 0) {
  ctx.beginPath()
  for (const loop of loops) {
    ctx.moveTo(sc.sx(loop[0]!) + dx, sc.sy(loop[1]!) + dy)
    for (let i = 2; i < loop.length; i += 2) ctx.lineTo(sc.sx(loop[i]!) + dx, sc.sy(loop[i + 1]!) + dy)
    ctx.closePath()
  }
}

/** The square its picture fills, in cells: as wide as the patch is long, round its middle, so nothing of the patch is left bare and nothing is stretched. */
export function pictureBox({ box: b }: Outline) {
  const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, side = Math.max(w, h)
  return { x: b.x0 + w / 2 - side / 2, y: b.y0 + h / 2 - side / 2, side }
}

/** The patch's picture, moved up by `up` px, at the current globalAlpha. */
function paintPicture(ctx: Ctx, sc: Scene, c: Patch, photo: PatchInput['photo'], up: number) {
  const q = pictureBox(c), side = q.side * sc.s, x = sc.sx(q.x), y = sc.sy(q.y) - up
  outlinePath(ctx, sc, c.loops, 0, -up)
  ctx.fillStyle = c.color
  ctx.fill('evenodd')
  // A few pixels across: its colour is all there is to see.
  if (side < 8) return
  const img = c.photoUrl ? photo(c.photoUrl) : null
  if (!img && (c.photoUrl || side < 28)) return
  ctx.save()
  ctx.clip('evenodd')
  if (img) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, x, y, side, side)
  } else {
    ctx.fillStyle = c.ink
    ctx.font = `600 ${Math.round(Math.min(side * 0.36, 96))}px 'Space Grotesk', Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.initials, x + side / 2, y + side / 2 + 1)
  }
  ctx.restore()
}

/** The communities lying flat, far out: over the frames, under the vessels. */
export function drawPatches(ctx: Ctx, sc: Scene, input: PatchInput) {
  const a = patchAlpha(sc.s)
  if (a <= 0) return
  ctx.save()
  for (const c of input.communities) {
    if (!onScreen(sc, c) || input.raised(c.id) > 0) continue
    ctx.globalAlpha = a * input.shown(c.id)
    if (ctx.globalAlpha <= 0) continue
    paintPicture(ctx, sc, c, input.photo, 0)
    // A dark seam all round: two that touch stay two.
    outlinePath(ctx, sc, c.loops)
    ctx.strokeStyle = PEWTER_RIM.line
    ctx.lineWidth = clamp(sc.s * 0.4, 1, 2)
    ctx.stroke()
  }
  ctx.restore()
}

/** A raised one, k 0..1: its hard shadow, the slab's side, the picture on it, a pewter rim. */
function drawRaised(ctx: Ctx, sc: Scene, c: Patch, photo: PatchInput['photo'], k: number) {
  const up = Math.round(LIFT_PX * k)
  outlinePath(ctx, sc, c.loops, Math.round(3 * k), Math.round(4 * k))
  ctx.fillStyle = 'rgba(7, 5, 10, 0.62)'
  ctx.fill('evenodd')
  drawSide(ctx, sc, c.loops, up)
  paintPicture(ctx, sc, c, photo, up)
  outlinePath(ctx, sc, c.loops, 0, -up)
  ctx.fillStyle = `rgba(255, 240, 230, ${0.1 * k})`
  ctx.fill('evenodd')
  drawPatchRim(ctx, sc, c.loops, -up, 2)
}

/** The side of a slab `up` px high, under its lower edge. */
export function drawSide(ctx: Ctx, sc: Scene, loops: readonly number[][], up: number, color = '#33232A') {
  ctx.fillStyle = PEWTER_RIM.line
  outlinePath(ctx, sc, loops, 0, 1)
  ctx.fill('evenodd')
  ctx.fillStyle = color
  // Step by step up the slab: right for any outline, holes too.
  for (let y = 0; y < up; y += 2) {
    outlinePath(ctx, sc, loops, 0, -y)
    ctx.fill('evenodd')
  }
}

/** A pewter rim along the inside of the outline, light where it faces up or left, dark where it faces down or right; `b` px wide. */
export function drawPatchRim(ctx: Ctx, sc: Scene, loops: readonly number[][], dy: number, b: number) {
  outlinePath(ctx, sc, loops, 0, dy)
  ctx.strokeStyle = PEWTER_RIM.line
  ctx.lineWidth = 2
  ctx.lineJoin = 'miter'
  ctx.stroke()
  // The outline runs clockwise round its cells (shared/perimeter.ts): its way says which side it is.
  for (const tone of ['dark', 'light'] as const) {
    ctx.fillStyle = PEWTER_RIM[tone]
    for (const loop of loops) {
      for (let i = 0; i + 3 < loop.length; i += 2) {
        const ax = sc.sx(loop[i]!), ay = sc.sy(loop[i + 1]!) + dy, bx = sc.sx(loop[i + 2]!), by = sc.sy(loop[i + 3]!) + dy
        const right = bx > ax + 0.01, left = bx < ax - 0.01, upward = !right && !left && by < ay
        if ((right || upward) !== (tone === 'light')) continue
        if (right) ctx.fillRect(ax, ay, bx - ax, b)
        else if (left) ctx.fillRect(bx, ay - b, ax - bx, b)
        else if (upward) ctx.fillRect(ax, by, b, ay - by)
        else ctx.fillRect(ax - b, ay, b, by - ay)
      }
    }
  }
}

/** Close up the lit one stands out of the wall where it is: its side and its shadow fall on the cells below and right of it, a pewter rim runs round it, a dark line either side; its frames stay clear. */
function drawStanding(ctx: Ctx, sc: Scene, loops: readonly number[][], dy: number) {
  const up = clamp(Math.round(sc.s * 0.14), 3, 7), b = clamp(Math.round(sc.s / 10), 2, 4)
  ctx.save()
  outlinePath(ctx, sc, loops, 0, dy)
  ctx.rect(0, 0, sc.width, sc.height)
  ctx.clip('evenodd')
  outlinePath(ctx, sc, loops, up, dy + 2 * up)
  ctx.fillStyle = 'rgba(7, 5, 10, 0.62)'
  ctx.fill('evenodd')
  ctx.translate(0, dy + up)
  drawSide(ctx, sc, loops, up)
  ctx.restore()
  ctx.save()
  outlinePath(ctx, sc, loops, 0, dy)
  ctx.clip('evenodd')
  ctx.strokeStyle = PEWTER_RIM.line
  ctx.lineWidth = 2 * (b + 1)
  ctx.stroke()
  ctx.restore()
  drawPatchRim(ctx, sc, loops, dy, b)
}

/** Over the frames and the vessels: the ones raised off the wall, the lit one's outline close up, the spotlight's. */
export function drawCommunities(ctx: Ctx, sc: Scene, input: PatchInput, litId: number | null, spotId: number | null = null) {
  const a = patchAlpha(sc.s)
  for (const c of input.communities) {
    const k = a > 0 ? input.raised(c.id) : 0
    if (!k && c.id !== litId && c.id !== spotId) continue
    if (!onScreen(sc, c)) continue
    ctx.save()
    if (k) {
      ctx.globalAlpha = a
      drawRaised(ctx, sc, c, input.photo, k)
    }
    const dy = -Math.round(LIFT_PX * k)
    if (c.id === spotId) {
      ctx.globalAlpha = 1
      outlinePath(ctx, sc, c.loops, 0, dy)
      ctx.lineJoin = 'miter'
      ctx.fillStyle = `rgba(255, 225, 77, ${0.1 * (1 - a)})`
      ctx.fill('evenodd')
      ctx.shadowColor = ctx.strokeStyle = SPOTLIGHT_COLOR
      ctx.shadowBlur = 12
      ctx.lineWidth = clamp(sc.s * 0.08, 2, 3.5)
      ctx.stroke()
    } else if (c.id === litId && a < 1) {
      ctx.globalAlpha = 1 - a
      drawStanding(ctx, sc, c.loops, dy)
    }
    ctx.restore()
  }
}
