/**
 * The guide's pictures (components/GuidePicture.vue, 28.12.2026): small scenes
 * set into the parchment like the miniatures of an old book, drawn with the
 * site's own art (the wall's heart, pewter frames, the chest, wax), so they
 * change with it. One canvas pixel per art pixel, scaled up without smoothing.
 * `t` is the scene's own clock, ms; with nothing moving it is drawn once, at
 * its `still` moment. A scene fills any width, its subject in the middle.
 */
import { painter } from './book'
import { paintChest } from './chest'
import { MAGNIFIER, paintCover, paintFolioPages, paintStrap, panelGeo, strapSlot } from './folio'
import { paintPewterFrame, paintSeal, photoFrameSize, COMMUNITY_SEAL, SEAL, type CardSealId } from './frameCard'
import { clamp, lerp } from './motion'
import { paintSprite, spriteSize, type Sprite } from './profileArt'
import { paintRod, paintSheet, SCROLL, sheetSize } from './scroll'
import { beatGlow, paintSealed } from './seal'
import { hash, hex, mix, neighbour, rgb } from './storyArt'
import { tierOf } from '../shared/tiers'
import { swatchOf } from '../shared/swatches'
import { HEART, HEART_ART, HEART_COLORS, isHeartArea, isHeartGlow, WALL_SIZE, ZONES, zoneOfCell } from '../shared/wall'

type Ctx = CanvasRenderingContext2D
export type PictureId = 'heart' | 'frame' | 'find' | 'deed' | 'gift' | 'share' | 'key' | 'community' | 'rings' | 'seal'

interface Picture {
  h: number
  /** How long the scene is before it begins again, ms; 0: it never moves. */
  loop: number
  still: number
  /** No dark ground and frame: it lies on the parchment itself. */
  bare?: boolean
  paint: (ctx: Ctx, w: number, h: number, t: number) => void
}

const FREE = '#1E0E14', SEAM = '#4A1620', LINE = '#07050A', GOLD = '#FFD27A'

// ---- pieces drawn once ----

const pieces = new Map<string, HTMLCanvasElement>()
function piece(key: string, w: number, h: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  let c = pieces.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (ctx) draw(ctx)
  pieces.set(key, c)
  return c
}
/** Somebody made up, n art pixels across. */
const face = (sx: number, sy: number, n: number) => piece(`face${sx},${sy},${n}`, n, n, (c) => {
  const put = painter(c)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) put(hex(neighbour(sx, sy, (x + 0.5) / n, (y + 0.5) / n)), x, y)
})
const pewter = (photo: number) => {
  const s = photoFrameSize(photo)
  return piece(`pewter${photo}`, s.w, s.h, (c) => paintPewterFrame(c, photo))
}
const sprite = (s: Sprite) => {
  const { w, h } = spriteSize(s)
  return piece(JSON.stringify(s), w, h, (c) => paintSprite(c, s))
}
/** A seal's wax alone, no ribbon. */
const wax = (id: CardSealId) => {
  const n = id === 'community' ? COMMUNITY_SEAL.wax : SEAL.wax
  return piece(`wax${id}`, n, n, (c) => paintSeal(c, id, { x: 0, y: 0, h: n, len: 0, edge: 0 }, true))
}
const chest = (n: number) => piece(`chest${n}`, n, n, (c) => paintChest(c, n))

// ---- the wall ----

