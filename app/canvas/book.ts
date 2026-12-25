/**
 * The purchase book's pixel art (components/PurchaseBook.vue, 21.12.2026):
 * the leather cover, the block of pages and a page turning over. Each is drawn
 * into a small canvas, one canvas pixel per art pixel, that the page scales up
 * without smoothing. The noise is seeded, so the book looks the same every
 * time. Geometry, the turn and the fit to the screen are pure and covered by
 * tests/book.test.ts; the painters only draw.
 */

/** The art in art pixels: two pages side by side with the cover around them. */
export const ART_W = 264
export const ART_H = 182
/** A page runs from its outer edge (u = 0) to the spine (u = PAGE_U). */
export const PAGE_U = 112

/**
 * The whole scene in art pixels: the art (at artX, artY), the tab above it
 * and the bookmarks sticking out on the right. On phones only one page shows:
 * `page` is the window onto it, from the spine to the bookmarks.
 */
export const SCENE = { w: 296, h: 198, artX: 16, artY: 13, page: { x: 143, w: 146 } } as const

/** CSS px a phone's page needs for its longest step (pay, a gift, two-line notes). */
export const PHONE_PAGE_PX = 400
/** And for the profile's pages (the ledger, the seals on their rods), where the screen has room. */
export const PROFILE_PAGE_PX = 540

export interface BookLayout {
  /** Two pages, or one (the right one) on a phone. */
  kind: 'spread' | 'page'
  /** CSS px per art pixel: always a whole number of device pixels, so the pixels stay square. */
  k: number
  /** Extra page height in art pixels: a phone's page grows to fit its text. */
  dh: number
}

/** How big the book can be on this screen; `pagePx`: what a phone's page needs. */
export function bookLayout(vw: number, vh: number, dpr = 1, pagePx = PHONE_PAGE_PX): BookLayout {
  const snap = (k: number) => Math.max(1, Math.floor(k * dpr + 1e-6)) / dpr
  if (vw >= 760) {
    return { kind: 'spread', k: snap(Math.min(4, (vw - 32) / SCENE.w, (vh - 24) / SCENE.h)), dh: 0 }
  }
  const k = snap(Math.min(3.5, vw / SCENE.page.w))
  // The page's text keeps a minimum size (13 px), so a smaller k needs more
  // art pixels: the text box (108 art px tall at dh 0) gets pagePx.
  const want = Math.ceil(pagePx / k) - 108
  const room = Math.floor((vh - 16) / k) - SCENE.h
  const dh = Math.max(0, Math.min(120, want, room))
  return { kind: 'page', k, dh }
}

/** Seeded random numbers in 0..1 (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A smooth curve through the points with no overshoot (a monotone cubic),
 * sampled at every column u = 0..PAGE_U and rounded to whole pixels.
 */
