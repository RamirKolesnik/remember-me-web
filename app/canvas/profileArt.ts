/**
 * The profile's pixel art in the book (the Profile tab of PurchaseBook.vue,
 * "the charter and its seals", the owner's pick of 25.12.2026): the pewter
 * frames (a portrait's and a thumbnail's), the empty frame's ground with its
 * dim heart, the seals (hanging, standing, not earned yet, pressed into the
 * paper), the tags' glyphs, the rod the seals hang from, the rule, the lock,
 * the key and the gift's chest. Each draws into a small canvas, one canvas
 * pixel per art pixel, that the page scales up without smoothing
 * (components/PixelSprite.vue). The sizes are pure; the painters only draw.
 */
import { dropShadow, outline, painter } from './book'
import { paintEmptySlot, paintPewterFrame, paintSeal, photoFrameSize, signSpot, SPOT_SIGNS, type SealId } from './frameCard'
import { DIAMOND, LOCK } from './folio'
import { paintChest } from './chest'
import { GLYPHS } from '../shared/glyphs'
import { TAG_STYLE } from '../shared/tags'
import type { TagId } from '../shared/wall'

type Ctx = CanvasRenderingContext2D

export type Sprite =
  /** A portrait's pewter frame (the cards'), for a photo `photo` art pixels across. */
  | { kind: 'frame'; photo: number }
  /** A thumbnail's thinner frame. */
  | { kind: 'mini'; photo: number }
  /** The empty frame's ground, the dim heart waiting in it (as a free cell's card). */
  | { kind: 'ground'; photo: number }
  /** A seal hanging from its ribbon (`len` art pixels of it); `dim`: not earned yet. */
  | { kind: 'seal'; id: SealId; len: number; dim?: boolean }
  /** A seal standing, its ribbon going down under the page. */
  | { kind: 'wax'; id: SealId }
  /** A seal's place pressed into the paper, `n` across. */
  | { kind: 'blind'; id: TagId; n: number }
  /** A tag's glyph in its colour, with a hard shadow. */
  | { kind: 'glyph'; id: TagId }
  /** The pewter rod the seals hang from, `w` long. */
  | { kind: 'rod'; w: number }
  | { kind: 'rule'; w: number }
  /** The wax of the first three places in the ranks: gold, silver, bronze, the place pressed in. */
  | { kind: 'place'; n: 1 | 2 | 3 }
  | { kind: 'lock' }
  | { kind: 'key' }
  | { kind: 'chest'; n: number }

/** The thumbnail frame's rail, art pixels. */
export const MINI_RAIL = 4
/** A hanging seal's canvas: the wax is 15 across and the ribbon's knot and the wax take 19 rows under the ribbon. */
const SEAL_ROWS = 19

/** A sprite's canvas, art pixels. */
export function spriteSize(s: Sprite): { w: number; h: number } {
  switch (s.kind) {
    case 'frame': return photoFrameSize(s.photo)
    case 'mini': return { w: s.photo + 2 * MINI_RAIL + 1, h: s.photo + 2 * MINI_RAIL + 2 }
    case 'ground': return { w: s.photo + 2, h: s.photo + 2 }
    case 'seal': return { w: 15, h: s.len + SEAL_ROWS }
    case 'wax': return { w: 15, h: 17 }
    case 'blind': return { w: s.n, h: s.n }
    case 'glyph': return { w: 7, h: 8 }
    case 'rod': return { w: s.w, h: 5 }
    case 'rule': return { w: s.w, h: 5 }
    case 'place': return { w: 13, h: 13 }
    case 'lock': return { w: 9, h: 9 }
    case 'key': return { w: 22, h: 12 }
    case 'chest': return { w: s.n, h: s.n }
  }
}

/** Where the photo sits in its frame's canvas: its left and top, art pixels. */
export function photoInset(kind: 'frame' | 'mini'): number {
  return kind === 'frame' ? 6 : MINI_RAIL
}

