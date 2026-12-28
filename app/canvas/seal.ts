/**
 * The seal on a scroll (components/ParchmentScroll.vue, 27.12.2026): once the deed
 * is paid for, red wax drips on it from a stick, a stamp comes down, and the
 * wall's heart is left pressed in the wax; the wax cools and the heart beats
 * once. Pure: sealAt(t) says how one moment looks (tests/seal.test.ts). The
 * painters draw it in art pixels, like the scroll (canvas/scroll.ts): the wax
 * is modelled as heights and lit from the top left, the stamp is turned on a
 * lathe, slice by slice.
 */
import { outline, rng } from './book.ts'
import { clamp, lerp, smooth, span } from './motion.ts'
import { mix, shade } from './scroll.ts'

type Ctx = CanvasRenderingContext2D

/** The seal, art pixels: its square, the stamp's die, the wax round it (radii); `span`: the square its specks of wax fly in; `place`: the circle it goes in. */
export const SEAL_ART = { n: 62, die: 20, wax: 24.6, span: 108, place: 40 } as const

/** The timeline, ms from when the deed lies open. */
export const SEAL_T = {
  /** The stick of wax comes in, drips and goes. */
  stick0: 0, stick1: 340, out0: 1000, out1: 1280,
  /** A drop leaves the stick at each of these, and falls this long. */
  drops: [380, 560, 730, 880] as readonly number[], fall: 130,
  /** The stamp comes in, aims, falls, lands, is held there, goes. */
  stamp0: 1120, stamp1: 1560, aim: 1840, hit: 1940, hold: 2280, gone: 2760,
  /** The wax cools from hold until then; the heart in it beats. */
  cold: 3300, beat: 2900,
  /** The deed is done: it rolls up. */
  end: 4200,
} as const
const T = SEAL_T

export type SealCue = 'drip' | 'stamp' | 'beat'
/** What sounds, when. */
export const SEAL_CUES: readonly (readonly [number, SealCue])[] = [
  ...T.drops.map((at) => [at + T.fall, 'drip'] as const), [T.hit, 'stamp'], [T.beat, 'beat'],
]

/** How high the stamp hangs over the wax before it falls, art px, and from how far above it comes. */
export const HOVER = 30
export const AWAY = 210

export interface SealLook {
  /** The stick: how far above its place its tip is, art px (0: over the seal); null when it is away. */
  stick: number | null
  /** The drops on their way down, 0..1. */
  drops: number[]
  /** The molten pool's radius, art px; 0 before the first drop, and once the seal is pressed. */
  pool: number
  /** The stamp's height over the wax, art px; null when it is away. */
  stamp: number | null
  /** The seal is pressed; how hot its wax still is, 0..1. */
  pressed: boolean
  heat: number
  /** ms since the stamp landed, and since the heart in the seal beat; null before. */
  hit: number | null
  beat: number | null
  /** The whole scroll shakes this much, art px. */
  shake: number
}

/** One moment of the sealing, t ms from its start. */
export function sealAt(t: number): SealLook {
  const fallen = T.drops.filter((at) => t >= at + T.fall).length
  const last = fallen ? t - (T.drops[fallen - 1]! + T.fall) : 0
  // Each drop makes the pool wider: quickly, then it settles.
  const R = [0, 8, 13, 16.5, 19]
  const pool = !fallen || t >= T.hit ? 0 : lerp(R[fallen - 1]!, R[fallen]!, 1 - Math.exp(-last / 70))
  let stamp: number | null = null
  if (t >= T.stamp0 && t < T.gone) {
    if (t < T.stamp1) stamp = lerp(AWAY, HOVER, 1 - (1 - span(t, T.stamp0, T.stamp1)) ** 3)
    else if (t < T.aim) stamp = HOVER + 6 * smooth(span(t, T.stamp1, T.aim))
    else if (t < T.hit) stamp = (HOVER + 6) * (1 - span(t, T.aim, T.hit) ** 2)
    else if (t < T.hold) stamp = 0
    else stamp = AWAY * span(t, T.hold, T.gone) ** 2.2
  }
  return {
    stick: t < T.stick0 || t >= T.out1 ? null : t < T.out0 ? AWAY * (1 - span(t, T.stick0, T.stick1)) ** 3 : AWAY * span(t, T.out0, T.out1) ** 2,
    drops: T.drops.filter((at) => t >= at && t < at + T.fall).map((at) => (t - at) / T.fall),
    pool,
    stamp,
    pressed: t >= T.hit,
    heat: t < T.hit ? 1 : 1 - smooth(span(t, T.hold - 80, T.cold)),
    hit: t >= T.hit ? t - T.hit : null,
    beat: t >= T.beat ? t - T.beat : null,
    shake: t >= T.hit ? 3.4 * Math.exp(-(t - T.hit) / 95) : 0,
  }
}