export function mono(pts: readonly (readonly [number, number])[]): number[] {
  const n = pts.length
  const d: number[] = []
  const m: number[] = []
  const out: number[] = []
  for (let k = 0; k < n - 1; k++) d.push((pts[k + 1]![1] - pts[k]![1]) / (pts[k + 1]![0] - pts[k]![0]))
  m.push(d[0]!)
  for (let k = 1; k < n - 1; k++) m.push(d[k - 1]! * d[k]! <= 0 ? 0 : 2 / (1 / d[k - 1]! + 1 / d[k]!))
  m.push(d[n - 2]!)
  let k = 0
  for (let u = 0; u <= PAGE_U; u++) {
    while (k < n - 2 && u > pts[k + 1]![0]) k++
    const [x0, y0] = pts[k]!
    const y1 = pts[k + 1]![1]
    const h = pts[k + 1]![0] - x0
    const t = (u - x0) / h
    const t2 = t * t
    const t3 = t2 * t
    out.push(Math.round((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[k]! + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m[k + 1]!))
  }
  return out
}

/** One page block, left or right. */
export interface Side {
  /** Top and bottom edge of the top sheet at each u. */
  top: number[]
  bot: number[]
  /** The canvas column of u. */
  x: (u: number) => number
  /** Outwards: -1 for the left page, 1 for the right. */
  dir: -1 | 1
  /** Top and bottom, also for the two columns just outside the outer edge (u = -1, -2), bowed in. */
  T: (u: number) => number
  B: (u: number) => number
}

export interface BookGeo {
  dh: number
  w: number
  h: number
  side: readonly [Side, Side]
}

const geos = new Map<number, BookGeo>()

/** The pages' shape: tops that curl up at the edges and dip at the spine, bottoms that sag towards it. */
export function bookGeo(dh = 0): BookGeo {
  const got = geos.get(dh)
  if (got) return got
  const topL = mono([[0, 20], [1, 16], [2, 14], [4, 12], [10, 9.5], [28, 6.5], [48, 5.2], [70, 6], [88, 8.5], [100, 12], [107, 16], [112, 22]])
  const topR = mono([[0, 19], [1, 15], [2, 13], [4, 11.4], [10, 9], [30, 6.2], [52, 5], [74, 6.2], [90, 9], [101, 12.6], [107, 16.4], [112, 22]])
  const botL = mono([[0, 137], [1, 139.5], [2, 141], [5, 142.2], [25, 143.4], [55, 144.6], [80, 145], [96, 146], [105, 148], [112, 152]]).map((y) => y + dh)
  const botR = mono([[0, 136], [1, 138.5], [2, 140], [5, 141.5], [25, 143], [55, 144.4], [80, 145], [96, 146], [105, 148], [112, 152]]).map((y) => y + dh)
  const side = (top: number[], bot: number[], x: (u: number) => number, dir: -1 | 1): Side => ({
    top, bot, x, dir,
    T: (u) => (u >= 0 ? top[u]! : top[0]! + (u === -1 ? 22 : 50)),
    B: (u) => (u >= 0 ? bot[u]! : bot[0]! - (u === -1 ? 22 : 50)),
  })
  const g: BookGeo = {
    dh,
    w: ART_W,
    h: ART_H + dh,
    side: [side(topL, botL, (u) => 18 + u, -1), side(topR, botR, (u) => 245 - u, 1)],
  }
  geos.set(dh, g)
  return g
}

type Ctx = CanvasRenderingContext2D

export function painter(ctx: Ctx) {
  return (c: string, x: number, y: number, w = 1, h = 1) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
}

/** A one-pixel outline round everything drawn so far. */
export function outline(ctx: Ctx, color: string) {
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const d = ctx.getImageData(0, 0, W, H).data
  const a = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3]! > 0
  ctx.fillStyle = color
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** A hard shadow of everything drawn so far, offset and see-through, under it. */
export function dropShadow(ctx: Ctx, dx: number, dy: number, alpha: number) {
  const sh = document.createElement('canvas')
  sh.width = ctx.canvas.width
  sh.height = ctx.canvas.height
  const sx = sh.getContext('2d')
  if (!sx) return
  sx.drawImage(ctx.canvas, 0, 0)
  sx.globalCompositeOperation = 'source-in'
  sx.fillStyle = '#000'
  sx.fillRect(0, 0, sh.width, sh.height)
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.globalAlpha = alpha
  ctx.drawImage(sh, dx, dy)
  ctx.restore()
}

/** Under the pages: the leather cover with its stitching, scuffs and metal corners, and the ribbon. */
export function paintUnder(ctx: Ctx, g: BookGeo) {
  const P = painter(ctx)
  const r = rng(7)
  const dh = g.dh
  ctx.clearRect(0, 0, g.w, g.h)
  const X0 = 2, X1 = 261, Y0 = 26, YF = 160 + dh, Y1 = 165 + dh
  const R = [3, 2, 1, 1]
  const skip = (y: number) => {
    const a = y - Y0, b = Y1 - y
    return a < R.length ? R[a]! : b < R.length ? R[b]! : 0
  }
  const inFace = (x: number, y: number) => y >= Y0 && y <= YF && x >= X0 + skip(y) && x <= X1 - skip(y)
  // A mark on the face, placed for the desktop book: taller pages spread it down.
  const fy = (y: number) => Math.round(Y0 + ((y - Y0) * (YF - Y0)) / (160 - Y0))
  // The cover: the face, then its front edge.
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
    if (y > Y0 + 1 && y < YF) {
      P('#5A1D23', xa, y)
      P('#33101A', xb, y)
    }
  }
  // Leather grain.
  for (let y = Y0 + 2; y < YF; y++) {
    for (let x = X0 + 2; x < X1 - 1; x++) {
      const v = r()
      if (v < 0.028) P('#3B1217', x, y)
      else if (v < 0.04) P('#561C22', x, y)
    }
  }
  // Stitching.
  for (let y = 31; y <= 155 + dh; y++) {
    if ((y >> 1) % 2 === 0) {
      P('#73303A', 6, y); P('#2A0B0F', 7, y)
      P('#73303A', 257, y); P('#2A0B0F', 258, y)
    }
  }
  for (let x = 8; x <= 255; x++) {
    if ((x >> 1) % 2 === 0) {
      P('#73303A', x, 156 + dh)
      P('#2A0B0F', x, 157 + dh)
    }
  }
  // Scuffed corners and edge wear.
  const scuff = (cx: number, cy: number, rad: number, c: string) => {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const x = cx + dx, y = cy + dy
        if (Math.abs(dx) + Math.abs(dy) > rad || !inFace(x, y) || ((x + y) & 1) || r() > 0.75) continue
        P(c, x, y)
      }
    }
  }
  scuff(X0 + 1, Y0 + 1, 6, '#6A2830'); scuff(X1 - 1, Y0 + 1, 6, '#6A2830')
  scuff(X0 + 2, YF - 1, 7, '#6A2830'); scuff(X1 - 2, YF - 1, 7, '#6A2830')
  scuff(90, YF - 1, 4, '#5E232A'); scuff(196, YF - 2, 3, '#5E232A')
  for (let x = X0 + 4; x < X1 - 4; x++) if (r() < 0.1) P('#7E343C', x, YF + 1)
  const scratches: [number, number, number, number, number][] = [
    [4, fy(70), 1, 1, 4], [5, fy(112), 1, -1, 3], [258, fy(96), -1, 1, 4], [256, fy(132), -1, 1, 3],
    [28, 158 + dh, 1, -1, 4], [214, 159 + dh, 1, -1, 3],
  ]
  for (const [x, y, dx, dy, n] of scratches) for (let i = 0; i < n; i++) P('#63242B', x + dx * i, y + dy * i)
  // Metal corner caps.
  const capAt = (cx: number, cy: number, sx: number, sy: number) => {
    for (let dy = 0; dy <= 11; dy++) {
      for (let dx = 0; dx <= 11 - dy; dx++) {
        const x = cx + sx * dx, y = cy + sy * dy
        if (!inFace(x, y)) continue
        let c = '#56434C'
        if (dx + dy === 11) c = '#241A1F'
        else if ((dy === 0 && sy > 0) || (dx === 0 && sx > 0)) c = '#86707B'
        else if ((dy === 0 && sy < 0) || (dx === 0 && sx < 0)) c = '#3A2D34'
        P(c, x, y)
      }
    }
    const rx = cx + sx * 3, ry = cy + sy * 3
    P('#A08A96', rx, ry)
    P('#241A1F', rx + 1, ry + 1)
  }
  capAt(X0, Y0, 1, 1); capAt(X1, Y0, -1, 1)
  capAt(X0, YF, 1, -1); capAt(X1, YF, -1, -1)
  for (let y = YF + 1; y <= Y1; y++) {
    for (let i = 0; i <= 11; i++) {
      const c = y === YF + 1 ? '#6E5A64' : y === Y1 ? '#1E161A' : '#3A2D34'
      if (X0 + i >= X0 + skip(y)) P(c, X0 + i, y)
      if (X1 - i <= X1 - skip(y)) P(c, X1 - i, y)
    }
  }
  // The spine's end, between the two blocks of pages.
  for (let y = YF - 5; y <= Y1 + 2; y++) {
    const c = y < YF ? '#2E0E13' : y === YF ? '#3A1217' : y === YF + 1 ? '#5A1D23' : y > Y1 ? '#1A0709' : '#260A0E'
    P(c, 125, y, 14, 1)
    if (y > YF) {
      P('#120507', 125, y)
      P('#120507', 138, y)
    }
  }
  // The ribbon: from under the pages, over the cover's edge, down onto the wall.
  const RX = 50
  for (let y = 140 + dh; y <= 177 + dh; y++) {
    const notch = y - (174 + dh)
    for (let i = 0; i < 8; i++) {
      if (notch >= 1 && i >= 4 - notch && i <= 3 + notch) continue
      let c = i < 2 ? '#E8564A' : i >= 6 ? '#9A231D' : '#CF312A'
      if (y > YF && y <= Y1) c = i < 2 ? '#B93429' : i >= 6 ? '#701812' : '#9E261E'
      if (y === Y1 + 1) c = i < 2 ? '#F07060' : i >= 6 ? '#B02A22' : '#E0453A'
      P(c, RX + i, y)
    }
    if (y > 168 + dh && y < 175 + dh && (y & 1)) P('#B02A22', RX + 3, y)
  }
  for (let y = 146 + dh; y <= YF; y++) P('#260A0E', RX + 8, y)
  outline(ctx, '#07050A')
  dropShadow(ctx, 3, 6, 0.5)
}

