/**
 * Find's leather folio (components/FindPalette.vue) and the strap in the
 * wall's header that opens it (components/FindStrap.vue), 21.12.2026: the
 * book's leather, metal and pages (canvas/book.ts) cut to a window of
 * any size. The same leather makes the wall's panel with its bookmarks
 * (WallPanel.vue) and the belt in the corner with the sound and the settings
 * (WallControls.vue). Drawn like the book: one canvas pixel per art pixel,
 * scaled up without smoothing, the noise seeded so it looks the same every
 * time. Sizes are pure and covered by tests/folio.test.ts; the painters only draw.
 */
import { dropShadow, outline, painter, rng } from './book.ts'

type Ctx = CanvasRenderingContext2D

/** The folio's measures in art pixels. */
export const FOLIO = {
  /** From the cover's left and right edges to the words: leather, page edge, frame. */
  side: 15,
  /** From the top of the cover to the words. */
  top: 14,
  /** From the words to the bottom of the cover's front edge. */
  bottom: 19,
  /** How far the ribbon hangs below the cover. */
  hang: 11,
  /** The cover's hard shadow, down and to the right. */
  shadow: { x: 3, y: 5 },
  /** The widest folio: 696 CSS px at 4 px per art pixel. */
  maxW: 174,
  /** The tab sticks up this far above the cover. */
  tabUp: 9,
} as const

/** A whole number of device pixels per art pixel, so the pixels stay square. */
export function snapPx(k: number, dpr = 1): number {
  return Math.max(1, Math.floor(k * dpr + 1e-6)) / dpr
}

export interface FolioLayout {
  /** CSS px per art pixel. */
  k: number
  /** The folio's width, art pixels. */
  w: number
  /** The cover's top edge, CSS px from the top of the screen (the tab sticks up above it). */
  top: number
  /** The tallest the folio can be here, art pixels: longer words scroll inside it. */
  maxH: number
}

/** How big Find can be: under the header on wide screens, across the top on a phone. */
export function folioLayout(vw: number, vh: number, dpr = 1, phone = false): FolioLayout {
  const margin = phone ? 4 : 16
  const room = vw - 2 * margin
  const k = phone ? snapPx(Math.min(3, room / 130), dpr) : snapPx(room >= FOLIO.maxW * 4 ? 4 : 3, dpr)
  const w = Math.min(FOLIO.maxW, Math.floor(room / k))
  const top = phone ? Math.ceil((FOLIO.tabUp + 2) * k) : 44
  const maxH = Math.max(FOLIO.top + FOLIO.bottom + 16, Math.floor((vh - top - margin) / k))
  return { k, w, top, maxH }
}

/** The folio's height in art pixels for words this tall (CSS px), up to maxH. */
export function folioHeight(wordsPx: number, k: number, maxH: number): number {
  return Math.min(maxH, FOLIO.top + Math.ceil(wordsPx / k - 1e-6) + FOLIO.bottom)
}

export interface FolioGeo {
  /** The cover, art pixels. The canvases put its top-left corner at (1, 1). */
  W: number
  H: number
  /** The last row of the cover's face; below it, the front edge. */
  YF: number
  /** The top sheet: columns PX0..PX1, rows PY0..PY1; S sheets show under it. */
  PX0: number
  PX1: number
  PY0: number
  PY1: number
  S: number
  /** The frame on the page, this far in from the sheet's edge. */
  FI: number
  /** Metal corners, art pixels along each side. */
  CAP: number
  /** The ribbon's left column; below 0, no ribbon. */
  RX: number
  /** How far up from the bottom the page darkens, as a share of its height. */
  shade: number
  /** The canvases: the cover, its outline, its shadow and the hanging ribbon. */
  cw: number
  ch: number
}

export function folioGeo(W: number, H: number): FolioGeo {
  const FE = 4
  const S = 4
  const YF = H - 1 - FE
  return {
    W, H, YF,
    PX0: 7, PX1: W - 8, PY0: 6, PY1: YF - 3 - S, S,
    FI: 4, CAP: 8, RX: 22, shade: 0.08,
    cw: W + 2 + FOLIO.shadow.x,
    ch: H + 2 + FOLIO.shadow.y + FOLIO.hang,
  }
}

