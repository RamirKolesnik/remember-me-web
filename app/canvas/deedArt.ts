/**
 * What is drawn on the deed's parchment (components/PurchaseDeed.vue,
 * 27.12.2026): the ribbons that turn it into a gift's and back, the ink of the
 * signature and the quill that writes it. One canvas pixel per art pixel, like
 * the scroll (canvas/scroll.ts). The seal and its place: canvas/seal.ts.
 */
import { painter } from './book.ts'
import { field, shade } from './scroll.ts'
import { SIGN, type Stroke } from '../shared/signature.ts'

type Ctx = CanvasRenderingContext2D

// ---- the ribbons ----

/** A ribbon's size, art px: the open one hangs lower. */
export const RIBBON = { h: 17, more: 3, shadow: 2 } as const
const CLOTH = {
  on: ['#5E1410', '#8E1F1A', '#B52922', '#CF312A', '#E4574A', '#F58A78'],
  off: ['#170E12', '#22161B', '#33232A', '#42303A', '#58424D', '#75606B'],
} as const
/** A ribbon of cloth hanging from the rod, w art px wide, its end cut like a swallow's tail: red the open side of the deed, dark the other. Canvas: w + shadow, h + more + shadow. */
export function paintRibbon(ctx: Ctx, w: number, on: boolean) {
  const put = painter(ctx), c = CLOTH[on ? 'on' : 'off'], n = RIBBON.h + (on ? RIBBON.more : 0), weave = field(on ? 95 : 96)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const notch = (x: number) => Math.max(0, 4 - Math.floor(Math.abs(x - (w - 1) / 2) / ((w - 1) / 2) * 5.2))
  for (let x = 0; x < w; x++) {
    const end = n - notch(x)
    for (let y = 0; y < end; y++) {
      if (x === 0 || x === w - 1 || y >= end - 1) {
        put('#07050A', x, y)
        continue
      }
      // In the rod's shadow above, a fold down each side, a stitched hem.
      let t = 0.6 + (weave(x / 2.2, y / 1.4) - 0.5) * 0.14 - 0.5 * Math.exp(-y / 2.4)
      if (x === 1) t += 0.22
      else if (x === w - 2) t -= 0.24
      if (y === end - 2) t -= 0.24
      if ((x === 3 || x === w - 4) && y > 1 && y < end - 3 && y % 3 !== 0) t += 0.24
      put(shade(c, t, x, y, 0.5), x, y)
    }
    // The hard shadow on the sheet.
    ctx.fillStyle = 'rgba(46, 20, 10, 0.42)'
    ctx.fillRect(x + RIBBON.shadow, end, 1, RIBBON.shadow)
  }
  ctx.fillStyle = 'rgba(46, 20, 10, 0.42)'
  ctx.fillRect(w, 0, RIBBON.shadow, n)
}

// ---- the signature ----

const PEN = '#1D1F4B'
/** The ink of a signature, as wide as its canvas: the nib presses harder where it goes slowly, and leaves a dot where it is put down. */
export function paintInk(ctx: Ctx, strokes: readonly Stroke[]) {
  const { width: W, height: H } = ctx.canvas, q = W / SIGN.w
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = PEN
  const dot = (x: number, y: number, r: number) => {
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r) ctx.fillRect(i, j, 1, 1)
      }
    }
  }
  for (const s of strokes) {
    let r = 1.7
    dot(s[0]! * q, s[1]! * q, r)
    for (let i = 2; i < s.length; i += 2) {
      const x0 = s[i - 2]! * q, y0 = s[i - 1]! * q, x1 = s[i]! * q, y1 = s[i + 1]! * q, d = Math.hypot(x1 - x0, y1 - y0)
      const to = r + (Math.min(1.7, Math.max(0.85, 1.9 - d / 7)) - r) * 0.4
      const n = Math.max(1, Math.ceil(d * 2))
      for (let k = 1; k <= n; k++) dot(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, r + ((to - r) * k) / n)
      r = to
    }
  }
}

// ---- the quill ----

/** A goose quill, its nib at the bottom left: the pointer over the signature's line. */
const QUILL = [
  '............ooo.',
  '..........oowwo.',
  '.........owwwwo.',
  '........owwwgwo.',
  '.......owwwgwo..',
  '......owwwgwwo..',
  '......owwgwwo...',
  '.....owwgwwo....',
  '.....owgwwo.....',
  '.....ogwwo......',
  '....obgoo.......',
  '....obo.........',
  '...obo..........',
  '..oko...........',
  '.oko............',
  '.oo.............',
]
/** The quill as a CSS cursor, `px` CSS px per art pixel, its nib the hot spot. */
export function quillCursor(px = 2): string {
  const c = document.createElement('canvas')
  c.width = c.height = QUILL.length * px
  const ctx = c.getContext('2d')
  if (!ctx) return 'crosshair'
  ctx.scale(px, px)
  const colors: Readonly<Record<string, string>> = { o: '#1B0A08', w: '#F4E8D6', g: '#B9A48E', b: '#D8C09A', k: '#3A2A6A' }
  const put = painter(ctx)
  QUILL.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) put(colors[ch], x, y) }))
  return `url(${c.toDataURL()}) ${px} ${QUILL.length * px - px}, crosshair`
}
