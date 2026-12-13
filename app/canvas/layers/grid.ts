/**
 * The wall itself, under the frames: its dark body, the warmth round the heart,
 * the zones, the seams between the cells, the rings not on sale yet (hatched,
 * fenced off) and the vessels running out from the heart. draw() calls these
 * in order, with the heart's rings and blood in between.
 */
import { WALL_SIZE, ZONES } from '../../shared/wall.ts'
import { tierOf } from '../../shared/tiers.ts'
import { makeVessels } from '../../shared/vessels.ts'
import { COLORS } from '../art.ts'
import { clamp } from '../motion.ts'
import { clipClosed, clipOpen, type Area, type Scene } from './scene.ts'

/** The part of the wall on sale now: the largest zone whose rings are all open. */
export function openArea(closedIds: ReadonlySet<number>): Area {
  let open = { min: 0, max: WALL_SIZE - 1 }
  for (const z of ZONES) {
    if (closedIds.has(z.id)) break
    open = { min: z.min, max: z.max }
  }
  return open
}

const VESSELS_RAW = makeVessels().map((v) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < v.points.length; i += 2) {
    x0 = Math.min(x0, v.points[i]!); x1 = Math.max(x1, v.points[i]!)
    y0 = Math.min(y0, v.points[i + 1]!); y1 = Math.max(y1, v.points[i + 1]!)
  }
  return { ...v, box: { x0, y0, x1, y1 } }
})
/**
 * Each vessel with its length and `from`: how far blood has run (in cells)
 * when it reaches the vessel's start. Main vessels start at the heart (0);
 * a branch starts where it leaves its parent.
 */
export const VESSELS = (() => {
  const list = VESSELS_RAW.map((v) => {
    let len = 0
    for (let i = 2; i < v.points.length; i += 2) len += Math.abs(v.points[i]! - v.points[i - 2]!) + Math.abs(v.points[i + 1]! - v.points[i - 1]!)
    return { ...v, len, from: -1 }
  })
  const along = (v: (typeof list)[number], x: number, y: number): number => {
    let acc = 0
    for (let i = 2; i < v.points.length; i += 2) {
      const ax = v.points[i - 2]!, ay = v.points[i - 1]!, bx = v.points[i]!, by = v.points[i + 1]!
      if (Math.min(ax, bx) <= x && x <= Math.max(ax, bx) && Math.min(ay, by) <= y && y <= Math.max(ay, by)) return acc + Math.abs(x - ax) + Math.abs(y - ay)
      acc += Math.abs(bx - ax) + Math.abs(by - ay)
    }
    return -1
  }
  const byWidth = [...list].sort((a, b) => b.width - a.width)
  for (const v of byWidth) {
    if (v.width >= 0.999) { v.from = 0; continue }
    let best = -1
    for (const p of byWidth) {
      if (p === v || p.width <= v.width || p.from < 0) continue
      const a = along(p, v.points[0]!, v.points[1]!)
      if (a >= 0) { best = p.from + a; break }
    }
    v.from = best >= 0 ? best : 0
  }
  return list
})()
/** The farthest blood can run, in cells. */
export const VESSEL_REACH = Math.max(0, ...VESSELS.map((v) => v.from + v.len))
const VESSEL_WIDTHS = [...new Set(VESSELS.map((v) => v.width))]

/** A vessel of width 1, in px, at this cell size. */
export const vesselPx = (s: number) => clamp(s * 0.07, 1.2, 4)

/** Whether a vessel's box is at least partly on screen. */
export const vesselOnScreen = (sc: Scene, b: { x0: number; x1: number; y0: number; y1: number }) =>
  !(b.x1 < sc.x0 || b.x0 > sc.x1 || b.y1 < sc.y0 || b.y0 > sc.y1)

function gridPath(ctx: CanvasRenderingContext2D, sc: Scene) {
  const { sx, sy, x0, x1, y0, y1 } = sc
  ctx.beginPath()
  for (let x = x0; x <= x1; x++) {
    const px = sx(x)
    ctx.moveTo(px, sy(y0)); ctx.lineTo(px, sy(y1))
  }
  for (let y = y0; y <= y1; y++) {
    const py = sy(y)
    ctx.moveTo(sx(x0), py); ctx.lineTo(sx(x1), py)
  }
}