interface Cells { n: number; x: number; y: number }
/** The wall's cells, n art px each with the seam, cell (0, 0) at (x, y); `free` says which are empty. */
function paintCells(ctx: Ctx, w: number, h: number, c: Cells, free: (i: number, j: number) => boolean, seed = 0) {
  ctx.fillStyle = SEAM
  ctx.fillRect(0, 0, w, h)
  for (let j = Math.floor(-c.y / c.n); c.y + j * c.n < h; j++) {
    for (let i = Math.floor(-c.x / c.n); c.x + i * c.n < w; i++) {
      const x = c.x + i * c.n, y = c.y + j * c.n
      if (free(i, j)) {
        ctx.fillStyle = FREE
        ctx.fillRect(x, y, c.n - 1, c.n - 1)
      } else ctx.drawImage(face(i + 40 + seed, j + 40, c.n - 1), x, y)
    }
  }
}
const middle = (w: number, h: number, n: number, dy = 0): Cells => ({ n, x: Math.round((w - n + 1) / 2), y: Math.round((h - n + 1) / 2) + dy })
const scattered = (share: number, seed: number) => (i: number, j: number) => hash(i + 40, j + 40, seed) > share
function dim(ctx: Ctx, w: number, h: number, a: number) {
  ctx.fillStyle = `rgba(11, 7, 9, ${a})`
  ctx.fillRect(0, 0, w, h)
}
/** A line round a box, one art px. */
function box(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, 1)
  ctx.fillRect(x, y + h - 1, w, 1)
  ctx.fillRect(x, y, 1, h)
  ctx.fillRect(x + w - 1, y, 1, h)
}
/** Somebody in a pewter frame, its canvas's corner at (x, y). */
function portrait(ctx: Ctx, x: number, y: number, photo: number, sx: number, sy: number) {
  const f = pewter(photo), rail = (f.width - 2 - photo) / 2
  ctx.drawImage(face(sx, sy, photo), x + rail, y + rail)
  ctx.drawImage(f, x, y)
}

/** Small digits for what is typed into Find. */
const DIGITS: Readonly<Record<string, readonly string[]>> = {
  '#': ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  ',': ['..', '..', '..', '.#', '#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
}
function type(ctx: Ctx, text: string, x: number, y: number, color: string): number {
  ctx.fillStyle = color
  for (const ch of text) {
    DIGITS[ch]?.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') ctx.fillRect(x + i, y + j, 1, 1) }))
    x += (DIGITS[ch]?.[0]?.length ?? 2) + 1
  }
  return x
}

// ---- the scenes ----

/** The heart from far out, two art px a cell: it beats, and the beat runs out over the frames. */
function heartScene(ctx: Ctx, w: number, h: number, t: number) {
  const put = painter(ctx), S = 2
  const cx = Math.round(HEART.cx), cy = Math.round(HEART.cy)
  const beat = beatGlow(t), ring = t / 26
  const glow = rgb('#E5453A'), ground = rgb('#360E18'), line = rgb('#5C1826')
  for (let j = 0; j * S < h; j++) {
    for (let i = 0; i * S < w; i++) {
      const x = cx + i - Math.floor(w / S / 2), y = cy + j - Math.floor(h / S / 2)
      const far = Math.hypot(x - HEART.cx, y - HEART.cy)
      let c = ground
      if (isHeartArea(x, y)) {
        if (isHeartGlow(x, y)) c = mix(ground, glow, 0.2 + 0.5 * beat)
        else {
          const own = HEART_COLORS[HEART_ART[y - HEART.y]?.[x - HEART.x] ?? ''] ?? '#5A0F16'
          c = mix(rgb(own), rgb('#FFB09A'), 0.22 * beat)
        }
      } else if (hash(x, y, 3) < 0.72 - far / 95) {
        // The wall's own colour of a frame from far out, thinner and dimmer away from the heart.
        c = mix(rgb(swatchOf(x * 1009 + y, x, y)[0]), ground, clamp(far / 110 + 0.24 * hash(x, y, 5), 0, 0.7))
        // The beat on its way out.
        const near = 1 - Math.abs(far - 12 - ring) / 3
        if (near > 0) c = mix(c, rgb('#FFFFFF'), 0.75 * near * clamp(1 - ring / 62, 0, 1))
      } else if (hash(x, y, 4) < 0.3) c = mix(ground, line, 0.5)
      put(hex(c), i * S, j * S, S, S)
    }
  }
}

/** One frame up close: raised off the wall in pewter, as a card shows it. */
function frameScene(ctx: Ctx, w: number, h: number) {
  paintCells(ctx, w, h, middle(w, h, 17), scattered(0.78, 11))
  dim(ctx, w, h, 0.5)
  const f = pewter(28)
  portrait(ctx, Math.round((w - f.width) / 2) + 1, Math.round((h - f.height) / 2), 28, 63, 40)
}

/** A number typed into Find's strap, and the pillar of light over that frame. */
function findScene(ctx: Ctx, w: number, h: number, t: number) {
  const n = 15, at = { n, x: Math.round((w - n + 1) / 2), y: h - n - 6 }
  paintCells(ctx, w, h, at, (i, j) => (i || j) ? hash(i + 40, j + 40, 12) > 0.74 : false)
  dim(ctx, w, h, 0.52)
  const said = '#4,812', typed = said.slice(0, Math.floor(clamp((t - 300) / 190, 0, said.length)))
  const lit = clamp((t - 1700) / 260, 0, 1)
  if (lit > 0) {
    // The pillar, pixel columns brighter towards the middle; sparks rise in it.
    for (let x = -1; x <= n - 1; x++) {
      const k = 1 - Math.abs(x - (n - 2) / 2) / (n / 2 + 1)
      ctx.fillStyle = `rgba(255, 210, 122, ${(0.12 + 0.4 * k * (0.8 + 0.2 * Math.sin(t / 130 + x))) * lit})`
      ctx.fillRect(at.x + x, 18, 1, at.y - 18)
    }
    ctx.drawImage(face(40, 40, n - 1), at.x, at.y)
    box(ctx, GOLD, at.x - 1, at.y - 1, n + 1, n + 1)
    ctx.fillStyle = '#FFF1D0'
    for (let i = 0; i < 6; i++) {
      const up = ((t / 14 + i * 17) % (at.y - 20))
      ctx.fillRect(at.x + 1 + ((i * 5) % (n - 3)), Math.round(at.y - 2 - up), 1, 1)
    }
  }
  const W = Math.min(w - 8, 76), H = 15, x0 = Math.round((w - W) / 2) - 1, slot = strapSlot(W, H)
  ctx.drawImage(piece(`strap${W}`, W + 4, H + 5, (c) => paintStrap(c, W, H)), x0, 2)
  const put = painter(ctx), colors: Record<string, string> = { a: '#A08A96', g: '#F6ECEE', b: '#3A2D34', d: '#7E6A74', h: '#B5413C' }
  MAGNIFIER.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) put(colors[ch], x0 + 1 + slot.x0 + 1 + x, 3 + slot.y0 + y) }))
  const end = type(ctx, typed, x0 + slot.x0 + 13, 4 + slot.y0, '#F6ECEE')
  if (Math.floor(t / 400) % 2 === 0) put('#EE6A55', end, 3 + slot.y0, 1, 7)
}

