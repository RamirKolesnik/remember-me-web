/**
 * The wall's border, 27.12.2026 (the owner's idea): the whole wall lies in the
 * same leather cover as the site's folios (Find, the panel, the cards):
 * stitching, pewter corners, the cover's thick front edge, the edges of the
 * sheets under the wall. It is the folio's own art (canvas/folio.ts), a cover
 * with a wider margin painted once and cut into corners and stretches of side
 * that repeat, so it follows the folios if their leather changes.
 *
 * On screen it keeps its thickness at any zoom, like the folios next to it,
 * and lies outside the wall: no cell is covered. Only what is on screen is
 * drawn. Covered by tests/border.test.ts.
 */
import { folioGeo, paintCover, paintFolioPages, snapPx, type FolioGeo } from '../folio.ts'
import type { Scene } from './scene.ts'

type Ctx = CanvasRenderingContext2D

/** The border's measures, art pixels. */
export const BORDER = {
  /** The painted cover's side. */
  art: 320,
  /** From the cover's edges to the wall: leather, a dark line, the sheets' edges (left, right and below), the front edge (below). */
  side: 11,
  top: 9,
  bottom: 17,
  /** The pewter corners, a size up from the folios'. */
  cap: 12,
  /** A corner cut from the cover: the pewter and the wear round it. */
  corner: 32,
  /** The stitching repeats every so many pixels: sides are cut only there. */
  stitch: 4,
  /** Where the repeating stretch of a side starts in the cover (across, down) and its length: leather with no scratch on it, or the scratch would repeat too. */
  tile: { x: 140, y: 32, length: 80 },
} as const

/** CSS px per art pixel: the panel's and the cards' (panelLayout in canvas/folio.ts). */
export function borderPx(vw: number, vh: number, dpr = 1): number {
  return snapPx(vw <= 720 ? Math.min(3, (vw - 6) / 128) : vh >= 700 ? 4 : 3, dpr)
}

/** The cover it is cut from: a folio with a wider margin and no ribbon, the wall in place of its page. */
export function borderGeo(): FolioGeo {
  const { art, side, top, bottom, cap } = BORDER
  return { ...folioGeo(art, art), PX0: side, PX1: art - 1 - side, PY0: top, PY1: art - 1 - bottom, CAP: cap, RX: -1 }
}

/** A stretch of a side: `from` and `length` in the cover's art px, `at` and `size` on screen, CSS px. */
export interface Stretch { from: number; length: number; at: number; size: number }

/**
 * One side between its corners, from `a` to `b` (CSS px), as stretches of the
 * cover, only those that show in 0..`view`. The stretch from `tile` repeats;
 * the last one stops after a whole stitch, and what is left up to the corner,
 * less than a stitch, is plain leather: that gap is a little longer.
 */
export function sideStretches(a: number, b: number, k: number, tile: number, view: number): Stretch[] {
  const { stitch, tile: { length } } = BORDER
  const out: Stretch[] = []
  const add = (s: Stretch) => { if (s.size > 1e-6 && s.at < view && s.at + s.size > 0) out.push(s) }
  const stitches = Math.max(0, Math.floor((b - a) / (stitch * k) + 1e-6))
  const end = a + stitches * stitch * k
  const step = length * k
  for (let i = Math.max(0, Math.floor(-a / step)); a + i * step < Math.min(end - 1e-6, view); i++) {
    const at = a + i * step
    const n = Math.min(length, Math.round((end - at) / k))
    add({ from: tile, length: n, at, size: n * k })
  }
  add({ from: tile + stitch - 1, length: 1, at: end, size: b - end })
  return out
}

let sheet: HTMLCanvasElement | null = null
/** The cover, one canvas px per art px, its top-left corner at (0, 0), empty where the wall goes. */
function borderSheet(): HTMLCanvasElement | null {
  if (sheet) return sheet
  const g = borderGeo()
  const layer = (w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  const out = layer(g.W, g.H)
  const ctx = out.getContext('2d')
  if (!ctx) return null
  for (const paint of [paintCover, paintFolioPages]) {
    const c = layer(g.cw, g.ch)
    const cx = c.getContext('2d')
    if (!cx) return null
    paint(cx, g)
    // The folio's painters leave a pixel round the cover for its outline.
    ctx.drawImage(c, -1, -1)
  }
  // The folio's page has rounded corners, the wall square ones: the dark line goes on round them.
  ctx.fillStyle = '#07050A'
  const w = g.PX1 - g.PX0 + 1, h = g.PY1 - g.PY0 + 1
  ctx.fillRect(g.PX0 - 1, g.PY0 - 1, w + 2, 1)
  ctx.fillRect(g.PX0 - 1, g.PY0 - 1, 1, 6)
  ctx.fillRect(g.PX1 + 1, g.PY0 - 1, 1, 6)
  ctx.clearRect(g.PX0, g.PY0, w, h)
  return (sheet = out)
}

/** The border round the wall. `k`: CSS px per art px (borderPx); `dpr`: the pixel ratio drawn at, so its pixels sit on the screen's. */
export function drawBorder(ctx: Ctx, sc: Scene, { k, dpr }: { k: number; dpr: number }) {
  const { art, side, top, bottom, corner, tile } = BORDER
  const snap = (v: number) => Math.round(v * dpr) / dpr
  // The cover's edges on screen.
  const x0 = snap(sc.sx(0)) - side * k, x1 = snap(sc.sx(0) + sc.W) + side * k
  const y0 = snap(sc.sy(0)) - top * k, y1 = snap(sc.sy(0) + sc.W) + bottom * k
  const seen = (x: number, y: number, w: number, h: number) => x < sc.width && x + w > 0 && y < sc.height && y + h > 0
  const c = corner * k
  // Nothing of it on screen: most of the time.
  const rows = [[0, top, y0], [art - bottom, bottom, y1 - bottom * k]] as const
  const cols = [[0, side, x0], [art - side, side, x1 - side * k]] as const
  if (!rows.some(([, h, y]) => seen(x0, y, x1 - x0, h * k)) && !cols.some(([, w, x]) => seen(x, y0, w * k, y1 - y0))) return
  const img = borderSheet()
  if (!img) return
  const smooth = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  for (const [from, h, y] of rows) {
    if (!seen(x0, y, x1 - x0, h * k)) continue
    for (const s of sideStretches(x0 + c, x1 - c, k, tile.x, sc.width)) ctx.drawImage(img, s.from, from, s.length, h, s.at, y, s.size, h * k)
  }
  for (const [from, w, x] of cols) {
    if (!seen(x, y0, w * k, y1 - y0)) continue
    for (const s of sideStretches(y0 + c, y1 - c, k, tile.y, sc.height)) ctx.drawImage(img, from, s.from, w, s.length, x, s.at, w * k, s.size)
  }
  for (const [sx, x] of [[0, x0], [art - corner, x1 - c]] as const) {
    for (const [sy, y] of [[0, y0], [art - corner, y1 - c]] as const) {
      if (seen(x, y, c, c)) ctx.drawImage(img, sx, sy, corner, corner, x, y, c, c)
    }
  }
  ctx.imageSmoothingEnabled = smooth
}