/** The cover: leather stitched all round, metal corners, scuffs, the ribbon hanging out. */
export function paintCover(ctx: Ctx, g: FolioGeo) {
  const put = painter(ctx)
  const P = (c: string, x: number, y: number, w = 1, h = 1) => put(c, x + 1, y + 1, w, h)
  const r = rng(7)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const { W, H, YF, CAP } = g
  const X0 = 0, X1 = W - 1, Y0 = 0, Y1 = H - 1
  const R = [3, 2, 1, 1]
  const skip = (y: number) => {
    const a = y - Y0, b = Y1 - y
    return a < R.length ? R[a]! : b < R.length ? R[b]! : 0
  }
  const inFace = (x: number, y: number) => y >= Y0 && y <= YF && x >= X0 + skip(y) && x <= X1 - skip(y)
  for (let y = Y0; y <= Y1; y++) {
    const s = skip(y), xa = X0 + s, xb = X1 - s
    let c = '#47161C'
    if (y === Y0) c = '#6E262D'
    else if (y === Y0 + 1) c = '#581C22'
    else if (y === YF) c = '#38121A'
    else if (y === YF + 1) c = '#64222A'
    else if (y === Y1) c = '#1C070A'
    else if (y > YF) c = '#2B0C10'
    P(c, xa, y, xb - xa + 1, 1)
    if (y > Y0 + 1 && y < YF) { P('#5A1D23', xa, y); P('#33101A', xb, y) }
  }
  for (let y = Y0 + 2; y < YF; y++) {
    for (let x = X0 + 2; x < X1 - 1; x++) {
      const v = r()
      if (v < 0.028) P('#3B1217', x, y)
      else if (v < 0.04) P('#561C22', x, y)
    }
  }
  // Stitching, 3 in from the edges: two pixels on, two off, each with its shadow.
  const st = 3
  for (let y = Y0 + st + 1; y <= YF - st - 1; y++) {
    if (((y - Y0) >> 1) % 2 !== 0) continue
    P('#73303A', X0 + st, y); P('#2A0B0F', X0 + st + 1, y)
    P('#73303A', X1 - st, y); P('#2A0B0F', X1 - st + 1, y)
  }
  for (let x = X0 + st + 1; x <= X1 - st - 1; x++) {
    if (((x - X0) >> 1) % 2 !== 0) continue
    P('#73303A', x, Y0 + st); P('#2A0B0F', x, Y0 + st + 1)
    P('#73303A', x, YF - st); P('#2A0B0F', x, YF - st + 1)
  }
  // Worn corners and edges, a few scratches.
  const scuff = (cx: number, cy: number, rad: number, c: string) => {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const x = cx + dx, y = cy + dy
        if (Math.abs(dx) + Math.abs(dy) > rad || !inFace(x, y) || ((x + y) & 1) || r() > 0.75) continue
        P(c, x, y)
      }
    }
  }
  scuff(X0 + 1, Y0 + 1, 5, '#6A2830'); scuff(X1 - 1, Y0 + 1, 5, '#6A2830')
  scuff(X0 + 2, YF - 1, 6, '#6A2830'); scuff(X1 - 2, YF - 1, 6, '#6A2830')
  scuff(Math.round(W * 0.42), YF - 1, 3, '#5E232A')
  for (let x = X0 + 4; x < X1 - 4; x++) if (r() < 0.1) P('#7E343C', x, YF + 1)
  const scratches: [number, number, number, number][] = [[2, Math.round(H * 0.35), 1, 1], [W - 3, Math.round(H * 0.6), -1, 1], [Math.round(W * 0.7), YF - 1, 1, -1]]
  for (const [x, y, dx, dy] of scratches) for (let i = 0; i < 3; i++) P('#63242B', x + dx * i, y + dy * i)
  // Metal corners, a rivet in each, and their front edges.
  const capAt = (cx: number, cy: number, sx: number, sy: number) => {
    for (let dy = 0; dy <= CAP; dy++) {
      for (let dx = 0; dx <= CAP - dy; dx++) {
        const x = cx + sx * dx, y = cy + sy * dy
        if (!inFace(x, y)) continue
        let c = '#56434C'
        if (dx + dy === CAP) c = '#241A1F'
        else if ((dy === 0 && sy > 0) || (dx === 0 && sx > 0)) c = '#86707B'
        else if ((dy === 0 && sy < 0) || (dx === 0 && sx < 0)) c = '#3A2D34'
        P(c, x, y)
      }
    }
    const rx = cx + sx * 3, ry = cy + sy * 3
    P('#A08A96', rx, ry); P('#241A1F', rx + 1, ry + 1)
  }
  capAt(X0, Y0, 1, 1); capAt(X1, Y0, -1, 1); capAt(X0, YF, 1, -1); capAt(X1, YF, -1, -1)
  for (let y = YF + 1; y <= Y1; y++) {
    for (let i = 0; i <= CAP; i++) {
      const c = y === YF + 1 ? '#6E5A64' : y === Y1 ? '#1E161A' : '#3A2D34'
      if (i >= skip(y)) { P(c, X0 + i, y); P(c, X1 - i, y) }
    }
  }
  // The ribbon: from under the pages, over the front edge, down onto the wall.
  if (g.RX >= 0) {
    const RX = g.RX, top = g.PY1 + 1, end = Y1 + FOLIO.hang
    for (let y = top; y <= end; y++) {
      const notch = y - (end - 3)
      for (let i = 0; i < 7; i++) {
        if (notch >= 1 && i >= 4 - notch && i <= 2 + notch) continue
        let c = i < 2 ? '#E8564A' : i >= 5 ? '#9A231D' : '#CF312A'
        if (y > YF && y <= Y1) c = i < 2 ? '#B93429' : i >= 5 ? '#701812' : '#9E261E'
        if (y === Y1 + 1) c = i < 2 ? '#F07060' : i >= 5 ? '#B02A22' : '#E0453A'
        P(c, RX + i, y)
      }
      if (y > end - 9 && y < end - 3 && (y & 1)) P('#B02A22', RX + 3, y)
    }
    for (let y = top + 3; y <= YF; y++) P('#260A0E', RX + 7, y)
  }
  outline(ctx, '#07050A')
  dropShadow(ctx, FOLIO.shadow.x, FOLIO.shadow.y, 0.5)
}