/** The hand of whoever signs the deed: the line's points, art px. */
const SCRAWL: readonly (readonly [number, number])[] = [
  [0, 4], [1, 2], [2, 0], [3, 1], [3, 3], [2, 5], [3, 6], [5, 4], [6, 3], [7, 4], [7, 5], [9, 4], [10, 2], [11, 3], [11, 5], [13, 4], [14, 4], [15, 5], [17, 3], [18, 3],
]
/** The deed: signed, then sealed. */
function deedScene(ctx: Ctx, w: number, h: number, t: number) {
  paintCells(ctx, w, h, middle(w, h, 13), scattered(0.7, 13), 7)
  dim(ctx, w, h, 0.66)
  const W = 38, H = h - 28, size = sheetSize(W, H), x0 = Math.round((w - size.w) / 2) + 1, y0 = 13
  ctx.drawImage(piece(`deed${H}`, size.w, H, (c) => paintSheet(c, W, H, 3)), x0, y0)
  const X = x0 + SCROLL.fin, put = painter(ctx)
  // The title in red, the words in ink.
  put('#8E1F1A', X + 11, y0 + 12, 16, 2)
  for (const [y, n] of [[18, 26], [21, 22], [24, 25]] as const) for (let i = 0; i < n; i++) if (hash(i, y, 5) > 0.2) put('#6B4328', X + 6 + i, y0 + y)
  const line = y0 + H - 13
  put('#8A6340', X + 6, line, 17)
  const drawn = clamp((t - 500) / 1300, 0, 1) * (SCRAWL.length - 1)
  for (let i = 0; i < drawn; i++) {
    const [ax, ay] = SCRAWL[i]!, [bx, by] = SCRAWL[i + 1] ?? SCRAWL[i]!
    for (let k = 0; k <= 3; k++) put('#1D1F4B', X + 5 + Math.round(lerp(ax, bx, k / 3)), line - 6 + Math.round(lerp(ay, by, k / 3)))
  }
  for (const [top, y] of [[true, y0], [false, y0 + H]] as const) {
    ctx.drawImage(piece(`rod${top}`, size.w, SCROLL.rodH, (c) => paintRod(c, W, 9, top ? 0 : 30, top)), x0, y - SCROLL.axis)
  }
  if (t > 2300) {
    const fall = clamp((t - 2300) / 160, 0, 1)
    ctx.drawImage(wax('heart'), X + W - 17, Math.round(line - 11 - 9 * (1 - fall)))
  }
}

