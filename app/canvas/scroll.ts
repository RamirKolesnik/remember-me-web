/**
 * The scroll's pixel art (components/ParchmentScroll.vue, 27.12.2026): the
 * purchase is an old contract, a sheet of parchment between two turned rods.
 * The sheet unrolls from the lower rod and rolls up again; on a small screen
 * it runs from one rod to the other as the page scrolls. Drawn like the book
 * (canvas/book.ts): one canvas pixel per art pixel, scaled up without
 * smoothing, the noise seeded so it looks the same every time. The sizes and
 * the way it unrolls are pure and covered by tests/scroll.test.ts; the
 * painters only draw. The wax and the stamp are canvas/seal.ts.
 */
import { dropShadow, outline, painter, rng } from './book.ts'
import { snapPx } from './folio.ts'
import { clamp, lerp, smooth, span } from './motion.ts'

type Ctx = CanvasRenderingContext2D

/** The scroll's measures, art pixels. */
export const SCROLL = {
  /** A rod's turned end sticks out this far past the sheet, on both sides. */
  fin: 14,
  /** A rod's canvas: its height, and the row its axis is on (the sheet begins and ends at the axes). */
  rodH: 30,
  axis: 12,
  /** The roll of parchment on a rod: with only the sheet's end on it, and with the whole deed. */
  thin: 9,
  thick: 19,
  /** Rolled up, the axes are this far apart: the rolls touch. */
  shut: 14,
  /** The hard shadow, down and to the right. */
  shadow: { x: 3, y: 5 },
} as const

/** Parchment, from its burnt edge to where the light falls. */
const SHEET = ['#2E1A10', '#4F301F', '#774F34', '#9C724C', '#B58B60', '#C79F73', '#D3B084', '#DDBE93', '#E8CFA8'] as const
/** Its back, on the rolls: plainer and darker. */
const BACK = ['#24130C', '#402618', '#624128', '#85603C', '#A47C50', '#BC9566', '#D0AD7D', '#E4C9A0'] as const
const METAL = ['#1A1317', '#33272D', '#56434C', '#7C6670', '#A08A96', '#DCCDD3'] as const
const WOOD = ['#1C070A', '#33101A', '#521A20', '#77272A', '#A33F3A', '#E59180'] as const