/** The page block on the cover: sheets under it for its thickness, the top sheet, the frame. */
export function paintFolioPages(ctx: Ctx, g: FolioGeo) {
  const put = painter(ctx)
  const P = (c: string, x: number, y: number, w = 1, h = 1) => put(c, x + 1, y + 1, w, h)
  const r = rng(11)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const { PX0, PX1, PY0, PY1, S } = g
  const w = PX1 - PX0 + 1
  const RC = [2, 1]
  const cut = (u: number) => (u < RC.length ? RC[u]! : w - 1 - u < RC.length ? RC[w - 1 - u]! : 0)
  const T = (u: number) => PY0 + cut(u)
  const B = (u: number) => PY1 - cut(u)
  const EDGE = ['#100A0D', '#604450', '#3A2830', '#573C45', '#36252C', '#4E353D', '#2B1C22']
  for (let k = S; k >= 1; k--) {
    const grow = Math.ceil(k / 2)
    for (let u = -grow; u < w + grow; u++) {
      const uu = Math.max(0, Math.min(w - 1, u))
      let c = EDGE[k - 1]!
      if (k > 1) {
        const v = r()
        if (v < 0.045) c = '#70535C'
        else if (v < 0.08) c = '#22161B'
      }
      const y0 = T(uu) + k, y1 = B(uu) + k
      P(c, PX0 + u, y0, 1, y1 - y0 + 1)
    }
  }
  const ph = PY1 - PY0
  for (let u = 0; u < w; u++) {
    const x = PX0 + u, y0 = T(u), y1 = B(u)
    P(u <= 0 || u >= w - 1 ? '#1A1015' : '#1F1419', x, y0, 1, y1 - y0 + 1)
    // Away from the light the sheet darkens a little: towards the right edge and the bottom.
    for (let y = y0 + 3; y < y1; y++) {
      const fromB = y1 - y, fromR = w - 1 - u
      const dark = fromR <= 1 || fromB <= 1 || ((fromR <= 4 || fromB <= Math.max(4, ph * g.shade)) && ((x + y) & 1))
      if (dark) P('#1B1116', x, y)
    }
    P('#3A2930', x, y0)
    P('#271A21', x, y0 + 1)
    if ((x + y0) & 1) P('#271A21', x, y0 + 2)
    if (u > 2 && u < w * 0.6 && ((x + y0) & 1) === 0) P('#24171D', x, y0 + 3)
    P('#150C10', x, y1)
  }
  // Faint wear on the paper, away from the middle.
  const patch = (uc: number, yc: number, rad: number) => {
    const blobs = [[0, 0, rad], [rad * 0.6, -rad * 0.3, rad * 0.6], [-rad * 0.5, rad * 0.4, rad * 0.5]] as const
    for (let du = -rad * 2; du <= rad * 2; du++) {
      for (let dy = -rad * 2; dy <= rad * 2; dy++) {
        const u = uc + du, y = yc + dy, x = PX0 + u
        if (u < 2 || u > w - 3 || y < T(u) + 4 || y > B(u) - 2 || ((x + y) & 1)) continue
        let p = 0
        for (const [bu, by, br] of blobs) {
          const dd = Math.hypot(du - bu, (dy - by) * 1.3) / br
          if (dd < 1) p = Math.max(p, 0.9 * (1 - dd * dd))
        }
        if (r() < p * 0.7) P(r() < 0.3 ? '#251920' : '#22171D', x, y)
      }
    }
  }
  patch(Math.round(w * 0.1), PY0 + Math.round(ph * 0.8), 6)
  patch(Math.round(w * 0.86), PY0 + Math.round(ph * 0.18), 5)
  // The frame: notched corners, a diamond at the top.
  const FR = '#4E1D23', FH = '#7A2A30'
  const fa = PX0 + g.FI, fb = PX1 - g.FI, ft = PY0 + g.FI, fbm = PY1 - g.FI
  for (let x = fa + 3; x <= fb - 3; x++) { P(FR, x, ft); P(FR, x, fbm) }
  for (const [c, e] of [[fa + 3, fa], [fb - 3, fb]] as const) {
    for (let i = 0; i <= 3; i++) { P(FR, c, ft + i); P(FR, c, fbm - i) }
    for (let x = Math.min(c, e); x <= Math.max(c, e); x++) { P(FR, x, ft + 3); P(FR, x, fbm - 3) }
    for (let y = ft + 3; y <= fbm - 3; y++) P(FR, e, y)
  }
  const m = Math.round((fa + fb) / 2)
  for (const [dx, dy] of [[0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [1, 1], [0, 2], [0, 0]] as const) P(FH, m + dx, ft + dy)
  P('#1F1419', m - 1, ft); P('#1F1419', m + 1, ft)
  outline(ctx, '#07050A')
  dropShadow(ctx, 2, 3, 0.4)
}

export interface StrapLayout {
  /** CSS px per art pixel. */
  k: number
  /** The strap, art pixels. */
  w: number
  h: number
}

/** The strap's hard shadow. */
export const STRAP_SHADOW = { x: 2, y: 3 } as const

/** The strap fills its box's width and stands about 45 CSS px tall. */
export function strapLayout(widthPx: number, dpr = 1): StrapLayout {
  const k = snapPx(3, dpr)
  return { k, w: Math.max(24, Math.floor(widthPx / k)), h: Math.max(13, Math.round(45 / k)) }
}

/** The words' slot in the strap, art pixels: [x0, x1) × [y0, y1), inside its walls. */
export function strapSlot(w: number, h: number) {
  return { x0: 9, x1: w - 8, y0: 3, y1: h - 5 }
}

/** The strap: leather, metal tips with rivets at both ends, a slot sunk into it for the words. */
export function paintStrap(ctx: Ctx, W: number, H: number) {
  const put = painter(ctx)
  const P = (c: string, x: number, y: number, w = 1, h = 1) => put(c, x + 1, y + 1, w, h)
  const r = rng(5)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const FE = 2, X0 = 0, X1 = W - 1, Y0 = 0, Y1 = H - 1, YF = Y1 - FE
  const R = [2, 1]
  const skip = (y: number) => {
    const a = y - Y0, b = Y1 - y
    return a < R.length ? R[a]! : b < R.length ? R[b]! : 0
  }
  for (let y = Y0; y <= Y1; y++) {
    const s = skip(y), xa = X0 + s, xb = X1 - s
    let c = '#47161C'
    if (y === Y0) c = '#6E262D'
    else if (y === Y0 + 1) c = '#581C22'
    else if (y === YF) c = '#38121A'
    else if (y === YF + 1) c = '#64222A'
    else if (y === Y1) c = '#1C070A'
    P(c, xa, y, xb - xa + 1, 1)
  }
  for (let y = Y0 + 2; y < YF; y++) {
    for (let x = X0 + 6; x < X1 - 5; x++) {
      const v = r()
      if (v < 0.03) P('#3B1217', x, y)
      else if (v < 0.045) P('#561C22', x, y)
    }
  }
  for (let x = X0 + 6; x < X1 - 6; x++) if (r() < 0.12) P('#7E343C', x, YF + 1)
  // The slot: shadowed walls up and left, lit lips down and right.
  const sx0 = 7, sx1 = W - 8, sy0 = 2, sy1 = YF - 2
  for (let y = sy0; y <= sy1; y++) P('#1F1419', sx0, y, sx1 - sx0 + 1, 1)
  P('#0B0608', sx0, sy0, sx1 - sx0 + 1, 1)
  P('#140C10', sx0 + 1, sy0 + 1, sx1 - sx0 - 1, 1)
  for (let y = sy0; y <= sy1; y++) { P('#0B0608', sx0, y); P('#160D12', sx0 + 1, y) }
  P('#3A2930', sx0 + 1, sy1, sx1 - sx0, 1)
  for (let y = sy0 + 1; y <= sy1; y++) P('#2E2027', sx1, y)
  // Metal tips, riveted.
  for (const side of [0, 1]) {
    for (let y = Y0; y <= Y1; y++) {
      const s = skip(y)
      for (let i = s; i < 5; i++) {
        const x = side ? X1 - i : X0 + i
        let c = '#56434C'
        if (y === Y0) c = '#86707B'
        else if (y === YF + 1) c = '#6E5A64'
        else if (y > YF + 1) c = '#2C2227'
        else if (y === YF) c = '#3A2D34'
        else if (i === s) c = side ? '#3A2D34' : '#6E5A64'
        if (i === 4 && y <= YF) c = side ? '#6E5A64' : '#241A1F'
        P(c, x, y)
      }
    }
    const rx = side ? X1 - 2 : X0 + 2, ry = Math.floor((sy0 + sy1) / 2)
    for (const dy of [-4, 0, 4]) {
      const y = ry + dy
      if (y < 1 || y + 1 > YF) continue
      P('#A08A96', rx, y); P('#241A1F', rx + 1, y + 1)
      if (dy === 0) P('#241A1F', rx, y + 1)
    }
  }
  // The left tip shades the leather to its right.
  for (let y = Y0 + 1; y <= YF; y++) P('#2B0C10', X0 + 5, y)
  outline(ctx, '#07050A')
  dropShadow(ctx, STRAP_SHADOW.x, STRAP_SHADOW.y, 0.5)
}

// ---- little sprites drawn as SVG: the magnifiers, the close boss, the rule's diamond ----

/** The magnifier on the strap and the tab, 7×7. Letters name colours (see the palettes where used). */
export const MAGNIFIER: readonly string[] = [
  '.aaa...',
  'agbbd..',
  'abbbd..',
  'abbbd..',
  '.dddh..',
  '....hh.',
  '.....hh',
]

/** The magnifier by Find's words, 9×9. */
export const MAGNIFIER_BIG: readonly string[] = [
  '..aaa....',
  '.agbbd...',
  'agbbbbd..',
  'abbbbbd..',
  'abbbbbd..',
  '.dbbbd...',
  '..dddhh..',
  '......hh.',
  '.......hh',
]

/** Close: a pewter boss on the folio's top-right corner, its cross X, its shadow S. */
export const BOSS: readonly string[] = [
  '..ooooooo..',
  '.oAAAAAAAo.',
  'oAAaaaaaamo',
  'oAaXaaaXamo',
  'oAaaXaXaamo',
  'oAaaaXaaamo',
  'oAaaXaXaamo',
  'oAaXaaaXamo',
  'oAmmmmmmmdo',
  '.odddddddo.',
  '..ooooooo..',
  '...SSSSSSS.',
]

/** The diamond at the end of a heading's rule, 5×5. */
export const DIAMOND: readonly string[] = ['..#..', '.###.', '##.##', '.###.', '..#..']

export interface SpritePath { d: string; fill: string }

/** One path per colour, a run of lit pixels per row as one rectangle. Letters not in the palette stay empty. */
export function spritePaths(rows: readonly string[], palette: Readonly<Record<string, string>>): SpritePath[] {
  const by = new Map<string, string>()
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]!
      if (!palette[ch]) { x++; continue }
      let e = x
      while (e + 1 < row.length && row[e + 1] === ch) e++
      by.set(ch, (by.get(ch) ?? '') + `M${x} ${y}h${e - x + 1}v1h-${e - x + 1}z`)
      x = e + 1
    }
  })
  return [...by].map(([ch, d]) => ({ d, fill: palette[ch]! }))
}

