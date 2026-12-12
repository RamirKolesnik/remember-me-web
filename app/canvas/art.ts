/**
 * Pixel art and drawing helpers for the wall canvas: colours, bitmaps, pixel
 * corners and the pieces of the purchase finale (the sleeping little heart,
 * the congratulation plate). No state here: everything is passed in.
 */
import { HEART_COLORS } from '../shared/wall.ts'

// The living wall: a dark body, blood in the seams between the photos, vessels
// running out from the heart and a pulse on every new frame.
export const COLORS = {
  outside: '#07050A',
  wall: '#140B0F',
  heart: '#E0344B',
  fresh: '#FFE2DC',
}

/** Numbers drawn on the wall: the site's dot-matrix face (--font-pixel). Change the size with `.replace('14px', …)`. */
export const PIXEL_FONT = "800 14px Doto, Inter, system-ui, sans-serif"

/** Blood, tail to head: [share of the drop's length behind the head, colour, alpha]. */
export const BLOOD: [number, string, number][] = [
  [1, '90, 10, 22', 0.55],
  [0.75, '130, 14, 30', 0.7],
  [0.5, '175, 20, 38', 0.85],
  [0.28, '215, 36, 48', 0.95],
  [0.12, '245, 62, 62', 1],
]

/**
 * A rectangle with pixel corners: a staircase instead of a curve, like the
 * rest of the site (--px-soft in main.css). r is how far the corner reaches;
 * from 4px it steps twice (r, then r/2), below that once.
 */
export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const a = Math.min(r, w / 2, h / 2)
  if (a <= 0) { ctx.beginPath(); ctx.rect(x, y, w, h); return }
  const b = a >= 4 ? a / 2 : a
  const x1 = x + w, y1 = y + h
  ctx.beginPath()
  ctx.moveTo(x + a, y)
  ctx.lineTo(x1 - a, y); ctx.lineTo(x1 - a, y + a - b); ctx.lineTo(x1 - b, y + a - b); ctx.lineTo(x1 - b, y + a); ctx.lineTo(x1, y + a)
  ctx.lineTo(x1, y1 - a); ctx.lineTo(x1 - b, y1 - a); ctx.lineTo(x1 - b, y1 - a + b); ctx.lineTo(x1 - a, y1 - a + b); ctx.lineTo(x1 - a, y1)
  ctx.lineTo(x + a, y1); ctx.lineTo(x + a, y1 - a + b); ctx.lineTo(x + b, y1 - a + b); ctx.lineTo(x + b, y1 - a); ctx.lineTo(x, y1 - a)
  ctx.lineTo(x, y + a); ctx.lineTo(x + b, y + a); ctx.lineTo(x + b, y + a - b); ctx.lineTo(x + a, y + a - b)
  ctx.closePath()
}

/** Corner staircase of the pixel plate, in pixel units: how far each row from the edge is inset (a strong rounding). */
export const PLATE_CORNER = [5, 3, 2, 1, 1]

/** Path of a rectangle whose corners are a pixel staircase (PLATE_CORNER) of `u` px pixels. */
export function pixelPlate(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, u: number) {
  const steps = PLATE_CORNER.length
  const inset = (j: number) => PLATE_CORNER[j]! * u
  c.beginPath()
  c.moveTo(x + inset(0), y)
  for (let j = 0; j < steps; j++) { const d = inset(j); c.lineTo(x + w - d, y + j * u); c.lineTo(x + w - d, y + (j + 1) * u) }
  for (let j = steps - 1; j >= 0; j--) { const d = inset(j); c.lineTo(x + w - d, y + h - (j + 1) * u); c.lineTo(x + w - d, y + h - j * u) }
  for (let j = 0; j < steps; j++) { const d = inset(j); c.lineTo(x + d, y + h - j * u); c.lineTo(x + d, y + h - (j + 1) * u) }
  for (let j = steps - 1; j >= 0; j--) { const d = inset(j); c.lineTo(x + d, y + (j + 1) * u); c.lineTo(x + d, y + j * u) }
  c.closePath()
}