function vesselsPath(ctx: CanvasRenderingContext2D, sc: Scene, lineWidth: number) {
  const { sx, sy } = sc
  ctx.beginPath()
  for (const v of VESSELS) {
    if (Math.abs(v.width - lineWidth) > 1e-9) continue
    if (!vesselOnScreen(sc, v.box)) continue
    ctx.moveTo(sx(v.points[0]!), sy(v.points[1]!))
    for (let i = 2; i < v.points.length; i += 2) ctx.lineTo(sx(v.points[i]!), sy(v.points[i + 1]!))
  }
}

const hatches = new WeakMap<CanvasRenderingContext2D, CanvasPattern>()
function hatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const known = hatches.get(ctx)
  if (known) return known
  const tile = document.createElement('canvas')
  tile.width = 10
  tile.height = 10
  const t = tile.getContext('2d')
  if (!t) return null
  t.strokeStyle = 'rgba(255, 255, 255, 0.035)'
  t.lineWidth = 1.5
  t.beginPath()
  t.moveTo(-2, 12); t.lineTo(12, -2)
  t.moveTo(-2, 2); t.lineTo(2, -2)
  t.moveTo(8, 12); t.lineTo(12, 8)
  t.stroke()
  const pattern = ctx.createPattern(tile, 'repeat')
  if (pattern) hatches.set(ctx, pattern)
  return pattern
}

/** The wall's body, the warmth round the heart, the zones (when asked for) and the seams. */
export function drawGround(ctx: CanvasRenderingContext2D, sc: Scene, showZones: boolean) {
  const { s, sx, sy, W, ox, oy, ow, hcx, hcy, reach, seam, beat: b } = sc
  ctx.fillStyle = COLORS.wall
  ctx.fillRect(sx(0), sy(0), W, W)

  // Warmth around the heart, over the part of the wall that is open.
  if (!sc.calm) {
    ctx.save()
    clipOpen(ctx, sc)
    const warm = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach)
    warm.addColorStop(0, `rgba(200, 30, 60, ${0.32 + 0.1 * b})`)
    warm.addColorStop(0.45, 'rgba(150, 24, 48, 0.13)')
    warm.addColorStop(1, 'rgba(120, 20, 40, 0.04)')
    ctx.fillStyle = warm
    ctx.fillRect(ox, oy, ow, ow)
    ctx.restore()
  }

  // Zones, when asked for: a light tint and a dashed border in the tier colour.
  if (showZones) {
    ctx.save()
    for (const z of [...ZONES].reverse()) {
      if (z.id === 4) continue
      const zx = sx(z.min), zy = sy(z.min), zw = (z.max - z.min + 1) * s
      ctx.globalAlpha = 0.07
      ctx.fillStyle = tierOf(z.id).accent
      ctx.fillRect(zx, zy, zw, zw)
      ctx.globalAlpha = 0.7
      ctx.setLineDash([6, 6])
      ctx.lineWidth = 1.5
      ctx.strokeStyle = tierOf(z.id).accent
      ctx.strokeRect(zx, zy, zw, zw)
    }
    ctx.restore()
  }

  // Seams between the cells: faint everywhere, carrying blood where the wall is open.
  if (seam) {
    ctx.save()
    ctx.lineWidth = seam
    gridPath(ctx, sc)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)'
    ctx.stroke()
    ctx.restore()
  }
  if (seam && !sc.calm) {
    ctx.save()
    ctx.lineWidth = seam
    clipOpen(ctx, sc)
    const blood = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach * 1.1)
    blood.addColorStop(0, `rgba(255, 70, 95, ${0.45 + 0.2 * b})`)
    blood.addColorStop(0.5, 'rgba(220, 50, 75, 0.24)')
    blood.addColorStop(1, 'rgba(170, 35, 60, 0.1)')
    ctx.strokeStyle = blood
    gridPath(ctx, sc)
    ctx.stroke()
    ctx.restore()
  }
}

/** Rings not on sale yet: cold and dim, behind a fence. */
export function drawClosed(ctx: CanvasRenderingContext2D, sc: Scene) {
  const { sx, sy, W } = sc
  ctx.save()
  clipClosed(ctx, sc)
  ctx.fillStyle = 'rgba(8, 9, 14, 0.6)'
  ctx.fillRect(sx(0), sy(0), W, W)
  const pattern = hatchPattern(ctx)
  if (pattern) {
    ctx.fillStyle = pattern
    ctx.fillRect(sx(0), sy(0), W, W)
  }
  ctx.restore()
}

/**
 * Vessels: red and alive in the open part, grey and dashed where the blood
 * has not reached yet.
 */