// ---- the wall's panel (WallPanel.vue) and the corner's belt (WallControls.vue), 21.12.2026 ----

/**
 * The panel, Live · Countries · Communities · Prices: a folio of Find's
 * leather, a little slimmer and with no ribbon. Its cloth bookmarks stick out
 * of its left edge (on a phone, its top edge); closed, it slides away past the
 * edge of the screen and only they show. Art pixels unless named.
 */
export const PANEL = {
  /** From the cover's left and right edges to the words. */
  side: 12,
  /** From the top of the cover to the words. */
  top: 13,
  /** From the words to the bottom of the cover's front edge. */
  bottom: 17,
  /** Wide screens, CSS px: the folio's width, its top edge under the header, the room kept below it for the belt. */
  widthPx: 424,
  topPx: 84,
  belowPx: 88,
  /** A phone's sheet: its top edge this far down the screen. */
  phoneTop: 0.355,
  /** The shortest folio on a wide screen: all four bookmarks against its edge. */
  minH: 72,
  /** Bookmarks down a wide screen's left edge: the first one's top, the step between them, their height. */
  marks: { first: 14, step: 13, h: 11 },
  /** Along a phone's top edge: the first one's left, the step, the width, how far they stick up, how much shows with the sheet down. */
  phoneMarks: { first: 4, step: 15, w: 13, up: 16, show: 13 },
} as const