/** A wrapped gift, seen from above: a red box, a gold ribbon cross and a bow. */
export const GIFT_BOX = '#D8283F'
export const GIFT_RIBBON = '#FFD27A'
export function drawGiftBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, r: number) {
  ctx.save()
  roundRectPath(ctx, x, y, w, w, r)
  ctx.clip()
  // The lid: lighter towards the top left.
  const g = ctx.createLinearGradient(x, y, x + w, y + w)
  g.addColorStop(0, '#F0485C')
  g.addColorStop(1, '#B01E33')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, w)
  const band = Math.max(1, w * 0.16)
  const mid = x + w / 2, midY = y + w / 2
  ctx.fillStyle = GIFT_RIBBON
  ctx.fillRect(mid - band / 2, y, band, w)
  ctx.fillRect(x, midY - band / 2, w, band)
  if (w >= 14) {
    // The bow: two loops and a knot.
    const lw = w * 0.2, lh = w * 0.13
    ctx.fillStyle = '#FFE3A3'
    ctx.strokeStyle = '#C8902E'
    ctx.lineWidth = Math.max(0.8, w / 48)
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(mid + side * lw * 0.75, midY - lh * 0.15, lw * 0.8, lh, side * -0.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(mid, midY, Math.max(1.5, w * 0.08), 0, Math.PI * 2)
    ctx.fillStyle = GIFT_RIBBON
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * The drop of blood that falls onto the heart when a frame is bought or a gift
 * opened: pixel art in the heart's own colours, one pixel per DROP_PX of a cell.
 */
export const DROP_ART = [
  '.....o.....',
  '....o3o....',
  '....o3o....',
  '...o233o...',
  '...o234o...',
  '..o12343o..',
  '..o12334o..',
  '.o1223343o.',
  '.o1223334o.',
  'o1122333w3o',
  'o1122333w4o',
  'o112233w44o',
  'o112234443o',
  '.o1223333o.',
  '..ooooooo..',
]
export const DROP_COLORS: Readonly<Record<string, string>> = { ...HEART_COLORS, w: '#FFEEEE' }
export const DROP_PX = 0.6
let dropImg: HTMLCanvasElement | null = null
/** DROP_ART drawn once into a small canvas (browser only). */
export function dropImage() {
  if (dropImg) return dropImg
  const c = document.createElement('canvas')
  c.width = DROP_ART[0]!.length
  c.height = DROP_ART.length
  const g = c.getContext('2d')!
  DROP_ART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const col = DROP_COLORS[row[i]!]
      if (!col) continue
      g.fillStyle = col
      g.fillRect(i, j, 1, 1)
    }
  })
  dropImg = c
  return c
}

/** The little heart the frame becomes during the purchase finale. */
export const SYNC_HEART = ['..##...##..', '.####.####.', '###########', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....']

/**
 * The frame asleep during the finale: a dark cell with the little heart, which
 * reddens with each tap (`hits` 0..3) and swells for a moment after one
 * (`wake` 1 → 0), and three marks under it.
 */
export function drawSleepingHeart(ctx: CanvasRenderingContext2D, x: number, y: number, cs: number, hits: number, wake: number) {
  ctx.fillStyle = 'rgba(40, 24, 30, 0.95)'
  ctx.fillRect(x - cs / 2, y - cs / 2, cs, cs)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.lineWidth = 2
  ctx.strokeRect(x - cs / 2, y - cs / 2, cs, cs)
  const life = hits / 3
  ctx.fillStyle = `rgb(${Math.round(110 + 120 * life)}, ${Math.round(100 - 50 * life)}, ${Math.round(108 - 50 * life)})`
  const px = cs * 0.07 * (1 + 0.25 * wake)
  SYNC_HEART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') ctx.fillRect(Math.round(x + (i - 5.5) * px), Math.round(y + (j - 5) * px), Math.ceil(px), Math.ceil(px))
  })
  const d = cs >= 72 ? 11 : 7
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < hits ? '#FF5A6E' : 'rgba(255, 255, 255, 0.22)'
    ctx.fillRect(Math.round(x - d * 2.1 + i * d * 1.5), Math.round(y + cs / 2 + 8), d, d)
  }
}

/**
 * The congratulation at the end of the finale, in screen px: "Heartbeat #N"
 * in the pixel font and a line under it, on a solid plate with strong pixel
 * corners (owner, 09.12.2026), centred at x, its title's baseline at y.
 */
export function drawCongrats(ctx: CanvasRenderingContext2D, x: number, y: number, maxW: number, narrow: boolean, num: number) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const title = `Heartbeat #${num.toLocaleString('en-US')}`
  ctx.font = PIXEL_FONT.replace('14px', `${narrow ? 28 : 40}px`)
  const pw = Math.min(maxW, Math.max(ctx.measureText(title).width, narrow ? 300 : 340) + 48)
  const ph = narrow ? 76 : 92, py = y - (narrow ? 40 : 52)
  // Solid, like a widget card: --paper with a --line rim.
  pixelPlate(ctx, Math.round(x - pw / 2), Math.round(py), Math.round(pw), ph, narrow ? 3 : 4)
  ctx.fillStyle = '#1A1014'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#FFE9A8'
  ctx.fillText(title, x, y)
  ctx.fillStyle = '#F3E9EA'
  ctx.font = `500 ${narrow ? 13 : 16}px Inter, system-ui, sans-serif`
  ctx.fillText('You are part of the heart now', x, y + 28)
}