// ---- the wax ----

const COLD = ['#24060A', '#3F0A0F', '#5C1016', '#7B171D', '#9A2124', '#B7302B', '#D24B3E', '#EC7F69', '#FFC4B0'] as const
const HOT = ['#5C1410', '#8A2214', '#B53517', '#D84F1C', '#EE6C26', '#F98C38', '#FFAC55', '#FFCF86', '#FFF0CC'] as const

/** The wax's colours at this heat, in eight steps so the cooling stays pixel art. */
const ramps = new Map<number, string[]>()
function waxRamp(heat: number): string[] {
  const q = Math.round(clamp(heat, 0, 1) * 8)
  let r = ramps.get(q)
  if (!r) {
    r = COLD.map((c, i) => mix(c, HOT[i]!, q / 8))
    ramps.set(q, r)
  }
  return r
}

type P2 = readonly [number, number]

/**
 * The heart on the die: the wall's own (HEART_ART in shared/wall.ts) without
 * the line round it. 'o': its outline and the grooves in it, '1' to '4' from
 * low to high.
 */
const RELIEF: readonly string[] = [
  '........o.o.o........',
  '.......o2o2o3o.......',
  '......o2o2o3o........',
  '......oo3oo3o22o.....',
  '...ooo.o322332o......',
  '..o4112o3444333o.....',
  '..o432o343222333o....',
  '..o422o432222233ooo..',
  '..o42o24222oooooo44o.',
  '..o32o3222oo3344442o.',
  '..o22o3222o23443222o.',
  '..o22o3222o23221ooo..',
  '.o2222122o2332oo2o...',
  '.o242212o1333o1223o..',
  'o232221222233o22222o.',
  'o222221333311ooo222o.',
  'o22221234433322ooooo.',
  'o221122443344223333o.',
  'o1113243333444234432o',
  'o1233233333344233442o',
  'o1233323333332223342o',
  'o1233332333322322332o',
  'oo223332333323322232o',
  '.o222333133323323231o',
  '..o22233333333323321o',
  '..o12223333333223321o',
  '...o222233333223332o.',
  '....o22222333223322o.',
  '.....o222222222322o..',
  '......oo2222222222o..',
  '........ooo2222222o..',
  '...........ooooooo...',
]
/** What the die leaves in the wax: the wall's heart (a purchase), or two hearts linked (a community, 27.12.2026). */
export type Relief = 'heart' | 'hearts'

/** The two hearts as ropes of wax, art px: how far each one's middle is from the seal's, its size, its lean (radians), the rope's half width. */
const LINKED = { x: 6.2, y: 0.2, size: 0.61, lean: 0.2, rope: 2 } as const
let links: { a: Float32Array; b: Float32Array } | null = null
/** How far each pixel of the seal's canvas is from the line of either heart. */
function linkedHearts() {
  if (links) return links
  const { n } = SEAL_ART, c = (n - 1) / 2
  const line = (side: 1 | -1) => {
    const out = new Float32Array(n * n)
    const pts = Array.from({ length: 260 }, (_, i) => {
      const t = (i / 260) * 2 * Math.PI, turn = side * LINKED.lean
      const x = 16 * Math.sin(t) ** 3 * LINKED.size, y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * LINKED.size
      return [c + side * LINKED.x + x * Math.cos(turn) - y * Math.sin(turn), c + LINKED.y + x * Math.sin(turn) + y * Math.cos(turn)] as const
    })
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = Math.min(...pts.map(([a, b]) => Math.hypot(a - x, b - y)))
    return out
  }
  links = { a: line(-1), b: line(1) }
  return links
}
/** Which heart's rope is on top at a pixel, and how far its line is: over at one crossing, under at the other, so they hold each other. */
function ropeAt(i: number): { d: number; under: number } {
  const { a, b } = linkedHearts(), { n } = SEAL_ART
  const first = Math.floor(i / n) < (n - 1) / 2, over = first ? a[i]! : b[i]!, under = first ? b[i]! : a[i]!
  return over <= LINKED.rope + 0.9 ? { d: over, under } : { d: under, under: over }
}