export interface PanelLayout {
  /** CSS px per art pixel. */
  k: number
  /** The folio's width, art pixels. */
  w: number
  /** Its top edge, CSS px from the top of the screen. */
  top: number
  /** The tallest it can be (wide screens: longer pages scroll inside), or a phone's sheet, art pixels. */
  maxH: number
}

/** Where the panel goes: by the right edge under the header, or a sheet from the bottom on a phone. */
export function panelLayout(vw: number, vh: number, dpr = 1, phone = false): PanelLayout {
  if (phone) {
    const k = snapPx(Math.min(3, (vw - 6) / 128), dpr)
    const top = Math.max(150, Math.round(vh * PANEL.phoneTop))
    // The sheet reaches past the bottom of the screen: its front edge stays out of sight.
    return { k, w: Math.floor((vw - 6) / k), top, maxH: Math.ceil((vh - top) / k) + 8 }
  }
  const k = snapPx(vh >= 700 ? 4 : 3, dpr)
  const maxH = Math.floor((vh - PANEL.topPx - PANEL.belowPx) / k)
  return { k, w: Math.round(PANEL.widthPx / k), top: PANEL.topPx, maxH: Math.max(PANEL.top + PANEL.bottom + 24, maxH) }
}

/** The folio's height in art pixels for a page this tall (CSS px), from minH up to maxH. */
export function panelHeight(pagePx: number, k: number, maxH: number): number {
  return Math.min(maxH, Math.max(PANEL.minH, PANEL.top + Math.ceil(pagePx / k - 1e-6) + PANEL.bottom))
}