export function drawVessels(ctx: CanvasRenderingContext2D, sc: Scene, hasClosed: boolean) {
  const { hcx, hcy, reach, beat: b } = sc
  const vw = vesselPx(sc.s)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (hasClosed) {
    ctx.save()
    clipClosed(ctx, sc)
    ctx.strokeStyle = 'rgba(150, 140, 160, 0.28)'
    for (const w of VESSEL_WIDTHS) {
      ctx.lineWidth = vw * w
      ctx.setLineDash([vw * 2, vw * 3])
      vesselsPath(ctx, sc, w)
      ctx.stroke()
    }
    ctx.restore()
  }
  clipOpen(ctx, sc)
  const vessel = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach * 1.2)
  vessel.addColorStop(0, `rgba(255, ${60 + Math.round(50 * b)}, 88, 0.95)`)
  vessel.addColorStop(0.6, 'rgba(230, 50, 75, 0.6)')
  vessel.addColorStop(1, 'rgba(190, 40, 65, 0.35)')
  ctx.strokeStyle = sc.calm ? 'rgba(200, 45, 70, 0.55)' : vessel
  for (const w of VESSEL_WIDTHS) {
    ctx.lineWidth = vw * w
    vesselsPath(ctx, sc, w)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * A vessel of width 1 drawn over the frames, in px. Thin: being over the
 * frames is what makes them seen; thicker ones were too fat (owner, 13.12.2026).
 */
export const VESSEL_OVER_PX = 1.4

/**
 * Far out the frames hide the seams and the vessels under them (owner,
 * 13.12.2026): the open part's vessels are drawn again over the frames,
 * thicker and brighter, fading in with sc.far. With the effects on they glow
 * a little and brighten on the beat. `dim` is lower while a filter lights
 * some frames, so the vessels do not hide them.
 */
export function drawVesselsOver(ctx: CanvasRenderingContext2D, sc: Scene, dim = 1) {
  if (sc.far <= 0) return
  const { hcx, hcy, reach, beat: b } = sc
  const vw = VESSEL_OVER_PX
  ctx.save()
  clipOpen(ctx, sc)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = sc.far * dim
  if (!sc.calm) {
    // A soft red light around each vessel, added to what is under it.
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(255, 50, 80, ${0.16 + 0.14 * b})`
    for (const w of VESSEL_WIDTHS) {
      ctx.lineWidth = Math.max(2, vw * w * 2)
      vesselsPath(ctx, sc, w)
      ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  const vessel = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, reach * 1.3)
  vessel.addColorStop(0, `rgba(255, ${70 + Math.round(60 * b)}, 95, 1)`)
  vessel.addColorStop(0.6, 'rgba(240, 55, 80, 0.9)')
  vessel.addColorStop(1, 'rgba(210, 45, 70, 0.75)')
  ctx.strokeStyle = sc.calm ? 'rgba(215, 50, 75, 0.85)' : vessel
  for (const w of VESSEL_WIDTHS) {
    ctx.lineWidth = Math.max(1.2, vw * w)
    vesselsPath(ctx, sc, w)
    ctx.stroke()
  }
  ctx.restore()
}

/** The fence round the open part, while some rings are still closed. */
export function drawFence(ctx: CanvasRenderingContext2D, sc: Scene) {
  ctx.save()
  ctx.setLineDash([8, 6])
  ctx.strokeStyle = 'rgba(255, 90, 110, 0.55)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(sc.ox, sc.oy, sc.ow, sc.ow)
  ctx.restore()
}

/** The wall's edge, and the zone lit from the stats panel: its ring glows in its colour. */
export function drawEdge(ctx: CanvasRenderingContext2D, sc: Scene, highlightZone: number | null) {
  const { s, sx, sy, W } = sc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.lineWidth = 1
  ctx.strokeRect(sx(0), sy(0), W, W)

  if (highlightZone) {
    const i = ZONES.findIndex((z) => z.id === highlightZone)
    if (i >= 0) {
      const z = ZONES[i]!, inner = ZONES[i - 1]
      ctx.save()
      ctx.beginPath()
      ctx.rect(sx(z.min), sy(z.min), (z.max - z.min + 1) * s, (z.max - z.min + 1) * s)
      if (inner) ctx.rect(sx(inner.min), sy(inner.min), (inner.max - inner.min + 1) * s, (inner.max - inner.min + 1) * s)
      ctx.globalAlpha = 0.2
      ctx.fillStyle = tierOf(z.id).accent
      ctx.fill('evenodd')
      ctx.restore()
    }
  }
}