/** Where the heart sits in the seal's canvas. */
const RELIEF_AT = { x: Math.round((SEAL_ART.n - 21) / 2), y: Math.round((SEAL_ART.n - 32) / 2) } as const
/** Its tones in the wax: the outline where the light falls on it, the grooves, the four heights, the shadow it throws. */
const RAISED = { lit: 0.78, groove: 0.13, tone: [0, 0.3, 0.42, 0.61, 0.8], shadow: 0.17 } as const

/** The tone of the heart pressed in the wax at a pixel of the seal's canvas; null beside it. */
function reliefTone(x: number, y: number): number | null {
  const on = (a: number, b: number) => {
    const c = RELIEF[b - RELIEF_AT.y]?.[a - RELIEF_AT.x]
    return c !== undefined && c !== '.'
  }
  if (!on(x, y)) return on(x - 1, y - 1) || on(x, y - 1) || on(x - 1, y) ? RAISED.shadow : null
  const c = RELIEF[y - RELIEF_AT.y]![x - RELIEF_AT.x]!
  if (c !== 'o') return RAISED.tone[Number(c)]!
  const edge = !on(x - 1, y) || !on(x, y - 1)
  const away = !on(x + 1, y) || !on(x, y + 1)
  return edge && !away ? RAISED.lit : edge && away ? 0.5 : RAISED.groove
}

/** How far the wax reaches in this direction: squeezed out unevenly, a lump here and there. */
function waxEdge(a: number, R: number, uneven = 1): number {
  const lumps: readonly P2[] = [[0.35, 2.2], [1.25, 1.2], [2.15, 2.8], [3.3, 1.5], [4.15, 1], [4.9, 2], [5.75, 1.3]]
  let out = R
  for (const [at, s] of lumps) {
    const d = Math.atan2(Math.sin(a - at), Math.cos(a - at))
    out += s * uneven * Math.exp(-((d / 0.27) ** 2))
  }
  return out + 0.5 * uneven * Math.sin(a * 5 + 1)
}

/** The edge of the wax while it is still a pool: round, a little out of true. */
const poolEdge = (a: number, R: number) => R * (1 + 0.045 * Math.sin(2 * a + 0.6) + 0.035 * Math.sin(3 * a + 2.1) + 0.02 * Math.sin(5 * a + 4))

/** The pressed seal's surface: a height for each pixel, −1 where there is no wax. */
const pressed: Partial<Record<Relief, Float32Array>> = {}
function pressedHeights(relief: Relief): Float32Array {
  const known = pressed[relief]
  if (known) return known
  const { n, die, wax } = SEAL_ART
  const c = (n - 1) / 2, out = new Float32Array(n * n).fill(-1)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), R = waxEdge(Math.atan2(dy, dx), wax)
      if (d > R) continue
      let h: number
      if (d > die) {
        // The wax squeezed up round the die: a rounded wall, steep on the inside.
        const k = (d - die) / (R - die)
        h = 1 + 3.4 * Math.sqrt(Math.max(0, 1 - (2 * k - 0.86) ** 2 * (k < 0.43 ? 1.15 : 0.77)))
      } else {
        // The die's face: flat, a little hollow, a ring of beads round its edge.
        h = 1.2 + 0.5 * (d / die) ** 3
        const bead = Math.abs(d - (die - 1.9))
        if (bead < 0.95) h += 1.1 * Math.max(0, Math.cos(Math.atan2(dy, dx) * 32)) ** 0.6 * Math.sqrt(1 - (bead / 0.95) ** 2)
        if (relief === 'hearts') {
          const rope = ropeAt(y * n + x)
          if (rope.d < LINKED.rope) h += 2.5 * Math.sqrt(1 - (rope.d / LINKED.rope) ** 2)
        }
      }
      out[y * n + x] = h
    }
  }
  pressed[relief] = out
  return out
}

