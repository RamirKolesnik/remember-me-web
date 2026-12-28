/**
 * Pixel art and drawing helpers for the wall canvas: colours, bitmaps, pixel
 * corners, the selected frame's pewter rim and the purchase finale's
 * congratulation plate (a wrapped gift's chest: canvas/chest.ts). No state
 * here: everything is passed in.
 */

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

/** The pewter of the selected frame's rim: as the card's photo frame (canvas/frameCard.ts). */
export const PEWTER_RIM = { light: '#D8C8CE', dark: '#4A353D', line: '#07050A' } as const

/**
 * The selected frame's rim, round the cell (x, y) of side s, all px: pewter
 * lit from the top left and in shadow to the bottom right, mitred at the
 * corners, a dark line either side. Thinner round small cells. No glow.
 */
export function drawPewterRim(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const b = Math.max(1, Math.min(3, Math.round(s / 8)))
  const o = x - b - 1, p = y - b - 1, w = s + 2 * b + 2
  ctx.save()
  ctx.lineWidth = 1
  ctx.strokeStyle = PEWTER_RIM.line
  ctx.strokeRect(o - 0.5, p - 0.5, w + 1, w + 1)
  ctx.strokeRect(x - 0.5, y - 0.5, s + 1, s + 1)
  ctx.fillStyle = PEWTER_RIM.light
  ctx.beginPath()
  ctx.moveTo(o, p); ctx.lineTo(o + w, p); ctx.lineTo(o + w - b, p + b); ctx.lineTo(o + b, p + b); ctx.lineTo(o + b, p + w - b); ctx.lineTo(o, p + w)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = PEWTER_RIM.dark
  ctx.beginPath()
  ctx.moveTo(o + w, p); ctx.lineTo(o + w, p + w); ctx.lineTo(o, p + w); ctx.lineTo(o + b, p + w - b); ctx.lineTo(o + w - b, p + w - b); ctx.lineTo(o + w - b, p + b)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/**
 * The congratulation at the end of the finale, in screen px: "Heartbeat #N"
 * in the pixel font and a line under it, on a solid plate with strong pixel
 * corners (owner, 09.12.2026), centred at x, its title's baseline at y.
 */
export function drawCongrats(ctx: CanvasRenderingContext2D, x: number, y: number, maxW: number, narrow: boolean, num: number, line: string) {
  drawPlate(ctx, x, y, maxW, narrow, `Heartbeat #${num.toLocaleString('en-US')}`, PIXEL_FONT.replace('14px', `${narrow ? 28 : 40}px`), line)
}

/** A finale's plate, in screen px: a title in its font and a line under it, on a dark card; the title's baseline is at y. */
export function drawPlate(ctx: CanvasRenderingContext2D, x: number, y: number, maxW: number, narrow: boolean, title: string, font: string, line: string) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = font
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
  ctx.fillText(title, x, y, pw - 32)
  ctx.fillStyle = '#F3E9EA'
  ctx.font = `500 ${narrow ? 13 : 16}px Inter, system-ui, sans-serif`
  ctx.fillText(line, x, y + 28)
}
