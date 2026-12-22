/**
 * What the purchase finale (canvas/monument.ts) draws. On the wall: the empty
 * cell waiting for the frame (dark, a dashed gold rim that breathes), then the
 * frame landed in it (a gold glow and rim that fade) and its neighbours jumping
 * as the landing's ripple passes. Over the tilted scene: the landing's flash
 * and grit thrown up towards the viewer. Over the screen at the end:
 * "Heartbeat #N". And the face of the frame that falls, for the 3D stage.
 * Covered by tests/monument.test.ts.
 */
import type { WallFrame } from '../../composables/useWall.ts'
import type { CellBox } from '../chunks.ts'
import { COLORS, drawCongrats } from '../art.ts'
import { MONUMENT_T as T, RIPPLE_MAX, liftOf, type MonumentLook, type MonumentPlan } from '../monument.ts'
import { drawGoldFlash } from './ceremony.ts'
import { drawFace, type Face } from './frames.ts'
import { MINE_COLOR } from './heart.ts'
import type { Scene } from './scene.ts'

const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))

export interface MonumentInput {
  plan: MonumentPlan
  look: MonumentLook
  /** The visitor's frame as it will show (a gift: unwrapped); null when it is not known. */
  face: Face | null
  /** The frames in a box of cells (the ripple's reach). */
  near: (box: CellBox) => Iterable<WallFrame>
  photo: (url: string) => CanvasImageSource | null
  /** Effects off or reduced motion: nothing breathes, no glow, no ripple. */
  still: boolean
}

/** The finale on the wall: the empty cell before the landing; then the neighbours lifted by the ripple and the frame in its cell. */
export function drawMonument(ctx: CanvasRenderingContext2D, sc: Scene, input: MonumentInput) {
  const { plan, look, still } = input
  const t = look.t
  if (t < T.impact) {
    if (t > 500) drawSlot(ctx, sc, plan, still ? 0 : t, span(t, 500, 900))
    return
  }
  if (look.ripple !== null && !still && sc.s >= 3) drawRipple(ctx, sc, plan, look.ripple, input)
  drawLanded(ctx, sc, plan, input, t - T.impact)
}

/** The empty cell waiting for the frame: dark, with a dashed gold rim that breathes (t 0: still). */
function drawSlot(ctx: CanvasRenderingContext2D, sc: Scene, plan: MonumentPlan, t: number, a: number) {
  const s = Math.max(sc.s * plan.side, 3)
  const x = sc.sx(plan.c.x) - s / 2, y = sc.sy(plan.c.y) - s / 2
  ctx.save()
  ctx.fillStyle = COLORS.wall
  ctx.fillRect(x, y, s, s)
  const k = t ? 0.55 + 0.45 * Math.sin(t / 260) : 1
  ctx.globalAlpha = a * (0.5 + 0.5 * k)
  ctx.strokeStyle = MINE_COLOR
  ctx.lineWidth = Math.max(1.5, Math.min(3, s * 0.08))
  const d = Math.max(2, s * 0.18)
  ctx.setLineDash([d, d * 0.8])
  ctx.lineDashOffset = -t / 60
  ctx.strokeRect(x - 1.5, y - 1.5, s + 3, s + 3)
  ctx.restore()
}

/** The neighbours the ripple is passing under: lifted towards the viewer, lit, their shadow on the wall. */
function drawRipple(ctx: CanvasRenderingContext2D, sc: Scene, plan: MonumentPlan, ripple: number, input: MonumentInput) {
  const { s } = sc
  const ccx = sc.sx(plan.c.x), ccy = sc.sy(plan.c.y)
  const reach = (RIPPLE_MAX + 3 * Math.max(16, s * 1.8)) / s
  const lifted: [WallFrame, number][] = []
  for (const f of input.near({ x0: plan.c.x - reach, x1: plan.c.x + reach, y0: plan.c.y - reach, y1: plan.c.y + reach })) {
    if (f.id === plan.id) continue
    const L = liftOf(ripple, Math.hypot(sc.sx(f.x + f.size / 2) - ccx, sc.sy(f.y + f.size / 2) - ccy), s)
    if (L > 0.02) lifted.push([f, L])
  }
  lifted.sort((a, b) => a[1] - b[1])
  for (const [f, L] of lifted) drawLifted(ctx, sc, f, L, input.photo)
}

/** A frame lifted by the ripple (L 0..1): bigger, raised, lit, with its shadow on the wall. */
function drawLifted(ctx: CanvasRenderingContext2D, sc: Scene, f: WallFrame, L: number, photo: MonumentInput['photo']) {
  const { s } = sc
  const cx = sc.sx(f.x + f.size / 2), cy = sc.sy(f.y + f.size / 2)
  const wrapped = f.gift === 'wrapped'
  if (s < 6) {
    const size = s * (1 + 1.1 * L)
    drawFace(ctx, f, wrapped, cx - size / 2, cy - size / 2, size, 0, photo)
    ctx.fillStyle = `rgba(255, 230, 230, ${0.55 * L})`
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size)
    return
  }
  const k = 1 + 0.55 * L
  const size = s * f.size * k, up = s * 0.32 * L
  ctx.fillStyle = `rgba(10, 2, 6, ${0.5 * L})`
  ctx.fillRect(cx - (s * f.size) / 2 + up * 0.5, cy - (s * f.size) / 2 + up * 0.7, s * f.size, s * f.size)
  const inset = (sc.seam / 2) * k
  const x = cx - size / 2, y = cy - size / 2 - up
  drawFace(ctx, f, wrapped, x, y, size, inset, photo)
  const w = size - 2 * inset
  ctx.fillStyle = `rgba(255, 236, 236, ${0.3 * L})`
  ctx.fillRect(x + inset, y + inset, w, w)
  ctx.strokeStyle = `rgba(255, 170, 182, ${0.95 * L})`
  ctx.lineWidth = Math.max(1, Math.min(3, s * 0.08))
  ctx.strokeRect(x + inset, y + inset, w, w)
}