/** Two colours mixed, k of the second. */
export const mix = (a: string, b: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(a.slice(i, i + 2), 16) * (1 - k) + Number.parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`

/** Smooth noise in 0..1 with blobs one unit across, the same for the same seed. */
export function field(seed: number): (x: number, y: number) => number {
  const at = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const fx = x - xi, fy = y - yi
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** A tone 0..1 as a colour of the ramp, dithered where two colours meet. */
export function shade(ramp: readonly string[], t: number, x: number, y: number, dither = 0.7): string {
  const b = (BAYER[((y & 3) << 2) | (x & 3)]! + 0.5) / 16 - 0.5
  return ramp[clamp(Math.round(t * (ramp.length - 1) + b * dither), 0, ramp.length - 1)]!
}

/**
 * How far the sheet's side is worn in at each row, art px: a wavy cut, nibbled
 * all along, torn here and there. The same rows for a longer sheet.
 */
export function wornEdge(h: number, seed: number): number[] {
  const n = field(seed), r = rng(seed)
  const out = Array.from({ length: h }, (_, y) => Math.floor(n(0, y / 9) * 1.7 + n(7, y / 2.4) * 1.5))
  for (let y0 = 16 + Math.floor(r() * 18); y0 < h; y0 += 24 + Math.floor(r() * 34)) {
    const deep = 2 + Math.floor(r() * 4), up = 1 + Math.floor(r() * 2), down = 2 + Math.floor(r() * 3)
    for (let y = y0 - up; y <= y0 + down; y++) {
      if (y < 0 || y >= h) continue
      const k = 1 - Math.abs(y - y0) / ((y < y0 ? up : down) + 1)
      out[y] = Math.max(out[y]!, Math.round(deep * k))
    }
  }
  return out
}

/** The sheet's canvas for a deed W wide and H long: room for the rods' ends and the shadow. */
export const sheetSize = (w: number, h: number) => ({ w: w + 2 * SCROLL.fin, h })

/**
 * The sheet: worn parchment, plain where the words are, and a fine frame round
 * them. A very long one (the guide's) is drawn in strips: `rows` of it from
 * the row `from`, each strip on a canvas of its own.
 */
export function paintSheet(ctx: Ctx, W: number, H: number, inset = 8, from = 0, rows = H) {
  const P = painter(ctx), X = SCROLL.fin, end = Math.min(H, from + rows)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.save()
  ctx.translate(0, -from)
  const left = wornEdge(H, 5), right = wornEdge(H, 12)
  const big = field(21), mid = field(22), wave = field(24)
  for (let y = from; y < end; y++) {
    const a = left[y]!, b = W - 1 - right[y]!
    for (let x = a; x <= b; x++) {
      const dl = x - a, dr = b - x, d = Math.min(dl, dr)
      let t = 0.84 + (big(x / 38, y / 27) - 0.5) * 0.12 + (mid(x / 12, y / 8) - 0.5) * 0.05
      // The waves a sheet keeps from being rolled up.
      t += 0.02 * Math.sin(y / 6.5 + 4 * wave(x / 70, y / 50))
      // Darker towards the sides, burnt at the very edge.
      t -= 0.42 * Math.exp(-d / 1.1) + 0.16 * Math.exp(-d / 4.5) + 0.09 * Math.exp(-d / 17)
      P(shade(SHEET, t, x, y, 0.4), X + x, y)
    }
    // The sheet's thickness: the left side catches the light, the right one is in shadow.
    if (b - a > 8) {
      P(SHEET[y % 5 === 0 ? 6 : 7]!, X + a + 1, y)
      P(SHEET[1]!, X + b, y)
    }
  }
  paintFrame(ctx, X + inset, inset, X + W - 1 - inset, H - 1 - inset)
  outlineSides(ctx, W, H, left, right, from, end)
  ctx.restore()
  dropShadow(ctx, SCROLL.shadow.x, 0, 0.5)
}

/** The sheet's dark outline: down the sides only, the rods cover its ends. */
function outlineSides(ctx: Ctx, W: number, H: number, left: number[], right: number[], from: number, end: number) {
  const P = painter(ctx), X = SCROLL.fin
  for (let y = from; y < end; y++) {
    const a = left[y]!, b = W - 1 - right[y]!
    P('#07050A', X + a - 1, y)
    P('#07050A', X + b + 1, y)
    for (const n of [y - 1, y + 1]) {
      if (n < 0 || n >= H) continue
      for (let x = left[n]!; x < a; x++) P('#07050A', X + x, y)
      for (let x = W - 1 - right[n]!; x > b; x--) P('#07050A', X + x, y)
    }
  }
}

/** The frame round the words: one fine rule with notched corners, a red knot in each. */
function paintFrame(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const P = painter(ctx), N = 4
  const line = (x: number, y: number) => P('#BC8A62', x, y)
  for (let x = x0 + N; x <= x1 - N; x++) { line(x, y0); line(x, y1) }
  for (let y = y0 + N; y <= y1 - N; y++) { line(x0, y); line(x1, y) }
  for (const [cx, sx] of [[x0, 1], [x1, -1]] as const) {
    for (const [cy, sy] of [[y0, 1], [y1, -1]] as const) {
      for (let i = 0; i <= N; i++) { line(cx + sx * N, cy + sy * i); line(cx + sx * i, cy + sy * N) }
      for (const [i, j] of [[1, 0], [0, 1], [2, 1], [1, 2]] as const) P('#A0503A', cx + sx * i, cy + sy * j)
    }
  }
}

/** How a turned end is cut, from the sheet outwards: each column's radius and what it is made of. */
const TURNED: readonly (readonly [number, 'metal' | 'wood'])[] = [
  [3, 'wood'], [3, 'wood'], [6.5, 'metal'], [6.5, 'metal'], [3.5, 'metal'],
  [4.4, 'wood'], [5.6, 'wood'], [6.3, 'wood'], [6.5, 'wood'], [6.3, 'wood'], [5.6, 'wood'], [4.2, 'wood'],
  [3, 'metal'], [2, 'metal'],
]

/** Light on something round: `v` −1 at its top edge, 1 at the bottom one; from above, and a little from the left (`nx`). */
const roundLight = (v: number, nx = 0) => {
  const c = clamp(v, -1, 1)
  return Math.max(0, -0.66 * c + 0.72 * Math.sqrt(1 - c * c) - 0.35 * nx)
}

/**
 * A rod with the parchment rolled on it, `th` art px thick, turned by `turn`
 * art px. The upper rod throws its shadow on the sheet below it. Canvas:
 * sheetSize(W).w × SCROLL.rodH, the axis on row SCROLL.axis.
 */
export function paintRod(ctx: Ctx, W: number, th: number, turn: number, upper: boolean) {
  const P = painter(ctx), X = SCROLL.fin, A = SCROLL.axis
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  // The turned ends.
  for (const side of [-1, 1] as const) {
    TURNED.forEach(([R, kind], i) => {
      const x = side < 0 ? X - 1 - i : X + W + i
      const next = TURNED[i + 1]?.[0] ?? 0, prev = TURNED[i - 1]?.[0] ?? R
      // Which way the surface leans at this column: outwards where it narrows.
      const nx = side * clamp((prev - next) / 4, -0.8, 0.8)
      const n = Math.floor(R)
      for (let j = -n; j <= n; j++) {
        const t = 0.08 + 0.86 * roundLight(j / (R + 0.35), nx)
        P(shade(kind === 'metal' ? METAL : WOOD, kind === 'metal' ? t : t * 0.92 - 0.03, x, A + j, 0.45), x, A + j)
      }
    })
  }
  // The roll: the back of the sheet, turning with it; its layers show at the ends.
  const rad = th / 2, spots = field(31), fibre = field(32)
  const top = Math.round(A - rad), n = Math.round(th)
  const ends = rng(77)
  const cutL = Array.from({ length: 4 }, () => Math.floor(ends() * 2)), cutR = Array.from({ length: 4 }, () => Math.floor(ends() * 2))
  for (let j = 0; j < n; j++) {
    const y = top + j
    const v = (j + 0.5 - n / 2) / (n / 2)
    const arc = Math.asin(clamp(v, -1, 1)) * rad + turn
    const a = (j === 0 || j === n - 1 ? 1 : 0) + cutL[Math.floor((((arc / 5) % 4) + 4) % 4)]!
    const b = W - 1 - (j === 0 || j === n - 1 ? 1 : 0) - cutR[Math.floor((((arc / 6) % 4) + 4) % 4)]!
    const light = 0.1 + 0.82 * roundLight(v)
    for (let x = a; x <= b; x++) {
      let t = light + (spots(x / 16, arc / 7) - 0.5) * 0.14 + (fibre(x / 3, arc / 1.3) - 0.5) * 0.07
      const d = Math.min(x - a, b - x)
      if (d === 0) t -= 0.3
      else if (d === 1) t -= 0.05
      else if (d === 2) t -= 0.2
      P(shade(BACK, t, x, y, 0.6), X + x, y)
    }
  }
  outline(ctx, '#07050A')
  dropShadow(ctx, SCROLL.shadow.x, SCROLL.shadow.y, 0.5)
  if (upper) {
    // On the sheet the shadow is brown, not black, and it fades.
    const y0 = top + n + 1
    ctx.clearRect(X + 2, y0, W - 4, SCROLL.rodH - y0)
    for (let j = 0; j < 5; j++) {
      ctx.fillStyle = `rgba(46, 20, 10, ${[0.62, 0.46, 0.3, 0.18, 0.08][j]})`
      for (let x = 2; x < W - 2; x++) if (j < 3 || ((x + j) & 1)) ctx.fillRect(X + x, y0 + j, 1, 1)
    }
  }
}

/** The lower roll's thickness (art px) with a share `rest` (0..1) of the sheet still on it: the area of a roll grows evenly. */
export function rollThick(rest: number): number {
  const a = SCROLL.thin ** 2, b = SCROLL.thick ** 2
  return Math.sqrt(a + (b - a) * clamp(rest, 0, 1))
}

export interface ScrollLayout {
  /** tall: one column; wide: two side by side, for a low screen; phone: one narrow column that scrolls. */
  kind: 'tall' | 'wide' | 'phone'
  /** CSS px per art pixel. */
  k: number
  /** The sheet's width, art pixels. */
  w: number
  /** The most of the sheet that can show between the rods' axes, art pixels. */
  maxH: number
}

/** The sheet's width on screen, CSS px; the lowest screen the one-column deed fits on, and the lowest one for the big art pixel. */
export const DEED = { tallPx: 700, widePx: 1040, tallFrom: 896, bigFrom: 690, shortFrom: 780 } as const

/** Above the upper axis and below the lower one, art pixels: the rolls, the turned ends, the shadow. `low`: below the lower axis when it lies at the edge of the screen. */
export const RODS = { above: 9, below: 15, low: 12 } as const

/** How big the scroll can be on this screen. `short`: little is written on it (a community's charter), one column fits on a low screen too. */
export function scrollLayout(vw: number, vh: number, dpr = 1, short = false): ScrollLayout {
  const rods = RODS.above + RODS.below
  if (vw < 760) {
    const k = snapPx(Math.min(3, vw / 134), dpr)
    // The turned ends run off the sides of the screen.
    return { kind: 'phone', k, w: Math.floor(vw / k) - 2 * 6, maxH: Math.floor((vh - 8) / k) - rods }
  }
  const tall = short || vh >= DEED.tallFrom || vw < 1000
  const k = snapPx(vh >= (short ? DEED.shortFrom : DEED.bigFrom) ? 4 : 3, dpr)
  const w = Math.min(Math.round((tall ? DEED.tallPx : DEED.widePx) / k), Math.floor((vw - 24) / k) - 2 * SCROLL.fin)
  return { kind: tall ? 'tall' : 'wide', k, w, maxH: Math.floor((vh - 16) / k) - rods }
}

// ---- how it moves ----

/**
 * How the scroll moves, ms. Opening: rolled up, it comes in from below and
 * unrolls. Closing: it rolls up and leaves the way it came. The wall picks the
 * cell: it rolls up and goes down to the edge of the screen (`low`), and back.
 * The other ribbon: it rolls up to the ribbons (`turn`), and unrolls (`again`)
 * with the other deed on it.
 */
export const ROLL = {
  open: { come: 340, from: 220, all: 940 },
  shut: { roll: 400, from: 330, all: 640 },
  low: { roll: 340, from: 250, all: 560 },
  back: { rise: 300, from: 200, all: 820 },
  turn: { all: 280 },
  again: { all: 480 },
} as const
export type ScrollMove = keyof typeof ROLL
/** How far unrolled the sheet stays at a `turn`: its ribbons still show. */
const TURNED_AT = 0.07

export interface ScrollPose {
  /** How far it is unrolled, 0..1. */
  open: number
  /** How far it has come in from below the screen, 0..1. */
  come: number
  /** How far down at the edge of the screen it lies, 0..1. */
  low: number
}

const arrive = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3

/** The pose t ms into a move, from where the scroll was when it began. */
export function poseAt(move: ScrollMove, t: number, from: ScrollPose): ScrollPose {
  if (move === 'open') {
    const m = ROLL.open, k = arrive(t / m.come)
    return { come: lerp(from.come, 1, k), open: lerp(from.open, 1, smooth(span(t, m.from, m.all))), low: lerp(from.low, 0, k) }
  }
  if (move === 'shut') {
    const m = ROLL.shut
    return { open: from.open * (1 - smooth(t / m.roll)), come: from.come * (1 - span(t, m.from, m.all) ** 2), low: from.low }
  }
  if (move === 'low') {
    const m = ROLL.low
    return { open: from.open * (1 - smooth(t / m.roll)), come: 1, low: lerp(from.low, 1, smooth(span(t, m.from, m.all))) }
  }
  if (move === 'back') {
    const m = ROLL.back
    return { low: from.low * (1 - arrive(t / m.rise)), come: 1, open: lerp(from.open, 1, smooth(span(t, m.from, m.all))) }
  }
  return { ...from, open: lerp(from.open, move === 'turn' ? TURNED_AT : 1, smooth(t / ROLL[move].all)) }
}