/**
 * How far the folio moves when it closes, CSS px: to the right until only
 * `PANEL.marks.h` art px of the bookmarks show past the screen's edge (`gap`
 * is the folio's distance from it), or down a phone's screen until
 * `phoneMarks.show` of them show above its bottom.
 */
export function panelAway(lay: PanelLayout, vh: number, phone = false, gap = 16): number {
  if (phone) return vh - lay.top + (PANEL.phoneMarks.up - PANEL.phoneMarks.show) * lay.k
  return (lay.w + 1) * lay.k + gap
}

/** The panel's folio, and the settings' small one: Find's, a sheet thinner, no ribbon. */
export function panelGeo(W: number, H: number): FolioGeo {
  const FE = 4
  const S = 3
  const YF = H - 1 - FE
  return {
    W, H, YF,
    PX0: 6, PX1: W - 7, PY0: 6, PY1: YF - 3 - S, S,
    FI: 3, CAP: 7, RX: -1, shade: 0.04,
    cw: W + 2 + FOLIO.shadow.x,
    ch: H + 2 + FOLIO.shadow.y,
  }
}

/** One column of a turning sheet. */
export interface SheetColumn {
  i: number
  x: number
  top: number
  bot: number
  /** Height above the page, for drawing back to front. */
  z: number
  /** Light on it, 0..1. */
  light: number
}

/** Columns of a turning sheet, from the binding (i = 0) to its free edge. */
export const SHEET_STEPS = 200

/**
 * The top sheet turning on the folio's left edge: th 0 lies flat, PI / 2
 * stands up on the edge. The free edge lags behind, so the sheet curls.
 */
export function sheetColumns(g: FolioGeo, th: number): SheetColumn[] {
  const n = SHEET_STEPS, w = g.PX1 - g.PX0, s = Math.sin(th)
  const out: SheetColumn[] = []
  let X = 0, Z = 0
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const phi = Math.min(Math.PI * 0.62, th + 0.7 * s * (1 - f) * (1 - f))
    if (i > 0) {
      X += (w / n) * Math.cos(phi)
      Z += (w / n) * Math.sin(phi)
    }
    const lift = 0.07 * Z
    const light = Math.max(0, Math.min(1, 0.92 * Math.cos(phi) + 0.5 * Math.sin(phi) * (1 - f)))
    out.push({ i, x: Math.round(g.PX0 + X), top: Math.round(g.PY0 - lift), bot: Math.round(g.PY1 - lift), z: Z, light })
  }
  return out
}