/** Lights a surface of heights from the top left and draws it in the wax's colours. */
function paintSurface(ctx: Ctx, h: Float32Array, n: number, x0: number, y0: number, ramp: readonly string[], glow = 0, gloss = 1) {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : Math.max(0, h[y * n + x]!))
  const L = [-0.53, -0.62, 0.58] as const
  const half = Math.hypot(L[0], L[1], L[2] + 1)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (h[y * n + x]! < 0) continue
      const gx = (at(x + 1, y) - at(x - 1, y)) / 2, gy = (at(x, y + 1) - at(x, y - 1)) / 2
      const m = Math.hypot(gx, gy, 1)
      const nx = -gx / m, ny = -gy / m, nz = 1 / m
      const lit = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2])
      const spec = Math.max(0, (nx * L[0] + ny * L[1] + nz * (L[2] + 1)) / half) ** 26
      ctx.fillStyle = shade(ramp, 0.1 + 0.62 * lit + 0.42 * gloss * spec + glow, x, y, 0.5)
      ctx.fillRect(x0 + x, y0 + y, 1, 1)
    }
  }
}

/** The shadow a lump of wax throws on the sheet. */
function paintWaxShadow(ctx: Ctx, h: Float32Array, n: number, x0: number, y0: number) {
  ctx.fillStyle = 'rgba(46, 20, 10, 0.5)'
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (h[y * n + x]! >= 0) ctx.fillRect(x0 + x + 2, y0 + y + 3, 1, 1)
    }
  }
}

/** The outline of a surface, in the dark every object here has. */
function paintWaxOutline(ctx: Ctx, h: Float32Array, n: number, x0: number, y0: number, color: string) {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && h[y * n + x]! >= 0
  ctx.fillStyle = color
  for (let y = -1; y <= n; y++) {
    for (let x = -1; x <= n; x++) {
      if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) ctx.fillRect(x0 + x, y0 + y, 1, 1)
    }
  }
}

/** The finished seal, its middle at (cx, cy); `heat` 1 just pressed, 0 cold; `glow`: its heart beating. */
export function paintSealed(ctx: Ctx, cx: number, cy: number, heat = 0, glow = 0, relief: Relief = 'heart') {
  const { n } = SEAL_ART, h = pressedHeights(relief)
  const x0 = Math.round(cx - (n - 1) / 2), y0 = Math.round(cy - (n - 1) / 2)
  paintWaxShadow(ctx, h, n, x0, y0)
  paintWaxOutline(ctx, h, n, x0, y0, '#1C0508')
  const ramp = waxRamp(heat)
  paintSurface(ctx, h, n, x0, y0, ramp, glow * 0.5)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const t = relief === 'heart' ? reliefTone(x, y) : linkedTone(x, y, h)
      if (t === null) continue
      ctx.fillStyle = shade(ramp, t + glow * (t > 0.2 ? 1 : 0.2), x, y, 0.25)
      ctx.fillRect(x0 + x, y0 + y, 1, 1)
    }
  }
}

/** The tone of the two hearts at a pixel: the lit back of each rope, the dark round it where it lies on the wax or on the other; null beside them. */
function linkedTone(x: number, y: number, h: Float32Array): number | null {
  const { n } = SEAL_ART, i = y * n + x, at = (a: number, b: number) => h[b * n + a] ?? 0
  const rope = ropeAt(i)
  if (rope.d >= LINKED.rope + 0.9) return null
  if (rope.d >= LINKED.rope) return RAISED.groove
  const slope = (at(x - 1, y) - at(x + 1, y) + at(x, y - 1) - at(x, y + 1)) / 2
  return clamp(0.52 - slope * 0.26, 0.24, 0.84)
}

