/**
 * What the union finale (canvas/union.ts) draws, over the wall: everything
 * round the group in the dark, the group's own frames dim until the blood has
 * reached them; the blood in the seams between the cells; each frame hopping
 * as it is reached, then all of them jumping as one slab; the wax seal with
 * two linked hearts; at the end the community's name. Covered by
 * tests/union.test.ts.
 */
import type { WallFrame } from '../../composables/useWall.ts'
import { drawPlate } from '../art.ts'
import { clamp, span } from '../motion.ts'
import { paintSealed, SEAL_ART } from '../seal.ts'
import { hopAt, UNION_DIM, UNION_T, type UnionLook, type UnionPlan } from '../union.ts'
import { drawPatchRim, drawSide, outlinePath } from './communities.ts'
import { drawFace, drawLifted } from './frames.ts'
import type { Scene } from './scene.ts'

type Ctx = CanvasRenderingContext2D

export interface UnionInput {
  plan: UnionPlan
  look: UnionLook
  /** The group's outline (shared/perimeter.ts). */
  loops: readonly number[][]
  frame: (id: number) => WallFrame | null
  photo: (url: string) => CanvasImageSource | null
  /** Effects off: no glow. */
  still: boolean
}

export function drawUnion(ctx: Ctx, sc: Scene, input: UnionInput) {
  const { look, loops } = input
  // The wall round them, in the dark.
  if (look.dim > 0) {
    outlinePath(ctx, sc, loops)
    ctx.rect(0, 0, sc.width, sc.height)
    ctx.fillStyle = `rgba(7, 5, 10, ${look.dim})`
    ctx.fill('evenodd')
  }
  if (look.jump > 0) {
    drawJump(ctx, sc, input)
    return
  }
  drawWaiting(ctx, sc, input)
  drawVeins(ctx, sc, input, 0)
  drawHops(ctx, sc, input)
}

/** The frames the blood has not reached yet: dim, less so than the wall round them. */
function drawWaiting(ctx: Ctx, sc: Scene, { plan, look }: UnionInput) {
  if (look.dim <= 0 || look.t > plan.t.joined) return
  const most = 0.55 * (look.dim / UNION_DIM)
  for (const c of plan.cells) {
    const a = most * (1 - span(look.t, c.at - 60, c.at + 120))
    if (a <= 0.01) continue
    ctx.fillStyle = `rgba(7, 5, 10, ${a})`
    ctx.fillRect(sc.sx(c.x), sc.sy(c.y), sc.s, sc.s)
  }
}

/** The blood in the seams: as thick as a good seam, a bright drop at the head of each stretch it is running along; brighter on a beat. Moved up by `up` px. */
function drawVeins(ctx: Ctx, sc: Scene, { plan, look, still }: UnionInput, up: number) {
  if (look.t < plan.t.blood || look.blood <= 0) return
  const w = clamp(sc.s * (0.1 + 0.05 * look.shine), 2, 7), t = look.t
  const run = (vs: readonly { x0: number; y0: number; x1: number; y1: number }[], color: string, wide: number) => {
    ctx.fillStyle = color
    for (const v of vs) {
      const ax = sc.sx(v.x0), ay = sc.sy(v.y0) - up, bx = sc.sx(v.x1), by = sc.sy(v.y1) - up
      ctx.fillRect(Math.min(ax, bx) - wide / 2, Math.min(ay, by) - wide / 2, Math.abs(bx - ax) + wide, Math.abs(by - ay) + wide)
    }
  }
  const parts = plan.veins.flatMap((v) => {
    const k = span(t, v.from, v.to)
    return k > 0 ? [{ x0: v.ax, y0: v.ay, x1: v.ax + (v.bx - v.ax) * k, y1: v.ay + (v.by - v.ay) * k, running: k < 1 }] : []
  })
  ctx.save()
  ctx.globalAlpha = look.blood
  if (!still) run(parts, `rgba(255, 60, 60, ${0.16 + 0.22 * look.shine})`, w * 2.6)
  run(parts, '#5E0F12', w + 2)
  run(parts, look.shine > 0.5 ? '#FF6A5A' : '#E0342C', w)
  // The light on it, along its upper side.
  if (w >= 3) run(parts.map((p) => ({ ...p, y0: p.y0 - w / sc.s / 4, y1: p.y1 - w / sc.s / 4 })), 'rgba(255, 170, 150, 0.55)', 1)
  ctx.fillStyle = '#FFC9B8'
  const tip = Math.max(3, Math.round(w * 1.25))
  for (const p of parts) if (p.running) ctx.fillRect(Math.round(sc.sx(p.x1) - tip / 2), Math.round(sc.sy(p.y1) - up - tip / 2), tip, tip)
  ctx.restore()
}