/** The first column past the sheet: the page under it shows from there. */
export function sheetEdge(cols: readonly SheetColumn[]): number {
  let m = -Infinity
  for (const c of cols) m = Math.max(m, c.x)
  return m + 1
}

/** A turn of the page: the sheet at angle th, its shadow past the free edge. Returns sheetEdge. */
export function paintSheet(ctx: Ctx, g: FolioGeo, th: number): number {
  const put = painter(ctx)
  const P = (c: string, x: number, y: number, w = 1, h = 1) => put(c, x + 1, y + 1, w, h)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const cols = sheetColumns(g, th)
  const edge = sheetEdge(cols)
  const n = SHEET_STEPS, i0 = Math.round(0.04 * n), i1 = Math.round(0.96 * n)
  const FRONT = ['#120A0E', '#181015', '#1F141A', '#291C22']
  for (const c of [...cols].sort((a, b) => a.z - b.z)) {
    P(FRONT[Math.min(3, Math.floor(c.light * 4))]!, c.x, c.top, 1, c.bot - c.top + 1)
    if (c.light > 0.6) P('#3A2930', c.x, c.top)
    P('#120A0E', c.x, c.bot)
    // The frame, as on the page.
    if (c.i === i0 || c.i === i1) P('#4E1D23', c.x, c.top + g.FI, 1, c.bot - c.top - 2 * g.FI)
    else if (c.i > i0 && c.i < i1) { P('#4E1D23', c.x, c.top + g.FI); P('#4E1D23', c.x, c.bot - g.FI) }
    // The free edge catches the light.
    if (c.i === n) P(c.light > 0.3 ? '#4A3841' : '#2E2027', c.x, c.top + 1, 1, c.bot - c.top - 1)
  }
  outline(ctx, '#07050A')
  // Its shadow on the page: a checker of darkness just past the free edge, under the outline.
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = 'rgba(5, 2, 4, 0.55)'
  const tail = Math.round(2 + 6 * Math.sin(th))
  for (let x = edge; x <= Math.min(g.PX1, edge + tail - 1); x++) {
    for (let y = g.PY0 + 1; y < g.PY1; y++) if (((x + y) & 1) === 0) ctx.fillRect(x + 1, y + 1, 1, 1)
  }
  ctx.restore()
  return edge
}

/** The corner's belt, art pixels: its size, where its three bosses sit along it (the guide, the sound, the settings), how far they stand above it. */
export const BELT = { w: 58, h: 9, bosses: [7, 23, 39], up: 2 } as const

/** The belt: leather stitched along both edges, riveted metal tips. Its canvas is (W + 5) × (H + 6). */
export function paintBelt(ctx: Ctx, W: number, H: number) {
  const put = painter(ctx)
  const P = (c: string, x: number, y: number, w = 1, h = 1) => put(c, x + 1, y + 1, w, h)
  const r = rng(5)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const FE = 2, X0 = 0, X1 = W - 1, Y0 = 0, Y1 = H - 1, YF = Y1 - FE
  const skip = (y: number) => (y === Y0 || y === Y1 ? 1 : 0)
  for (let y = Y0; y <= Y1; y++) {
    const s = skip(y), xa = X0 + s, xb = X1 - s
    let c = '#47161C'
    if (y === Y0) c = '#6E262D'
    else if (y === Y0 + 1) c = '#581C22'
    else if (y === YF) c = '#38121A'
    else if (y === YF + 1) c = '#64222A'
    else if (y === Y1) c = '#1C070A'
    P(c, xa, y, xb - xa + 1, 1)
  }
  for (let y = Y0 + 2; y < YF; y++) {
    for (let x = X0 + 5; x < X1 - 4; x++) {
      const v = r()
      if (v < 0.03) P('#3B1217', x, y)
      else if (v < 0.045) P('#561C22', x, y)
    }
  }
  for (let x = X0 + 6; x <= X1 - 6; x++) {
    if ((x >> 1) & 1) continue
    P('#73303A', x, Y0 + 1); P('#2A0B0F', x, Y0 + 2)
    P('#73303A', x, YF - 1)
  }
  for (let x = X0 + 6; x < X1 - 5; x++) if (r() < 0.12) P('#7E343C', x, YF + 1)
  for (const side of [0, 1]) {
    for (let y = Y0; y <= Y1; y++) {
      const s = skip(y)
      for (let i = s; i < 4; i++) {
        const x = side ? X1 - i : X0 + i
        let c = '#56434C'
        if (y === Y0) c = '#86707B'
        else if (y === YF + 1) c = '#6E5A64'
        else if (y > YF + 1) c = '#2C2227'
        else if (y === YF) c = '#3A2D34'
        else if (i === s) c = side ? '#3A2D34' : '#6E5A64'
        if (i === 3 && y <= YF) c = side ? '#6E5A64' : '#241A1F'
        P(c, x, y)
      }
    }
    const rx = side ? X1 - 2 : X0 + 1, ry = Math.floor((Y0 + YF) / 2)
    P('#A08A96', rx, ry - 2); P('#241A1F', rx + 1, ry - 1)
    P('#A08A96', rx, ry + 1); P('#241A1F', rx + 1, ry + 2)
  }
  // The left tip shades the leather to its right.
  for (let y = Y0 + 1; y <= YF; y++) P('#2B0C10', X0 + 4, y)
  outline(ctx, '#07050A')
  dropShadow(ctx, 2, 3, 0.5)
}