/** The place of the seal while there is none: a dotted circle and the lines of the heart (or the two), as big as the wax will have it. Canvas: SEAL_ART.place square. */
export function paintSealPlace(ctx: Ctx, relief: Relief = 'heart') {
  const n = SEAL_ART.place, c = n / 2, r = c - 0.5, dots = 40
  ctx.clearRect(0, 0, n, n)
  ctx.fillStyle = 'rgba(142, 31, 26, 0.5)'
  // A whole number of dots in every eighth of it: the same from all sides.
  for (let i = 0; i < dots; i++) {
    const a = ((i + 0.5) / dots) * 2 * Math.PI
    ctx.fillRect(Math.floor(c + r * Math.cos(a)), Math.floor(c + r * Math.sin(a)), 1, 1)
  }
  if (relief === 'hearts') {
    const off = (SEAL_ART.n - n) / 2
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (ropeAt((y + off) * SEAL_ART.n + x + off).d < 0.62) ctx.fillRect(x, y, 1, 1)
    return
  }
  RELIEF.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'o') ctx.fillRect(c - 10 + x, c - 16 + y, 1, 1)
  })
}

/** The molten pool before the stamp, `R` art px across its middle. */
function paintPool(ctx: Ctx, cx: number, cy: number, R: number) {
  const { n } = SEAL_ART, c = (n - 1) / 2, h = new Float32Array(n * n).fill(-1)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), edge = poolEdge(Math.atan2(dy, dx), R)
      if (d <= edge) h[y * n + x] = 3 * Math.sqrt(Math.max(0, 1 - (d / edge) ** 3.2))
    }
  }
  const x0 = Math.round(cx - c), y0 = Math.round(cy - c)
  paintWaxShadow(ctx, h, n, x0, y0)
  paintWaxOutline(ctx, h, n, x0, y0, '#3A0D0A')
  const ramp = waxRamp(0.72)
  paintSurface(ctx, h, n, x0, y0, ramp, 0.05, 1.6)
  // Still liquid: the light lies on it as a bright crescent, and glows through its lower side.
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (h[y * n + x]! < 0) continue
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy) / R, a = Math.atan2(dy, dx)
      const up = Math.abs(Math.atan2(Math.sin(a + 2.3), Math.cos(a + 2.3))), down = Math.abs(Math.atan2(Math.sin(a - 0.85), Math.cos(a - 0.85)))
      if (R > 6 && d > 0.62 && d < 0.8 && up < 0.62 * (1 - Math.abs(d - 0.71) * 4)) {
        ctx.fillStyle = ramp[8]!
        ctx.fillRect(x0 + x, y0 + y, 1, 1)
      } else if (d > 0.7 && d < 0.9 && down < 0.8 && ((x + y) & 1)) {
        ctx.fillStyle = ramp[5]!
        ctx.fillRect(x0 + x, y0 + y, 1, 1)
      }
    }
  }
}

// ---- the stamp and the stick ----

const PEWTER = ['#140E11', '#2A2025', '#42333B', '#5F4C55', '#7C6670', '#A08A96', '#C9B8C0', '#F0E6EA'] as const
const GRIP = ['#12050A', '#260B11', '#3E141A', '#5C1E22', '#7C2C2B', '#A2433A', '#CC6E5C', '#F2B4A0'] as const

/** The stamp's shape: the radius of each slice, from the die up; pewter below, a turned grip above. */
const STAMP: readonly (readonly [number, 'metal' | 'grip'])[] = [
  ...[18.2, 18.6, 18.6, 18.6, 18.2, 17, 15.4].map((r) => [r, 'metal'] as const),
  ...[10.5, 9.6, 8.4, 7.4, 7, 7.8, 8.2, 7.4].map((r) => [r, 'metal'] as const),
  ...[5.6, 5.4, 5.6, 6, 6.6, 7.3, 8, 8.7, 9.3, 9.8, 10.2, 10.5, 10.6, 10.6, 10.4, 10, 9.4, 8.6, 7.4, 5.8, 3.4].map((r) => [r, 'grip'] as const),
]
const STAMP_W = 42
const STAMP_H = STAMP.length + 41
/** The die's middle in the stamp's own canvas. */
const STAMP_AT = { x: 20.5, y: STAMP_H - 21 } as const