/** The block of pages: the sheets' edges, the top sheets with their wear, the inner frame and a dog-ear. */
export function paintPages(ctx: Ctx, g: BookGeo) {
  const P = painter(ctx)
  const r = rng(11)
  const dh = g.dh
  ctx.clearRect(0, 0, g.w, g.h)
  // A spot on a page, placed for the desktop book: taller pages spread it down.
  const py = (y: number) => Math.round(5 + ((y - 5) * (147 + dh)) / 147)
  // Stacked sheets peeking out below and outside.
  const EDGE = ['#100A0D', '#604450', '#3A2830', '#573C45', '#36252C', '#4E353D', '#2B1C22']
  for (let k = EDGE.length; k >= 1; k--) {
    for (const sd of g.side) {
      for (let u = -2; u <= PAGE_U; u++) {
        let c = EDGE[k - 1]!
        if (k > 1) {
          const v = r()
          if (v < 0.045) c = '#70535C'
          else if (v < 0.08) c = '#22161B'
        }
        const x = sd.x(u) + sd.dir * k, y0 = sd.T(u) + k, y1 = sd.B(u) + k
        P(c, x, y0, 1, y1 - y0 + 1)
      }
    }
  }
  // The top sheets, darker towards the spine.
  const TONES = ['#0F090C', '#160D11', '#1B1116', '#1F1419']
  const tone = (s: number) => (s <= 2 ? 0 : s <= 5 ? 0.5 : s <= 11 ? 1 : s <= 14 ? 1.5 : s <= 25 ? 2 : s <= 28 ? 2.5 : 3)
  for (const sd of g.side) {
    for (let u = -2; u <= PAGE_U; u++) {
      const x = sd.x(u), y0 = sd.T(u), y1 = sd.B(u), t = tone(PAGE_U - u)
      if (u < 0) {
        P('#1A1015', x, y0, 1, y1 - y0 + 1)
        continue
      }
      if (t % 1 === 0) P(u <= 1 ? '#1A1015' : TONES[t]!, x, y0, 1, y1 - y0 + 1)
      else for (let y = y0; y <= y1; y++) P(TONES[((x + y) & 1) ? Math.floor(t) : Math.ceil(t)]!, x, y)
      if (u < 100) {
        // The curved top catches the light.
        P('#3A2930', x, y0)
        P('#271A21', x, y0 + 1)
        if ((x + y0) & 1) P('#271A21', x, y0 + 2)
        if (u > 2 && u < 70 && ((x + y0) & 1) === 0) P('#24171D', x, y0 + 3)
      }
      P('#150C10', x, y1)
    }
  }
  // The gutter.
  for (let y = 22; y <= 152 + dh; y++) P('#0A0507', 131, y, 2, 1)
  // Worn patches: a few overlapping soft blobs, dithered, thinning out at the rim.
  const patch = (sd: Side, uc: number, yc: number, rad: number) => {
    const blobs: [number, number, number][] = [[0, 0, rad], [rad * 0.6, -rad * 0.3, rad * 0.6], [-rad * 0.5, rad * 0.4, rad * 0.5]]
    for (let du = -rad * 2; du <= rad * 2; du++) {
      for (let dy = -rad * 2; dy <= rad * 2; dy++) {
        const u = uc + du, y = yc + dy, x = sd.x(u)
        if (u < 2 || u > 108 || ((x + y) & 1)) continue
        let p = 0
        for (const [bu, by, br] of blobs) {
          const dd = Math.hypot(du - bu, (dy - by) * 1.3) / br
          if (dd < 1) p = Math.max(p, 0.9 * (1 - dd * dd))
        }
        if (r() < p) P(r() < 0.25 ? '#2B1D24' : '#251920', x, y)
      }
    }
  }
  const [left, right] = g.side
  patch(left, 16, py(126), 7); patch(left, 92, py(32), 5)
  patch(right, 66, py(124), 7); patch(right, 20, py(62), 5); patch(right, 96, py(88), 4)
  // Specks.
  for (const sd of g.side) {
    for (let i = 0; i < 7; i++) {
      const u = 10 + Math.floor(r() * 90), y = sd.top[u]! + 10 + Math.floor(r() * (110 + dh))
      P('#140B0F', sd.x(u), y)
      if (r() < 0.5) P('#140B0F', sd.x(u) + 1, y)
    }
  }
  // The inner frame, notched at the corners, with a small diamond on top.
  const FR = '#4E1D23', FH = '#7A2A30'
  for (const sd of g.side) {
    const a = 7, b = 104
    const yT = (u: number) => sd.top[u]! + 6
    const yB = (u: number) => sd.bot[u]! - 6
    const px = (u: number, y: number, c = FR) => P(c, sd.x(u), y)
    for (let u = a + 3; u <= b - 3; u++) { px(u, yT(u)); px(u, yB(u)) }
    for (const [c, e] of [[a + 3, a], [b - 3, b]] as const) {
      const yt = yT(c), yb = yB(c)
      for (let i = 0; i <= 3; i++) { px(c, yt + i); px(c, yb - i) }
      for (let u = Math.min(c, e); u <= Math.max(c, e); u++) { px(u, yt + 3); px(u, yb - 3) }
      for (let y = yt + 3; y <= yb - 3; y++) px(e, y)
    }
    const m = 56, y = yT(m)
    for (const [du, dy] of [[0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [1, 1], [0, 2], [0, 0]] as const) px(m + du, y + dy, FH)
    px(m - 1, y, '#1F1419')
    px(m + 1, y, '#1F1419')
  }
  // A dog-eared corner, bottom right: the page beneath shows through the fold.
  const F = 11, base = right.bot[F]!
  for (let u = 0; u <= F + 1; u++) {
    for (let d = 0; d <= F + 1; d++) {
      const x = right.x(u), y = base - d
      if (y > right.bot[u]!) continue
      let c: string | null = null
      if (u + d < F - 1) c = y === right.bot[u] ? '#150C10' : '#1C1217'
      else if (u + d === F - 1) c = '#120A0E'
      else if (u <= F && d <= F) {
        if (u === F || d === F) c = '#0B0608'
        else if (u + d === F) c = '#7A6470'
        else if (u + d === F + 1) c = '#5C4852'
        else c = u + d > F + 6 ? '#3E2E36' : '#4A3841'
      } else if ((u === F + 1 && d <= F) || (d === F + 1 && u <= F)) c = '#130B0F'
      if (c) P(c, x, y)
    }
  }
  outline(ctx, '#07050A')
  dropShadow(ctx, 2, 3, 0.4)
}

/** Columns of the turning sheet, from the spine (i = 0) to its free edge (i = FLIP_STEPS). */
export const FLIP_STEPS = 180

export interface FlipColumn {
  i: number
  x: number
  top: number
  bot: number
  /** How far the sheet is lifted off the book here, art px. */
  lift: number
  /** Height above the book, for drawing back to front. */
  z: number
  /** Light on this bit of the sheet, 0..1. */
  light: number
  /** The side facing up: the front of the sheet, or its back once it is past upright. */
  front: boolean
}

/**
 * The sheet at angle th: 0 lies flat where it starts, PI flat on the other
 * side. dir 1 turns forward (right page over to the left), -1 back. The free
 * edge lags behind the spine, so the sheet curls as it goes.
 */
export function flipColumns(g: BookGeo, th: number, dir: 1 | -1): FlipColumn[] {
  const n = FLIP_STEPS, s = Math.sin(th), q = th / Math.PI
  const from = dir > 0 ? g.side[1] : g.side[0]
  const to = dir > 0 ? g.side[0] : g.side[1]
  const xs = dir > 0 ? 132.6 : 130.4
  const out: FlipColumn[] = []
  let X = 0, Z = 0
  for (let i = 0; i <= n; i++) {
    const f = i / n, phi = Math.min(Math.PI, th + 0.6 * s * (1 - f))
    if (i > 0) {
      X += (PAGE_U / n) * Math.cos(phi)
      Z += (PAGE_U / n) * Math.sin(phi)
    }
    const u = Math.round((1 - f) * PAGE_U)
    const lift = 0.17 * Z
    const top = from.top[u]! + (to.top[u]! - from.top[u]!) * q - lift
    const bot = from.bot[u]! + (to.bot[u]! - from.bot[u]!) * q - lift
    const nx = -Math.sin(phi) * dir, nz = Math.cos(phi), front = nz >= 0
    const light = Math.max(0, (front ? 1 : -1) * (nx * -0.45 + nz * 0.89))
    out.push({ i, x: Math.round(xs + dir * X), top: Math.round(top), bot: Math.round(bot), lift, z: Z, light, front })
  }
  return out
}

/** A page turn takes this long… */
export const TURN_MS = 640

/** …eased in and out (cubic), t in 0..1 → the sheet's angle. */
export function turnAngle(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  const e = c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
  return Math.max(0.02, e * Math.PI)
}

/** The turning sheet at angle th, with its shadow on the book where it would lie flat. */
export function paintFlip(ctx: Ctx, g: BookGeo, th: number, dir: 1 | -1) {
  const P = painter(ctx)
  ctx.clearRect(0, 0, g.w, g.h)
  const cols = flipColumns(g, th, dir)
  const FRONT = ['#120A0E', '#181015', '#1F141A', '#291C22']
  const BACK = ['#150D11', '#1C1217', '#23171D', '#2E2027']
  const foot = new Map<number, [number, number]>()
  for (const c of cols) {
    const t = Math.round(c.top + c.lift), b = Math.round(c.bot + c.lift), o = foot.get(c.x)
    foot.set(c.x, o ? [Math.min(o[0], t), Math.max(o[1], b)] : [t, b])
  }
  const n = FLIP_STEPS, i0 = Math.round(0.07 * n), i1 = Math.round(0.93 * n)
  for (const c of [...cols].sort((p, q) => p.z - q.z)) {
    P((c.front ? FRONT : BACK)[Math.min(3, Math.floor(c.light * 4.2))]!, c.x, c.top, 1, c.bot - c.top + 1)
    if (c.light > 0.55) P('#3A2930', c.x, c.top)
    P('#120A0E', c.x, c.bot)
    // The inner frame, as on the pages.
    if (c.i === i0 || c.i === i1) P('#4E1D23', c.x, c.top + 6, 1, c.bot - c.top - 11)
    else if (c.i > i0 && c.i < i1) { P('#4E1D23', c.x, c.top + 6); P('#4E1D23', c.x, c.bot - 6) }
    // The free edge catches the light.
    if (c.i === n) P(c.light > 0.3 ? '#4A3841' : '#2E2027', c.x, c.top + 1, 1, c.bot - c.top - 1)
  }
  outline(ctx, '#07050A')
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = 'rgba(5,2,4,0.6)'
  foot.forEach(([t, b], x) => {
    for (let y = t; y <= b; y++) if (((x + y) & 1) === 0) ctx.fillRect(x, y, 1, 1)
  })
  ctx.restore()
}