export function paintSprite(ctx: Ctx, s: Sprite): void {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  switch (s.kind) {
    case 'frame': return paintPewterFrame(ctx, s.photo)
    case 'mini': return paintMini(ctx, s.photo)
    case 'ground': return paintGround(ctx, s.photo)
    case 'seal':
      paintSeal(ctx, s.id, { x: 0, y: 0, h: s.len + SEAL_ROWS, len: s.len, edge: -99 }, false)
      if (s.dim) dimSeal(ctx)
      return
    case 'wax': return paintSeal(ctx, s.id, { x: 0, y: 0, h: 17, len: 2, edge: 0 }, true)
    case 'blind': return paintBlind(ctx, s.id, s.n)
    case 'glyph': return paintGlyph(ctx, s.id)
    case 'rod': return paintRod(ctx, s.w)
    case 'rule': return paintRule(ctx, s.w)
    case 'place': return paintPlace(ctx, s.n)
    case 'lock': return paintLock(ctx)
    case 'key': return paintKey(ctx)
    case 'chest': return paintChest(ctx, s.n)
  }
}

function rows(ctx: Ctx, bitmap: readonly string[], colors: Readonly<Record<string, string>>, ox = 0, oy = 0) {
  const put = painter(ctx)
  bitmap.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]!]
      if (c) put(c, ox + x, oy + y)
    }
  })
}

/** A thumbnail's pewter frame: four rows of rail, lit from the top left, mitred, its hard shadow. */
function paintMini(ctx: Ctx, photo: number) {
  const T = MINI_RAIL, F = photo + 2 * T, put = painter(ctx)
  const lit = ['#07050A', '#86707B', '#4E3A43', '#07050A']
  const shade = ['#07050A', '#33232A', '#5E424B', '#07050A']
  for (let y = 0; y < F; y++) {
    for (let x = 0; x < F; x++) {
      const dl = x, dr = F - 1 - x, dt = y, db = F - 1 - y
      const m = Math.min(dl, dr, dt, db)
      if (m >= T) continue
      const top = m === dt || m === dl
      const low = m === db || m === dr
      const onLit = (m === dt && dt <= db) || (m === dl && dl <= dr && m !== db)
      put((top && !low ? lit : low && !top ? shade : onLit ? lit : shade)[m]!, x, y)
    }
  }
  dropShadow(ctx, 1, 2, 0.5)
}

/** The empty frame's ground with the dim heart waiting in it. */
function paintGround(ctx: Ctx, photo: number) {
  const n = photo + 2
  paintEmptySlot(ctx, n, 'free')
  const sign = SPOT_SIGNS.free, at = signSpot(n, sign)
  rows(ctx, sign.rows, sign.colors, at.x, at.y)
}

/** A seal not earned yet: the ribbon and the wax in the page's own dark tones, the glyph only pressed in. */
function dimSeal(ctx: Ctx) {
  const W = ctx.canvas.width, H = ctx.canvas.height
  const img = ctx.getImageData(0, 0, W, H), d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const l = (d[i]! * 0.3 + d[i + 1]! * 0.55 + d[i + 2]! * 0.15) / 255
    if (l < 0.06) continue
    const v = l > 0.55 ? [0x3A, 0x29, 0x30] : l > 0.32 ? [0x2E, 0x20, 0x27] : l > 0.16 ? [0x23, 0x17, 0x1D] : [0x16, 0x0D, 0x11]
    d[i] = v[0]!
    d[i + 1] = v[1]!
    d[i + 2] = v[2]!
  }
  ctx.putImageData(img, 0, 0)
}

/** A seal's place pressed into the paper: a lumpy groove, the glyph faint inside. */
function paintBlind(ctx: Ctx, id: TagId, n: number) {
  const put = painter(ctx), c = (n - 1) / 2, R = n / 2 - 0.7
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x - c, dy = y - c, rr = Math.hypot(dx, dy)
      if (rr > R) continue
      let col = '#170E12'
      if (rr > R - 1.1) col = dx + dy < 0 ? '#07050A' : '#3A2930'
      else if (rr > R - 2.1) col = dx + dy < 0 ? '#120A0E' : '#23171D'
      put(col, x, y)
    }
  }
  const g = GLYPHS[id], o = Math.round(c - 3)
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      if (g[y]![x] !== '#') continue
      put('#2A1C22', o + x, o + y + 1)
      put('#0A0507', o + x, o + y)
    }
  }
}

function paintGlyph(ctx: Ctx, id: TagId) {
  const put = painter(ctx), g = GLYPHS[id], c = TAG_STYLE[id]?.color ?? '#EDE3E5'
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (g[y]![x] === '#') put('#07050A', x, y + 1)
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (g[y]![x] === '#') put(c, x, y)
}

