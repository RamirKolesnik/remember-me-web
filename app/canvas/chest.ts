/**
 * A wrapped gift, 23.12.2026: "the chest with the seal", the owner's pick of
 * three in place of the red box with a bow; at his word the same day, it
 * fills its cell, like a photo (no dark niche round it). A mahogany chest
 * seen from the front: its lid a dome (lit along the top, its planks closer
 * together where it curves away), pewter straps (big: rivets too), a red
 * ribbon down the middle and a wax seal with the heart on the lid's seam (the
 * card's seals, canvas/frameCard.ts); lit from the top left, its right side
 * and its base in shadow. Pixel art for any size: `chestPixels(n)` is n × n
 * art pixels, all of them chest. The wall draws it 20 across (an art pixel is
 * 4 px at 100 %, as the book's), 40 zoomed far in, 10 in a small cell; the
 * gift's card and the purchase book at their own art pixel; GiftBox.vue as an
 * SVG. The grid is pure and covered by tests/chest.test.ts; the painters only
 * draw.
 */
import { GLYPHS } from '../shared/glyphs.ts'
import { rng } from './book.ts'

type Ctx = CanvasRenderingContext2D

/** The chest's colours: the folio's pewter and red cloth, the card's wax, a mahogany of the leather's red. */
export const CHEST = {
  line: '#07050A',
  wood: { hi: '#A65440', light: '#87402F', base: '#6C3025', dark: '#50221B', deep: '#2E110D', grain: '#5C2820' },
  pewter: { hi: '#B8A5AF', light: '#8C7681', base: '#5C4852', dark: '#3D2F36', deep: '#241A1F' },
  ribbon: { light: '#EE6A55', base: '#CF312A', dark: '#9A231D' },
  wax: { deep: '#3D070B', dark: '#7A1218', base: '#A51C24', light: '#D0403F', hi: '#F2827A' },
} as const

/** What a gift is as a plain square, far out (a cell under 6 px): the chest's red wood, lit. */
export const GIFT_COLOR = '#A04A34'

export type ChestGrid = string[][]

/** Where the chest's parts go in an n × n grid, art pixels. */
export interface ChestPlan {
  n: number
  /**
   * The front's width, columns 0 to w - 1: odd, so the ribbon and the seal sit
   * on its middle column. An even n leaves one more column on the right: the
   * chest's side, in shadow.
   */
  w: number
  /** The middle column. */
  cx: number
  /** The dark line between lid and body; the pewter band over it, `band` rows. */
  seam: number
  band: number
  /** The lid's plank lines: closer together towards the top, where the dome curves away. */
  lidLines: number[]
  /** The lines between the body's planks. */
  gaps: number[]
  /** The straps' left columns and width (none on a small chest). */
  straps: number[]
  strapW: number
  /** The ribbon's left column and width. */
  ribbonX: number
  ribbonW: number
  /** The seal's radius: a disc about 2r + 1 across, centred on (cx, seam). */
  sealR: number
  /** Big enough for rivets, the ribbon's ends and the shadows of the straps and the ribbon. */
  big: boolean
}

export function chestPlan(n: number): ChestPlan {
  const w = n % 2 === 0 ? n - 1 : n
  const cx = (w - 1) / 2
  const seam = Math.round(n * 0.42)
  const band = Math.max(1, Math.round(n * 0.05))
  const lidRows = seam - band
  const lidLines = n < 16 ? [] : n < 30 ? [Math.round(lidRows * 0.3)] : [Math.round(lidRows * 0.2), Math.round(lidRows * 0.5)]
  // The body: from under the seam down to the base's row (the last).
  const planks = n < 16 ? 1 : n < 30 ? 2 : 3
  const bodyRows = n - 2 - seam
  const gaps = Array.from({ length: planks - 1 }, (_, j) => seam + Math.round(((bodyRows + 1) * (j + 1)) / planks))
  let straps: number[] = []
  let strapW = 0
  if (n >= 16) {
    strapW = Math.max(2, Math.round(n * 0.07))
    const xl = Math.round(w * 0.12)
    straps = [xl, w - xl - strapW]
  }
  const ribbonW = n < 16 ? 1 : 2 * Math.round(n * 0.055) + 1
  const sealR = Math.max(1, Math.round(n * 0.14))
  return { n, w, cx, seam, band, lidLines, gaps, straps, strapW, ribbonX: cx - (ribbonW - 1) / 2, ribbonW, sealR, big: n >= 24 }
}