/** The frame in its cell since `age` ms: its face (a gift unwrapped), a gold glow that fades, a gold rim that fades slower. */
function drawLanded(ctx: CanvasRenderingContext2D, sc: Scene, plan: MonumentPlan, input: MonumentInput, age: number) {
  const size = Math.max(plan.side * sc.s, 3)
  const px = sc.sx(plan.c.x) - size / 2, py = sc.sy(plan.c.y) - size / 2
  const glow = input.still || sc.calm ? 0 : Math.max(0, 1 - age / 2600)
  if (input.face) {
    ctx.save()
    if (glow > 0) {
      ctx.shadowColor = `rgba(255, 200, 100, ${0.9 * glow})`
      ctx.shadowBlur = Math.min(40, 8 + size * 0.15) * glow
    }
    drawFace(ctx, input.face, false, px, py, size, sc.seam / 2, input.photo)
    ctx.restore()
  }
  const rim = Math.max(0, 1 - age / 6000)
  if (rim <= 0) return
  ctx.save()
  ctx.globalAlpha = rim
  if (!sc.calm) {
    ctx.shadowColor = 'rgba(255, 200, 100, 0.8)'
    ctx.shadowBlur = 16
  }
  ctx.strokeStyle = MINE_COLOR
  ctx.lineWidth = 3
  ctx.strokeRect(px - 2, py - 2, size + 4, size + 4)
  ctx.restore()
}

/** Over the tilted scene (screen px, W × H): the landing's flash at the cell and grit thrown up towards the viewer. */
export function drawMonumentHud(ctx: CanvasRenderingContext2D, look: MonumentLook, W: number, H: number) {
  const x = W / 2, y = look.ay, age = look.t - T.impact
  drawGoldFlash(ctx, x, y, age / 700, Math.min(W, H) * 0.32)
  drawGrit(ctx, x, y, age / 1000)
}

/** Pixels thrown up from (x, y) on screen, tt s ago, falling back. Always the same throw. */
function drawGrit(ctx: CanvasRenderingContext2D, x: number, y: number, tt: number) {
  if (tt < 0 || tt > 1.1) return
  let seed = 23
  const r = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const colors = ['#FFE9A8', '#FFFFFF', '#FFD27A', '#EDB3AA', '#F3E9EA', '#D58E8C']
  ctx.save()
  for (let i = 0; i < 30; i++) {
    const a = -Math.PI * (0.08 + 0.84 * r()), sp = 280 + r() * 640, life = 0.55 + r() * 0.45, size = 3 + Math.floor(r() * 3) * 2
    if (tt > life) continue
    ctx.globalAlpha = 1 - tt / life
    ctx.fillStyle = colors[i % colors.length]!
    ctx.fillRect(Math.round(x + Math.cos(a) * sp * tt), Math.round(y + Math.sin(a) * sp * tt + 800 * tt * tt), size, size)
  }
  ctx.restore()
}

/** "Heartbeat #N" over the screen (W × H) once the wall lies flat again, fading in and out by the end. */
export function drawMonumentPlate(ctx: CanvasRenderingContext2D, t: number, W: number, H: number, num: number | null) {
  if (num === null) return
  const from = T.up1 + 200
  const k = (t - from) / (T.end - from)
  if (k <= 0 || k >= 1) return
  ctx.save()
  ctx.globalAlpha = k < 0.08 ? k / 0.08 : k > 0.9 ? (1 - k) / 0.1 : 1
  drawCongrats(ctx, W / 2, H * 0.2, W - 16, W < 720, num)
  ctx.restore()
}

/** The face is drawn as a frame this many px across, then scaled to the tile: its initials keep their size, its photo stays sharp. */
const TILE_FACE_PX = 80

/** The frame that falls, into a square canvas `size` px across: its face in a gold mount; a gift, its box. */
export function drawTileFace(ctx: CanvasRenderingContext2D, size: number, face: Face | null, wrapped: boolean,
  photo: (url: string) => CanvasImageSource | null) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = MINE_COLOR
  ctx.fillRect(0, 0, size, size)
  const k = size / TILE_FACE_PX, rim = TILE_FACE_PX * 0.055
  ctx.setTransform(k, 0, 0, k, 0, 0)
  // Not known yet (bought a moment ago, not on the wall's list): a dark face; a gift needs none.
  drawFace(ctx, face ?? NO_FACE, wrapped, rim, rim, TILE_FACE_PX - 2 * rim, 0, photo)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
const NO_FACE: Face = { color: COLORS.wall, ink: COLORS.wall, initials: '', photoUrl: null }