/** A chest under a seal in its cell; then it is opened, and somebody is in it. */
function giftScene(ctx: Ctx, w: number, h: number, t: number) {
  const n = 31, at = middle(w, h, n), opened = t > 2600
  paintCells(ctx, w, h, at, scattered(0.7, 14), 3)
  dim(ctx, w, h, 0.5)
  const hop = opened ? 0 : t > 2100 ? Math.round(Math.abs(Math.sin(t / 60)) * 2) : 0
  ctx.fillStyle = LINE
  ctx.fillRect(at.x - 1, at.y - 1, n + 1, n + 1)
  ctx.drawImage(opened ? face(43, 44, n - 1) : chest(n - 1), at.x, at.y - hop)
  box(ctx, opened ? GOLD : '#D8C8CE', at.x - 1, at.y - 1 - hop, n + 1, n + 1)
  if (!opened) return
  const s = (t - 2600) / 900
  if (s < 0.16) {
    ctx.fillStyle = `rgba(255, 241, 208, ${1 - s / 0.16})`
    ctx.fillRect(at.x - 1, at.y - 1, n + 1, n + 1)
  }
  if (s < 1) {
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 1, 6) * 2 * Math.PI, d = 14 + 26 * s * (0.4 + hash(i, 2, 6))
      ctx.fillStyle = i % 3 ? GOLD : '#FFF1D0'
      if (s < 0.4 + 0.6 * hash(i, 3, 6)) ctx.fillRect(Math.round(w / 2 + d * Math.cos(a)), Math.round(h / 2 + d * Math.sin(a) + 14 * s * s), 1, 1)
    }
  }
}

/** The card for stories on somebody's phone. */
function shareScene(ctx: Ctx, w: number, h: number, t: number) {
  paintCells(ctx, w, h, middle(w, h, 13), scattered(0.7, 15), 11)
  dim(ctx, w, h, 0.74)
  const put = painter(ctx), W = 38, H = h - 8, x = Math.round((w - W) / 2), y = 4
  // The phone.
  for (const [i, c] of [LINE, '#86707B', '#241A1F'].entries()) {
    put(c, x + i + 1, y + i, W - 2 * i - 2, H - 2 * i)
    put(c, x + i, y + i + 1, W - 2 * i, H - 2 * i - 2)
  }
  const sx = x + 3, sy = y + 3, sw = W - 6, sh = H - 6
  ctx.save()
  ctx.beginPath()
  ctx.rect(sx, sy, sw, sh)
  ctx.clip()
  ctx.translate(sx, sy)
  paintCells(ctx, sw, sh, middle(sw, sh, 8), scattered(0.72, 16), 20)
  ctx.fillStyle = 'rgba(90, 14, 24, 0.55)'
  ctx.fillRect(0, 0, sw, sh)
  const g = panelGeo(26, sh - 14)
  ctx.drawImage(piece(`story${sh}`, g.cw, g.ch, (c) => paintCover(c, g)), 2, 5)
  ctx.drawImage(piece(`storyp${sh}`, g.cw, g.ch, (c) => paintFolioPages(c, g)), 2, 5)
  const mini = sprite({ kind: 'mini', photo: 9 })
  ctx.drawImage(face(47, 40, 9), 11, 17)
  ctx.drawImage(mini, 7, 13)
  put('#CF312A', 9, 33, 14, 2)
  put('#7E6A74', 11, 37, 10, 1)
  ctx.drawImage(wax('founder'), 9, sh - 17)
  ctx.restore()
  // Hearts from whoever sees it.
  const HEART7 = ['.#.#.', '#####', '#####', '.###.', '..#..']
  for (let i = 0; i < 4; i++) {
    const k = ((t / 2600 + i / 4) % 1), hx = x + W + 3 + (i % 2) * 5 + Math.round(1.5 * Math.sin(k * 9 + i)), hy = Math.round(h - 8 - k * (h - 12))
    ctx.globalAlpha = clamp((1 - k) * 2.5, 0, 1)
    HEART7.forEach((row, j) => [...row].forEach((c, l) => { if (c === '#') put(i % 2 ? '#E5453A' : '#F2827A', hx + l, hy + j) }))
    ctx.globalAlpha = 1
  }
}