let stampArt: HTMLCanvasElement | null = null
/** The stamp seen from above and in front: slices on top of each other, each one art px higher. */
function stampSprite(): HTMLCanvasElement | null {
  if (stampArt) return stampArt
  const c = document.createElement('canvas')
  c.width = STAMP_W
  c.height = STAMP_H
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const L = [-0.62, 0.05, 0.78] as const
  STAMP.forEach(([R, kind], z) => {
    const cy = STAMP_AT.y - z, up = STAMP[z + 1]?.[0] ?? 0, below = STAMP[z - 1]?.[0] ?? R
    const lean = clamp((below - up) / 2, -1.2, 1.6)
    for (let y = Math.ceil(cy - R); y <= cy + R; y++) {
      for (let x = Math.ceil(STAMP_AT.x - R); x <= STAMP_AT.x + R; x++) {
        const dx = x - STAMP_AT.x, dy = y - cy, d = Math.hypot(dx, dy)
        if (d > R) continue
        // The rim of a slice is the side of the thing; inside it, a ledge facing up.
        const side = d > R - 1.6
        const nx = side ? dx / R : 0, ny = side ? dy / R : 0, nz = side ? Math.max(0.05, lean) : 1
        const m = Math.hypot(nx, ny, nz)
        const lit = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / m)
        const spec = lit ** 9 * (kind === 'metal' ? 0.5 : 0.38)
        ctx.fillStyle = shade(kind === 'metal' ? PEWTER : GRIP, 0.1 + 0.6 * lit + spec - (side ? 0 : 0.12), x, y, 0.4)
        ctx.fillRect(x, y, 1, 1)
      }
    }
  })
  outline(ctx, '#07050A')
  stampArt = c
  return c
}

/** The stamp's shadow on the sheet: wider and further off the higher it hangs. */
function paintStampShadow(ctx: Ctx, cx: number, cy: number, lift: number) {
  const far = clamp(lift / HOVER, 0, 3), R = SEAL_ART.die + 1
  const x0 = cx + 2 + 7 * far, y0 = cy + 3 + 6 * far
  ctx.fillStyle = `rgba(30, 12, 8, ${0.5 / (1 + 0.6 * far)})`
  for (let y = Math.ceil(y0 - R); y <= y0 + R; y++) {
    for (let x = Math.ceil(x0 - R); x <= x0 + R; x++) {
      const d = Math.hypot(x - x0, y - y0)
      if (d <= R - 1.5 || (d <= R && ((x + y) & 1))) ctx.fillRect(x, y, 1, 1)
    }
  }
}

let stickArt: HTMLCanvasElement | null = null
/** A stick of sealing wax held aslant, its tip molten; the tip is at (7, 55) of its canvas. */
function stickSprite(): HTMLCanvasElement | null {
  if (stickArt) return stickArt
  const c = document.createElement('canvas')
  c.width = 40
  c.height = 60
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const tip = { x: 7, y: 55 }, a = 0.44, ux = Math.sin(a), uy = -Math.cos(a)
  for (let y = 0; y < 60; y++) {
    for (let x = 0; x < 40; x++) {
      const dx = x - tip.x, dy = y - tip.y
      const s = dx * ux + dy * uy, w = dx * -uy + dy * ux
      const half = s < 5 ? 1.6 + s * 0.42 : 3.7
      if (s < -1.5 || s > 52 || Math.abs(w) > half) continue
      const v = w / 3.7
      let t = 0.52 - 0.42 * v + (v < -0.25 && v > -0.65 ? 0.24 : 0)
      // The mould's lines, and the end that has melted.
      if (s > 9 && Math.floor(s) % 13 < 2) t -= 0.12
      const hot = clamp(1 - s / 9, 0, 1)
      ctx.fillStyle = shade(waxRamp(hot * 0.9), t + 0.18 * hot, x, y, 0.4)
      ctx.fillRect(x, y, 1, 1)
    }
  }
  outline(ctx, '#07050A')
  stickArt = c
  return c
}
/** The stick's tip hangs this high over the wax while it drips, art px. */
const DRIP = 34

/** How bright the heart in the seal is at this moment: its lub and its dub, 0..1. */
export const beatGlow = (ms: number | null) =>
  (ms === null ? 0 : Math.min(1, Math.max(0, 1 - Math.abs(ms - 90) / 90) + 0.7 * Math.max(0, 1 - Math.abs(ms - 330) / 100)))