/** The frames just reached: each hops up over its cell, its rim red with it. */
function drawHops(ctx: Ctx, sc: Scene, { plan, look, frame, photo }: UnionInput) {
  if (look.t > plan.t.joined) return
  const up = plan.cells.map((c) => ({ c, L: hopAt(look.t - c.at) })).filter((h) => h.L > 0.02).sort((a, b) => a.L - b.L)
  for (const { c, L } of up) {
    const f = frame(c.id)
    if (f) drawLifted(ctx, sc, f, L * 0.8, photo, 'rgba(255, 96, 84, A)', 0.4 + 0.6 * L)
  }
}

/** Everyone in the air at once: one slab with its frames on it, the blood in its seams, its side and shadow under it. */
function drawJump(ctx: Ctx, sc: Scene, input: UnionInput) {
  const { plan, look, loops, frame, photo } = input
  const up = Math.round(look.jump * clamp(sc.s * 0.9, 14, 46)), side = Math.min(up, 14)
  // Its cells on the wall, empty; its shadow in them.
  outlinePath(ctx, sc, loops)
  ctx.fillStyle = '#0B0609'
  ctx.fill('evenodd')
  outlinePath(ctx, sc, loops, Math.round(up * 0.35), Math.round(up * 0.4))
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fill('evenodd')
  ctx.save()
  ctx.translate(0, side - up)
  drawSide(ctx, sc, loops, side, '#5E0F12')
  ctx.restore()
  outlinePath(ctx, sc, loops, 0, -up)
  ctx.fillStyle = '#140B0F'
  ctx.fill('evenodd')
  for (const c of plan.cells) {
    const f = frame(c.id)
    if (f) drawFace(ctx, f, f.gift === 'wrapped', sc.sx(c.x), sc.sy(c.y) - up, sc.s, sc.seam / 2, photo)
  }
  outlinePath(ctx, sc, loops, 0, -up)
  ctx.fillStyle = `rgba(255, 230, 224, ${0.18 * look.jump})`
  ctx.fill('evenodd')
  drawVeins(ctx, sc, input, up)
  drawPatchRim(ctx, sc, loops, -up, 2)
}

let art: HTMLCanvasElement | null = null
/** The seal with two linked hearts, one canvas pixel per art pixel, drawn once. */
function sealArt(): HTMLCanvasElement | null {
  if (art) return art
  const c = document.createElement('canvas')
  c.width = c.height = SEAL_ART.n + 8
  const ctx = c.getContext('2d')
  if (!ctx) return null
  paintSealed(ctx, SEAL_ART.n / 2 + 1, SEAL_ART.n / 2 + 1, 0, 0, 'hearts')
  art = c
  return c
}

/** Over the screen: the seal on the group, falling and then lying there, and the name. */
export function drawUnionTop(ctx: Ctx, sc: Scene, { plan, look }: Pick<UnionInput, 'plan' | 'look'>) {
  const seal = look.seal && look.seal.a > 0 ? sealArt() : null
  if (seal && look.seal) {
    const { k, a, hit } = look.seal
    // Pixel art: a whole number of device pixels each, once it lies there.
    const px = hit === null ? (plan.seal / SEAL_ART.n) * k : Math.max(1, Math.round(plan.seal / SEAL_ART.n))
    const size = seal.width * px, shake = hit === null ? 0 : 5 * Math.exp(-hit / 90)
    const x = sc.sx(plan.c.x) + shake * Math.sin((hit ?? 0) / 11), y = sc.sy(plan.c.y) + shake * Math.cos((hit ?? 0) / 14)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = a
    ctx.drawImage(seal, Math.round(x - size / 2), Math.round(y - size / 2 - (hit === null ? (k - 1) * 60 : 0)), size, size)
    // The flash as it lands.
    if (hit !== null && hit < 180) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.5 * (1 - hit / 180)
      ctx.drawImage(seal, Math.round(x - size / 2), Math.round(y - size / 2), size, size)
    }
    ctx.restore()
  }
  if (look.plate > 0) {
    const narrow = sc.width < 720, n = plan.cells.length
    ctx.save()
    ctx.globalAlpha = clamp(look.plate, 0, 1)
    ctx.translate(0, Math.round((1 - clamp(look.plate, 0, 1.2)) * -24))
    drawPlate(ctx, sc.width / 2, sc.height * 0.19, sc.width - 16, narrow, plan.name, `600 ${narrow ? 24 : 34}px Inter, system-ui, sans-serif`, `${n.toLocaleString('en-US')} hearts, one beat`)
    ctx.restore()
  }
}

/** How much of the group's picture (layers/communities.ts) shows meanwhile: none while the blood runs, back at the end. */
export const pictureShown = (p: UnionPlan, t: number) => span(t, p.t.end - UNION_T.out, p.t.end)