/** The rail the seals hang from: a pewter rod with a knob at each end. */
function paintRod(ctx: Ctx, W: number) {
  const put = painter(ctx)
  put('#07050A', 1, 0, W - 2, 4)
  put('#86707B', 2, 1, W - 4, 1)
  put('#4E3A43', 2, 2, W - 4, 1)
  for (const x of [0, W - 4]) {
    put('#07050A', x, 0, 4, 5)
    put('#A08A96', x + 1, 1, 2, 1)
    put('#6E5A64', x + 1, 2, 2, 2)
  }
}

/** The charter's rule: a dashed line each side and a red diamond in the middle. */
function paintRule(ctx: Ctx, W: number) {
  const put = painter(ctx), mid = Math.floor((W - 5) / 2)
  for (let x = 0; x < mid - 1; x++) if ((mid - 2 - x) % 2 === 0 || mid - 2 - x < 4) put('#5E424B', x, 2)
  for (let x = mid + 6; x < W; x++) if ((x - mid - 6) % 2 === 0 || x - mid - 6 < 4) put('#5E424B', x, 2)
  rows(ctx, DIAMOND, { '#': '#CF312A' }, mid, 0)
}

const PLACE_WAX = {
  1: { deep: '#43300A', dark: '#8A6416', base: '#C4932E', light: '#E8BC54', hi: '#FFE9A8' },
  2: { deep: '#241C21', dark: '#75646D', base: '#A8979F', light: '#CDBEC5', hi: '#F6EEF1' },
  3: { deep: '#371706', dark: '#6E3516', base: '#9C5428', light: '#C67A44', hi: '#F2B78A' },
} as const
const PLACE_DIGIT = {
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'],
} as const

/** A small lump of wax, lit from the top left, with the place pressed into it. */
function paintPlace(ctx: Ctx, n: 1 | 2 | 3) {
  const put = painter(ctx), C = PLACE_WAX[n], c = 6
  for (let y = 1; y < 12; y++) {
    for (let x = 1; x < 12; x++) {
      const dx = x - c, dy = y - c, rr = Math.hypot(dx, dy)
      // Not quite round: it ran out a little at the lower left and the upper right.
      const out = Math.max(0, Math.abs(dx - dy) / (Math.SQRT2 * (rr || 1)) - 0.6)
      if (rr > 4.7 + 1.6 * out) continue
      const lit = rr < 0.01 ? 0 : -(dx + dy) / (Math.SQRT2 * rr)
      put(rr > 3.7 ? (lit > 0.3 ? C.light : lit < -0.3 ? C.dark : C.base) : C.base, x, y)
    }
  }
  put(C.hi, 3, 3)
  put(C.hi, 4, 2)
  rows(ctx, PLACE_DIGIT[n], { '#': C.light }, 5, 5)
  rows(ctx, PLACE_DIGIT[n], { '#': C.deep }, 5, 4)
  outline(ctx, '#07050A')
}

function paintLock(ctx: Ctx) {
  rows(ctx, LOCK, { '#': '#6E5A64' }, 1, 1)
  rows(ctx, LOCK, { '#': '#07050A' }, 1, 2)
  rows(ctx, LOCK, { '#': '#86707B' }, 1, 1)
}

/** The owner key: a pewter ring and its bit, outlined, with a hard shadow. */
function paintKey(ctx: Ctx) {
  const put = painter(ctx), cx = 5, cy = 5
  for (let y = 0; y < 11; y++) {
    for (let x = 0; x < 11; x++) {
      const r = Math.hypot(x - cx, y - cy)
      if (r > 4.6 || r < 1.9) continue
      const lit = (cx - x + cy - y) / (r || 1)
      put(lit > 0.5 ? '#A08A96' : lit < -0.5 ? '#3A2D34' : '#6E5A64', x, y)
    }
  }
  put('#A08A96', 10, 4, 11, 1)
  put('#6E5A64', 10, 5, 11, 1)
  put('#3A2D34', 10, 6, 11, 1)
  put('#6E5A64', 15, 7, 2, 2)
  put('#3A2D34', 15, 9, 2, 1)
  put('#6E5A64', 18, 7, 2, 3)
  put('#3A2D34', 18, 10, 2, 1)
  outline(ctx, '#07050A')
  dropShadow(ctx, 1, 1, 0.45)
}