/** Two moments with the same key have the same wax on the sheet: no need to draw it again. */
export function waxKey(l: SealLook): string {
  return [Math.round(l.pool * 2), l.pressed, Math.round(l.heat * 8), Math.round(beatGlow(l.beat) * 12), l.hit !== null && l.hit < 280 ? Math.round(l.hit / 12) : ''].join()
}

/** What lies on the sheet at one moment of the sealing, its middle at (cx, cy): the pool, then the seal and the specks of wax round it. */
export function paintWax(ctx: Ctx, cx: number, cy: number, l: SealLook, relief: Relief = 'heart') {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (l.pool > 0) paintPool(ctx, cx, cy, l.pool)
  if (l.pressed) paintSealed(ctx, cx, cy, l.heat, 0.16 * beatGlow(l.beat), relief)
  if (l.hit !== null) paintSplash(ctx, cx, cy, l.hit, l.heat)
}

/** What is over the sheet at that moment, the wax's middle at (cx, cy): the heart's ring, the drops, the stick, the stamp and its shadow. */
export function paintTools(ctx: Ctx, cx: number, cy: number, l: SealLook) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (l.beat !== null) paintRing(ctx, cx, cy, l.beat)
  for (const k of l.drops) paintDrop(ctx, Math.round(cx), Math.round(cy - DRIP + 2 + (DRIP - 2) * k * k))
  const stick = l.stick === null ? null : stickSprite()
  if (stick) ctx.drawImage(stick, Math.round(cx) - 7, Math.round(cy - DRIP - l.stick! - 55))
  const stamp = l.stamp === null ? null : stampSprite()
  if (stamp) {
    paintStampShadow(ctx, cx, cy, l.stamp!)
    ctx.drawImage(stamp, Math.round(cx - STAMP_AT.x), Math.round(cy - STAMP_AT.y - l.stamp!))
  }
}

const DROP = ['...o...', '...o...', '..oao..', '..oao..', '.oabao.', 'oabbbao', 'oacbbao', 'oacbbao', '.oabao.', '..ooo..'] as const
/** A drop of molten wax on its way down, its lower end at y. */
function paintDrop(ctx: Ctx, x: number, y: number) {
  const colors: Record<string, string> = { o: '#5C1410', a: '#D84F1C', b: '#F98C38', c: '#FFE3A6' }
  DROP.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return
    ctx.fillStyle = colors[c]!
    ctx.fillRect(x - 3 + i, y - 9 + j, 1, 1)
  }))
}

/** Specks of wax thrown out as the stamp lands: they fly, land and stay. */
function paintSplash(ctx: Ctx, cx: number, cy: number, ms: number, heat: number) {
  const r = rng(19), ramp = waxRamp(heat)
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + r() * 0.5, far = 25 + r() * r() * 24, big = r() < 0.35
    const k = 1 - (1 - clamp(ms / (140 + 120 * r()), 0, 1)) ** 2
    const d = lerp(19, far, k)
    const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d * 0.94)
    ctx.fillStyle = ramp[1]!
    ctx.fillRect(x, y, big ? 3 : 2, big ? 3 : 2)
    ctx.fillStyle = ramp[4]!
    ctx.fillRect(x, y, big ? 2 : 1, big ? 2 : 1)
    if (big) {
      ctx.fillStyle = ramp[7]!
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** The heart in the seal beats: a ring of red leaves it over the sheet, as on the wall. */
function paintRing(ctx: Ctx, cx: number, cy: number, ms: number) {
  for (const [from, size] of [[0, 1], [240, 0.7]] as const) {
    const k = (ms - from) / 760
    if (k <= 0 || k >= 1) continue
    const R = lerp(24, 118, 1 - (1 - k) ** 1.6)
    ctx.fillStyle = `rgba(190, 38, 32, ${0.62 * size * (1 - k) ** 1.2})`
    for (let y = Math.floor(cy - R - 2); y <= cy + R + 2; y++) {
      for (let x = Math.floor(cx - R - 2); x <= cx + R + 2; x++) {
        const d = Math.hypot(x - cx, y - cy)
        if (d <= R && d > R - 1.6 && (k < 0.45 || ((x + y) & 1))) ctx.fillRect(x, y, 1, 1)
      }
    }
  }
}