/**
 * A round pewter boss, domed (size × size + its shadow row): the rim lit up
 * and left (A), dark down and right (d), a 7 × 7 picture struck into its
 * face (X), its shadow (S) under it.
 */
export function roundBoss(pic: readonly string[], size = 13): string[] {
  const c = (size - 1) / 2, R = size / 2 - 0.15
  const inside = (x: number, y: number) => Math.hypot(x - c, y - c) <= R
  const at = Math.floor((size - 7) / 2)
  const rows: string[] = []
  for (let y = 0; y <= size; y++) {
    let row = ''
    for (let x = 0; x < size; x++) {
      if (!inside(x, y)) { row += y > 0 && inside(x, y - 1) ? 'S' : '.'; continue }
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) { row += 'o'; continue }
      const dx = x - c, dy = y - c, lit = -(dx + dy) / Math.SQRT2
      let ch = 'a'
      if (Math.hypot(dx, dy) >= c - 1.5) ch = lit > 1.4 ? 'A' : lit < -1.4 ? 'd' : 'm'
      const px = x - at, py = y - at
      if (px >= 0 && py >= 0 && px < 7 && py < 7 && pic[py]![px] === '#') ch = 'X'
      else if (ch === 'a' && lit > 3.2) ch = 'g'
      row += ch
    }
    rows.push(row)
  }
  return rows
}

/** The pictures struck into the corner's bosses, 7 × 7. */
export const SOUND_ON: readonly string[] = ['...#...', '..##.#.', '####..#', '####..#', '####..#', '..##.#.', '...#...']
export const SOUND_OFF: readonly string[] = ['...#...', '..##...', '####...', '####...', '####...', '..##...', '...#...']
/** The guide. */
export const ASK: readonly string[] = ['..###..', '.##.##.', '....##.', '...##..', '...##..', '.......', '...##..']
export const GEAR: readonly string[] = ['...#...', '.#####.', '.#...#.', '##...##', '.#...#.', '.#####.', '...#...']
/** Pewter: the bosses' colours (the close boss on the corner too); the struck picture takes the button's colour. */
export const PEWTER: Readonly<Record<string, string>> = {
  o: '#07050A', A: '#A08A96', a: '#6E5A64', m: '#56434C', d: '#3A2D34', g: '#7E6A74', S: 'rgba(7, 5, 10, 0.55)', X: 'currentColor',
}

/** A settings switch as a lever in a slot, 12 × 6: off (knob left) and on (red, knob right). */
export const LEVER_OFF: readonly string[] = ['.oooooooooo.', 'oAAAaddddddo', 'oAaamffffffo', 'oAaamffffffo', 'omDDDllllllo', '.oooooooooo.']
export const LEVER_ON: readonly string[] = ['.oooooooooo.', 'oRRRRRRAAAao', 'orrrrrrAaamo', 'orrrrrrAaamo', 'ossssssmDDDo', '.oooooooooo.']
export const LEVER_COLORS: Readonly<Record<string, string>> = {
  o: '#07050A', A: '#A08A96', a: '#6E5A64', m: '#56434C', D: '#3A2D34', d: '#0B0608', f: '#150D11', l: '#3A2930', R: '#E8564A', r: '#CF312A', s: '#8E1F1A',
}

/** Small pictures on the panel's pages, 7 × 7: the heart's pace (lit and shaded), a plain heart, a lock. */
export const HEART_SMALL: readonly string[] = ['.......', '.hh.##.', '#h####s', '######s', '.####s.', '..##s..', '...s...']
export const HEART_PLAIN: readonly string[] = ['.......', '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
export const LOCK: readonly string[] = ['..###..', '.#...#.', '.#...#.', '#######', '###.###', '###.###', '#######']
