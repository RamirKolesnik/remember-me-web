/**
 * What is laid over the frames to point something out: the zones (the switch
 * and the zone lit from the stats panel), suggested free cells and the
 * filter's rims (under the communities and the heart), then, over everything
 * but the explosion and the finale, the closed rings' labels, the pewter rim
 * of the free cell whose card is open and the ghost of the frame being placed.
 */
import { ZONES } from '../../shared/wall.ts'
import { tierOf } from '../../shared/tiers.ts'
import { drawPewterRim, roundRectPath } from '../art.ts'
import { clamp } from '../motion.ts'
import { boxOf, onScreen, type Scene } from './scene.ts'

export const SUGGEST_COLOR = '#8BDB96'

/** A zone that is not on sale yet, with the line that says when it opens. */
export interface ZoneInfo { id: number; title: string; detail: string }
/** A closed ring's label asked for by the pointer or a tap: which ring, where (screen px), until when. */
export interface ZoneTip { id: number; x: number; y: number; until: number }

export interface HintsInput {
  frames: readonly { id: number; x: number; y: number; size: number }[]
  /** Free cells to point out ("claim a spot nearby"). */
  suggest: readonly { x: number; y: number }[]
  /** The wall's filter: matching frames get a rim in its colour. */
  spot: { ids: ReadonlySet<number>; color: string } | null
}

/** Suggested free cells and the filter's rims. */
export function drawHints(ctx: CanvasRenderingContext2D, sc: Scene, input: HintsInput) {
  const { s, sx, sy } = sc
  // Suggested free cells: a dashed green square each, with a soft fill.
  if (input.suggest.length) {
    ctx.save()
    ctx.strokeStyle = SUGGEST_COLOR
    ctx.fillStyle = 'rgba(139, 219, 150, 0.28)'
    ctx.shadowColor = SUGGEST_COLOR
    ctx.shadowBlur = 6
    ctx.lineWidth = 2
    ctx.setLineDash([4, 3])
    for (const c of input.suggest) {
      const px = sx(c.x), py = sy(c.y)
      if (s >= 6) {
        ctx.fillRect(px + 2, py + 2, s - 4, s - 4)
        ctx.strokeRect(px + 2, py + 2, s - 4, s - 4)
      } else {
        ctx.fillStyle = SUGGEST_COLOR
        ctx.fillRect(px + s / 2 - 1.5, py + s / 2 - 1.5, 3, 3)
      }
    }
    ctx.restore()
  }

  // The filter: matching frames get a rim in its colour; far out, a dot each.
  const spot = input.spot
  if (spot) {
    ctx.save()
    ctx.strokeStyle = spot.color
    ctx.fillStyle = spot.color
    ctx.shadowColor = spot.color
    ctx.shadowBlur = 8
    ctx.lineWidth = 2
    for (const f of input.frames) {
      if (!spot.ids.has(f.id)) continue
      const q = boxOf(f)
      if (!onScreen(sc, q)) continue
      const px = sx(q.x), py = sy(q.y), size = q.size * s
      if (size >= 6) {
        roundRectPath(ctx, px - 1, py - 1, size + 2, size + 2, 0)
        ctx.stroke()
      } else {
        const d = 4
        ctx.fillRect(px + size / 2 - d / 2, py + size / 2 - d / 2, d, d)
      }
    }
    ctx.restore()
  }
}

/** The point of ring i (an index into ZONES, from 1) nearest the cell (cx, cy), in cells. */
export function ringPointNear(i: number, cx: number, cy: number) {
  const z = ZONES[i]!, inner = ZONES[i - 1]!
  const band = inner.min - z.min
  const lo = z.min, hi = z.max + 1, ilo = inner.min, ihi = inner.max + 1
  let px = clamp(cx, lo + band / 2, hi - band / 2)
  let py = clamp(cy, lo + band / 2, hi - band / 2)
  if (px > ilo && px < ihi && py > ilo && py < ihi) {
    const d = [px - ilo, ihi - px, py - ilo, ihi - py]
    const k = d.indexOf(Math.min(...d))
    if (k === 0) px = ilo - band / 2
    else if (k === 1) px = ihi + band / 2
    else if (k === 2) py = ilo - band / 2
    else py = ihi + band / 2
  }
  return { px, py }
}

/**
 * A label on a ring that is not on sale yet, saying when it opens. Shown only
 * on demand: under the pointer, after a tap, or for the zone lit from the
 * stats panel.
 */