/** Whoever the key opens: their portrait, and the key across it. */
function keyScene(ctx: Ctx, w: number, h: number, t: number) {
  const put = painter(ctx)
  put('#1F1419', 0, 0, w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = hash(x, y, 8); if (v < 0.06) put('#271A21', x, y); else if (v < 0.1) put('#180F14', x, y) }
  box(ctx, '#4E1D23', 3, 3, w - 6, h - 6)
  const x0 = Math.round((w - 60) / 2)
  portrait(ctx, x0, 6, 26, 52, 41)
  const key = sprite({ kind: 'key' })
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(key, x0 + 16, h - 29, key.width * 2, key.height * 2)
  // A glint runs along it.
  const g = Math.floor(t / 90) - 4
  if (g >= 0 && g < 5) {
    const gx = x0 + 23, gy = h - 23, r = g < 3 ? g : 4 - g
    put('#FFFFFF', gx - r, gy, 2 * r + 1)
    put('#FFFFFF', gx, gy - r, 1, 2 * r + 1)
  }
}

/** Who settles round the head's frame, in turn: the ninth makes it a community. */
const SETTLERS = [[0, 0], [1, 0], [0, -1], [-1, 0], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0]] as const
function communityScene(ctx: Ctx, w: number, h: number, t: number) {
  const n = 13, at = { ...middle(w, h, n), x: Math.round((w - n + 1) / 2) - 5 }
  const born = (i: number) => (i ? 300 + i * 380 : -1000)
  const who = (i: number, j: number) => SETTLERS.findIndex(([x, y]) => x === i && y === j)
  const isIn = (i: number, j: number) => { const k = who(i, j); return k >= 0 && t >= born(k) }
  paintCells(ctx, w, h, at, (i, j) => (who(i, j) >= 0 ? true : hash(i + 40, j + 40, 17) > 0.6), 5)
  dim(ctx, w, h, 0.62)
  SETTLERS.forEach(([i, j], k) => {
    const x = at.x + i * n, y = at.y + j * n
    if (!isIn(i, j)) return
    const age = t - born(k)
    ctx.drawImage(face(i + 45, j + 60, n - 1), x, y - (age < 160 ? 2 : 0))
    if (age < 700) {
      ctx.fillStyle = `rgba(207, 49, 42, ${0.75 * (1 - age / 700)})`
      ctx.fillRect(x, y, n - 1, n - 1)
    }
  })
  box(ctx, GOLD, at.x - 1, at.y - 1, n + 1, n + 1)
  const done = born(9) + 700
  if (t < done) return
  // Named: pewter all round it, and its seal.
  for (const [i, j] of SETTLERS) {
    const x = at.x + i * n - 1, y = at.y + j * n - 1
    ctx.fillStyle = '#F0E4E8'
    if (!isIn(i, j - 1)) ctx.fillRect(x, y, n + 1, 1)
    if (!isIn(i - 1, j)) ctx.fillRect(x, y, 1, n + 1)
    ctx.fillStyle = '#A08A96'
    if (!isIn(i, j + 1)) ctx.fillRect(x, y + n, n + 1, 1)
    if (!isIn(i + 1, j)) ctx.fillRect(x + n, y, 1, n + 1)
  }
  const fall = clamp((t - done - 200) / 160, 0, 1)
  if (t > done + 200) ctx.drawImage(wax('community'), at.x + 2 * n - 4, Math.round(at.y + n - 2 - 10 * (1 - fall)))
}