/** The heart pressed into a big seal (7 × 7), and a small seal's (3 × 3). */
const HEART = GLYPHS.heart
const MINI_HEART = ['#.#', '###', '.#.']

/** The chest as an n × n grid of colours. Same n, same chest: its grain comes from a fixed seed. */
export function chestPixels(n: number): ChestGrid {
  const p = chestPlan(n)
  const { w, cx, seam, band, lidLines, gaps } = p
  const W = CHEST.wood, PW = CHEST.pewter, R = CHEST.ribbon, X = CHEST.wax
  const g: ChestGrid = Array.from({ length: n }, () => new Array<string>(n).fill(W.base))
  const set = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < n && y < n) g[y]![x] = c }
  const lidEnd = seam - band
  const base = n - 1
  const woods = Object.values(W) as string[]
  /** Wood, and wood in the light (a shadow falls on that, not on the dark rows). */
  const wood = (x: number, y: number) => woods.includes(g[y]?.[x] ?? '')
  const litWood = (x: number, y: number) => wood(x, y) && g[y]![x] !== W.deep && g[y]![x] !== W.dark

  // The lid, a dome seen from the front: its top in the light, its planks
  // running round it, the row over the band in its shadow.
  for (let y = 0; y < lidEnd; y++) {
    let c: string = W.base
    if (y === 0) c = W.hi
    else if (lidLines.includes(y)) c = W.deep
    else if (y === 1 || lidLines.includes(y - 1)) c = W.light
    else if (y === lidEnd - 1) c = W.dark
    for (let x = 0; x < w; x++) set(x, y, c)
  }
  // The body: planks, each lit along its top edge.
  for (let y = seam + 1; y < base; y++) {
    let c: string = W.base
    if (gaps.includes(y)) c = W.deep
    else if (y === seam + 1 || gaps.includes(y - 1)) c = W.light
    else if (y === base - 1 || gaps.includes(y + 1)) c = W.dark
    for (let x = 0; x < w; x++) set(x, y, c)
  }
  // The grain: short dark strokes along the planks.
  if (n >= 16) {
    const r = rng(7 + n)
    for (let y = 1; y < base - 1; y++) {
      if (y >= lidEnd - 1 && y <= seam + 1) continue
      for (let x = 1; x < w - 2; x++) {
        if (r() >= 0.07) continue
        const len = 2 + Math.floor(r() * 3)
        for (let i = 0; i < len; i++) if (g[y]![x + i] === W.base) set(x + i, y, W.grain)
      }
    }
  }
  // The front's edges: the left catches the light, the right is in shadow.
  for (let y = 0; y < base; y++) {
    if (g[y]![0] !== W.deep) set(0, y, y === 0 ? W.hi : W.light)
    if (g[y]![w - 1] !== W.deep) set(w - 1, y, W.dark)
  }

  // The pewter band along the lid's bottom edge, the seam under it.
  for (let x = 0; x < w; x++) {
    for (let i = 0; i < band; i++) {
      let c: string = PW.base
      if (i === 0) c = PW.light
      if (i === band - 1 && band > 1) c = PW.dark
      if (x === 0) c = PW.hi
      if (x === w - 1) c = PW.deep
      set(x, lidEnd + i, c)
    }
  }
  for (let x = 0; x < n; x++) set(x, seam, CHEST.line)

  // The straps, top to bottom; the seam crosses them (lid and body part there).
  for (const sx of p.straps) {
    for (let i = 0; i < p.strapW; i++) {
      const c = i === 0 ? PW.light : i === p.strapW - 1 ? PW.dark : PW.base
      for (let y = 0; y < base; y++) if (y !== seam) set(sx + i, y, y === 0 ? PW.hi : c)
    }
    // Their shadow on the wood to the right.
    if (p.big) for (let y = 0; y < base; y++) if (y !== seam && litWood(sx + p.strapW, y)) set(sx + p.strapW, y, W.dark)
  }
  // Big: rivets on the straps, a bright head with its shadow below right.
  if (p.big) {
    for (const sx of p.straps) {
      const x = sx + Math.floor((p.strapW - 1) / 2)
      for (const y of [2, lidEnd - 2, seam + 2, base - 3]) { set(x, y, PW.hi); set(x + 1, y + 1, PW.deep) }
    }
  }
  // An even n: the chest's right side, a column in shadow; the base's row under it all.
  if (w < n) for (let y = 0; y < base; y++) set(w, y, y === seam ? CHEST.line : y >= lidEnd && y < seam ? PW.deep : W.deep)
  for (let x = 0; x < n; x++) set(x, base, W.deep)

  // The ribbon: over the lid and down to the seal, its two ends hanging from
  // under the seal (a small chest: straight down, no room for ends).
  const rx = p.ribbonX, rw = p.ribbonW, sr = p.sealR
  const cloth = (i: number, k: number) => (k === 1 ? R.base : i === 0 ? R.light : i === k - 1 ? R.dark : R.base)
  const ribbonEnd = p.big ? seam : base - 1
  for (let i = 0; i < rw; i++) for (let y = 0; y <= ribbonEnd; y++) set(rx + i, y, cloth(i, rw))
  if (p.big) {
    // Its shadow on the wood to the right.
    for (let y = 0; y < seam; y++) if (wood(rx + rw, y)) set(rx + rw, y, W.deep)
    // Each end slants out a column every two rows and is cut in a V.
    const tw = 4, tl = Math.min(base - 1 - (seam + sr - 1), Math.round(n * 0.2))
    for (const dir of [-1, 1]) {
      for (let k = 0; k < tl; k++) {
        const y = seam + sr - 1 + k
        const left = cx + (dir < 0 ? -tw : 1) + dir * Math.floor(k / 2)
        for (let i = 0; i < tw; i++) {
          // The V: the middle of the last row is cut away.
          if (k === tl - 1 && i > 0 && i < tw - 1) continue
          set(left + i, y, cloth(i, tw))
        }
        if (wood(left + tw, y)) set(left + tw, y, W.deep)
      }
    }
  }

  // The seal on the seam: lumpy wax lit from the top left, the heart pressed into it.
  const sy = seam
  const lumps: [number, number][] = [[3.5, 0.9], [5.6, 0.8], [0.8, 0.9], [2.0, 0.6]]
  const rim = (ang: number) => {
    let rr = sr + (sr <= 1 ? 0.05 : 0.45)
    if (sr < 5) return rr
    for (const [a, s] of lumps) {
      const d = Math.atan2(Math.sin(ang - a), Math.cos(ang - a))
      rr += s * Math.max(0, 1 - Math.abs(d) / 0.42)
    }
    return rr
  }
  const inSeal = (dx: number, dy: number) => Math.hypot(dx, dy) <= rim(Math.atan2(dy, dx))
  // Its shadow below and to the right first, dark wood (the seam stays a line).
  if (n >= 16) {
    for (let dy = -sr - 3; dy <= sr + 3; dy++) {
      for (let dx = -sr - 3; dx <= sr + 3; dx++) {
        if (inSeal(dx, dy) || dx + dy <= 0 || dy === 0) continue
        if (inSeal(dx - 1, dy - 1) || (sr >= 3 && inSeal(dx, dy - 1) && inSeal(dx - 1, dy))) set(cx + dx, sy + dy, W.deep)
      }
    }
  }
  for (let dy = -sr - 3; dy <= sr + 3; dy++) {
    for (let dx = -sr - 3; dx <= sr + 3; dx++) {
      if (!inSeal(dx, dy)) continue
      const rr = Math.hypot(dx, dy)
      const lit = rr < 0.01 ? 0 : -(dx + dy) / (Math.SQRT2 * rr)
      let c: string = X.base
      if (sr <= 1) c = dx < 0 || dy < 0 ? X.light : dx > 0 || dy > 0 ? X.dark : X.base
      else if (rr > sr - 0.6) c = lit > 0.3 ? X.light : lit < -0.3 ? X.dark : X.base
      else if (sr >= 5 && rr > sr - 1.7) c = lit > 0 ? X.dark : X.light
      set(cx + dx, sy + dy, c)
    }
  }
  if (sr >= 5) {
    // The stamp: plain wax inside its groove, the heart pressed in, its lower edge catching the light.
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < 7 && y < 7 && HEART[y]![x] === '#'
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) if (Math.hypot(x - 3, y - 3) <= sr - 2) set(cx - 3 + x, sy - 3 + y, X.base)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) if (!on(x, y) && on(x, y - 1)) set(cx - 3 + x, sy - 3 + y, X.light)
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (on(x, y)) set(cx - 3 + x, sy - 3 + y, X.deep)
    set(cx - sr + 1, sy - sr + 2, X.hi)
    set(cx - sr + 2, sy - sr + 1, X.hi)
  } else if (sr >= 3) {
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (MINI_HEART[y]![x] === '#') set(cx - 1 + x, sy - 1 + y, X.deep)
    set(cx - sr + 1, sy - sr + 1, X.hi)
  }
  return g
}