function drawZoneLabel(ctx: CanvasRenderingContext2D, sc: Scene, info: ZoneInfo, X: number, Y: number) {
  const big = 14
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${big}px 'Space Grotesk', Inter, sans-serif`
  const titleW = ctx.measureText(info.title).width
  ctx.font = `400 ${big - 2}px Inter, sans-serif`
  const w = Math.min(Math.max(titleW, ctx.measureText(info.detail).width) + 32, sc.width - 16)
  const h = info.detail ? big * 2 + 26 : big + 22
  X = clamp(X, w / 2 + 8, sc.width - w / 2 - 8)
  Y = clamp(Y, h / 2 + 8, sc.height - h / 2 - 8)
  ctx.fillStyle = 'rgba(22, 14, 18, 0.94)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 1
  roundRectPath(ctx, X - w / 2, Y - h / 2, w, h, 10)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#F3E6E8'
  ctx.font = `600 ${big}px 'Space Grotesk', Inter, sans-serif`
  ctx.fillText(info.title, X, info.detail ? Y - big / 2 - 2 : Y)
  if (info.detail) {
    ctx.fillStyle = '#A89AA0'
    ctx.font = `400 ${big - 2}px Inter, sans-serif`
    ctx.fillText(info.detail, X, Y + big / 2 + 3)
  }
  ctx.restore()
}

export interface MarksInput {
  /** The zone lit from the stats panel: a closed one shows its label. */
  highlightZone: number | null
  /** The rings not on sale yet. */
  closed: readonly ZoneInfo[]
  /** A closed ring's label asked for (already dropped once its time is up). */
  tip: ZoneTip | null
  /** The camera's center cell: a lit closed ring's label sits on the ring nearest it. */
  cx: number
  cy: number
  /** The frame being placed. */
  ghost: { x: number; y: number; size: number; valid: boolean } | null
  /** The free cell whose card is open: a pewter rim round it, as round a selected frame. */
  picked?: { x: number; y: number } | null
}

/**
 * How strong a zone's tint over the frames is, by zoom (owner, 13.12.2026):
 * far out, where photos are dots, the wall reads as coloured rings; close in
 * the tint fades so the photos keep their own colours.
 */
export const ZONE_TINT_NEAR = 0.12
export const ZONE_TINT_FAR = 0.4
export const zoneTint = (far: number) => ZONE_TINT_NEAR + (ZONE_TINT_FAR - ZONE_TINT_NEAR) * clamp(far, 0, 1)

export interface ZonesInput {
  /** The zones switch: tint every prestige ring (not the Capillaries, the rest of the wall). */
  show: boolean
  /** The zone lit from the stats panel. */
  highlight: number | null
}

/** The square of a zone, in screen px. */
function zoneRect(sc: Scene, i: number) {
  const z = ZONES[i]!
  return { x: sc.sx(z.min), y: sc.sy(z.min), w: (z.max - z.min + 1) * sc.s }
}

/** One zone's ring (its square less the zone inside it): tinted, with a bright edge that glows with the effects on. */
function drawZoneRing(ctx: CanvasRenderingContext2D, sc: Scene, i: number, alpha: number) {
  const accent = tierOf(ZONES[i]!.id).accent
  const outer = zoneRect(sc, i)
  const inner = i > 0 ? zoneRect(sc, i - 1) : null
  ctx.save()
  ctx.beginPath()
  ctx.rect(outer.x, outer.y, outer.w, outer.w)
  if (inner) ctx.rect(inner.x, inner.y, inner.w, inner.w)
  ctx.globalAlpha = alpha
  ctx.fillStyle = accent
  ctx.fill('evenodd')
  ctx.globalAlpha = 1
  if (!sc.calm) {
    ctx.shadowColor = accent
    ctx.shadowBlur = 12
  }
  ctx.strokeStyle = accent
  ctx.lineWidth = 2.5
  ctx.strokeRect(outer.x, outer.y, outer.w, outer.w)
  if (inner) ctx.strokeRect(inner.x, inner.y, inner.w, inner.w)
  ctx.restore()
}

/**
 * The zones over the frames (under the hints, the communities and the heart):
 * all prestige rings while the zones switch is on, and the zone lit from the
 * stats panel, the same way and on top.
 */
export function drawZones(ctx: CanvasRenderingContext2D, sc: Scene, input: ZonesInput) {
  const alpha = zoneTint(sc.far)
  const hz = input.highlight ? ZONES.findIndex((z) => z.id === input.highlight) : -1
  if (input.show) {
    for (let i = 0; i < ZONES.length; i++) {
      if (ZONES[i]!.id === 4 || i === hz) continue
      drawZoneRing(ctx, sc, i, alpha)
    }
  }
  // With every zone tinted, the lit one stands out by a stronger tint.
  if (hz >= 0) drawZoneRing(ctx, sc, hz, input.show ? Math.min(alpha + 0.15, 0.55) : alpha)
}

/** The closed rings' labels, the free cell whose card is open and the ghost of the frame being placed. */
export function drawMarks(ctx: CanvasRenderingContext2D, sc: Scene, input: MarksInput) {
  const { s, sx, sy } = sc
  // Closed-ring labels, only on demand.
  const tip = input.tip
  for (const info of input.closed) {
    if (tip && info.id === tip.id) {
      drawZoneLabel(ctx, sc, info, tip.x, tip.y - 56)
    } else if (info.id === input.highlightZone) {
      const i = ZONES.findIndex((z) => z.id === info.id)
      if (i > 0) {
        const { px, py } = ringPointNear(i, input.cx, input.cy)
        drawZoneLabel(ctx, sc, info, sx(px), sy(py))
      }
    }
  }

  // The free cell whose card is open (25.12.2026): the selected frame's pewter
  // rim in place of the yellow ghost; too small to see far out, it keeps 4 px.
  const p = input.picked
  if (p) drawPewterRim(ctx, sx(p.x), sy(p.y), Math.max(s, 4))

  // Ghost of the frame being placed.
  const g = input.ghost
  if (g) {
    const gx = sx(g.x), gy = sy(g.y), gs = Math.max(g.size * s, 4)
    ctx.fillStyle = g.valid ? 'rgba(250, 199, 117, 0.6)' : 'rgba(226, 75, 74, 0.25)'
    ctx.fillRect(gx, gy, gs, gs)
    ctx.save()
    ctx.setLineDash([4, 3])
    ctx.strokeStyle = g.valid ? '#FAC775' : '#E24B4A'
    ctx.lineWidth = 2
    ctx.strokeRect(gx, gy, gs, gs)
    ctx.restore()
    ctx.strokeStyle = g.valid ? 'rgba(250, 199, 117, 0.35)' : 'rgba(226, 75, 74, 0.35)'
    ctx.lineWidth = 4
    ctx.strokeRect(gx - 4, gy - 4, gs + 8, gs + 8)
  }
}