/** The whole wall from above, its rings to scale; they light up in the order they open. */
function ringsScene(ctx: Ctx, w: number, h: number, t: number) {
  const put = painter(ctx), S = Math.min(w, h) - 6, x0 = Math.round((w - S) / 2), y0 = Math.round((h - S) / 2)
  put('#07050A', 0, 0, w, h)
  const wave = 1 + (Math.floor(t / 1500) % 3)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = Math.floor(((x + 0.5) / S) * WALL_SIZE), cy = Math.floor(((y + 0.5) / S) * WALL_SIZE), z = zoneOfCell(cx, cy)
      const on = z.wave === wave ? 0.62 : 0.26
      put(hex(mix(rgb(tierOf(z.id).tint), rgb(tierOf(z.id).accent), on * (0.86 + 0.28 * hash(x, y, 9)))), x0 + x, y0 + y)
    }
  }
  for (const z of ZONES) {
    const a = Math.round((z.min / WALL_SIZE) * S), b = Math.round(((z.max + 1) / WALL_SIZE) * S)
    box(ctx, tierOf(z.id).accent, x0 + a, y0 + a, b - a, b - a)
  }
  const m = Math.floor(S / 2)
  put('#FFF1D0', x0 + m - 1, y0 + m - 1, 2, 2)
}

/** The wax of a sealed deed, its heart beating. */
function sealScene(ctx: Ctx, w: number, h: number, t: number) {
  paintSealed(ctx, w / 2, h / 2 - 1, 0, 0.16 * beatGlow(t))
}

export const PICTURES: Readonly<Record<PictureId, Picture>> = {
  heart: { h: 92, loop: 2400, still: 0, paint: heartScene },
  frame: { h: 62, loop: 0, still: 0, paint: frameScene },
  find: { h: 66, loop: 5200, still: 2600, paint: findScene },
  deed: { h: 80, loop: 5600, still: 4000, paint: deedScene },
  gift: { h: 62, loop: 5600, still: 0, paint: giftScene },
  share: { h: 82, loop: 5200, still: 1300, paint: shareScene },
  key: { h: 66, loop: 3600, still: 0, paint: keyScene },
  community: { h: 72, loop: 8600, still: 8000, paint: communityScene },
  rings: { h: 76, loop: 4500, still: 0, paint: ringsScene },
  seal: { h: 68, loop: 2400, still: 600, bare: true, paint: sealScene },
}

/** A picture on a canvas w × its height: the scene behind an ink frame with notched corners, its hard shadow on the parchment. */
export function paintPicture(ctx: Ctx, id: PictureId, w: number, t: number) {
  const p = PICTURES[id]
  ctx.clearRect(0, 0, w, p.h)
  if (p.bare) return p.paint(ctx, w, p.h, t)
  const W = w - 2, H = p.h - 2, iw = W - 4, ih = H - 4
  const scene = piece(`scene${id}${w}`, iw, ih, () => {}), s = scene.getContext('2d')
  if (!s) return
  p.paint(s, iw, ih, t)
  ctx.fillStyle = 'rgba(46, 20, 10, 0.42)'
  ctx.fillRect(3, 3, W - 1, H - 1)
  ctx.fillStyle = '#2B1510'
  ctx.fillRect(1, 0, W - 2, H)
  ctx.fillRect(0, 1, W, H - 2)
  ctx.fillStyle = '#A0503A'
  ctx.fillRect(1, 1, W - 2, H - 2)
  ctx.drawImage(scene, 2, 2)
  // Set into the sheet: in shadow along its top and left.
  ctx.fillStyle = 'rgba(7, 5, 10, 0.6)'
  ctx.fillRect(2, 2, iw, 1)
  ctx.fillRect(2, 2, 1, ih)
}