/** One SVG path per colour (rows of runs), to draw a grid crisp at any size. */
export function gridPaths(grid: (string | null)[][]): { fill: string; d: string }[] {
  const by = new Map<string, string[]>()
  grid.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x]
      let e = x + 1
      while (e < row.length && row[e] === c) e++
      if (c) {
        const list = by.get(c) ?? []
        list.push(`M${x} ${y}h${e - x}v1h${x - e}z`)
        by.set(c, list)
      }
      x = e
    }
  })
  return [...by].map(([fill, d]) => ({ fill, d: d.join('') }))
}

/** The chest on a canvas, one canvas pixel per art pixel (n × n; the canvas is scaled up without smoothing). */
export function paintChest(ctx: Ctx, n: number) {
  const grid = chestPixels(n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = grid[y]![x]!
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** The wall's chests, painted once each: 40, 20 or 10 art pixels across (wallChestArt). */
const sprites = new Map<number, HTMLCanvasElement>()
const grids = new Map<number, ChestGrid>()
function sprite(n: number): HTMLCanvasElement | null {
  let c = sprites.get(n)
  if (c) return c
  if (typeof document === 'undefined') return null
  c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')
  if (!ctx) return null
  paintChest(ctx, n)
  sprites.set(n, c)
  return c
}

/**
 * The art pixels across a chest in a wall cell `w` px wide: 20 (4 px an art
 * pixel at 100 %), 40 zoomed far in (its rivets and the ribbon's ends show,
 * the pixels stay small), 10 in a small cell.
 */
export const wallChestArt = (w: number) => (w >= 160 ? 40 : w >= 20 ? 20 : 10)

/**
 * A wrapped gift in its cell on the wall (x, y: top left; w: side, all px):
 * the chest, scaled up without smoothing (smoothed when the cell is smaller
 * than its art, so no row of it drops out).
 */
export function drawChest(ctx: Ctx, x: number, y: number, w: number) {
  const n = wallChestArt(w)
  const img = sprite(n)
  if (!img) {
    // Nothing to paint a sprite on (no document: a test): its art pixels one by one.
    let g = grids.get(n)
    if (!g) grids.set(n, g = chestPixels(n))
    const k = w / n
    g.forEach((row, j) => row.forEach((c, i) => {
      ctx.fillStyle = c
      ctx.fillRect(x + i * k, y + j * k, k, k)
    }))
    return
  }
  const smooth = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = w < n
  ctx.drawImage(img, x, y, w, w)
  ctx.imageSmoothingEnabled = smooth
}
