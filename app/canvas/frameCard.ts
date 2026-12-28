/**
 * A frame's card (components/FrameCard.vue), 22.12.2026: "the charter", the
 * owner's pick of three demos. A folio of the panel's leather (canvas/folio.ts)
 * by the right edge, under the header; on a phone a sheet from the bottom. The
 * photo is big, in one pewter frame for every zone; the tags are wax seals on
 * cloth ribbons that hang from under the page (on a phone they stand above the
 * sheet, like the panel's bookmarks). Drawn like the folio: one canvas pixel
 * per art pixel, scaled up without smoothing. Sizes are pure and covered by
 * tests/frameCard.test.ts; the painters only draw.
 */
import { dropShadow, outline, painter, rng } from './book.ts'
import { BELT, PANEL, panelLayout, snapPx } from './folio.ts'
import { GLYPHS } from '../shared/glyphs.ts'
import type { CardSeal } from '../shared/tags.ts'
import type { TagId } from '../shared/wall.ts'

type Ctx = CanvasRenderingContext2D

/** The card's measures, art pixels unless named. */
export const CARD = {
  /** From the cover's left and right edges to the words. */
  side: 12,
  /** From the top of the cover to the words (a phone's sheet: a little more). */
  top: 13,
  phoneTop: 15,
  /** From the words to the bottom of the cover; a phone's sheet hides `phoneUnder` of it past the screen's bottom edge. */
  bottom: 17,
  phoneBottom: 22,
  phoneUnder: 8,
  /** Wide screens, CSS px: the folio's width (the panel's), its right edge this far from the screen's (past the panel's bookmarks), its top under the header, the room kept below it for the belt. */
  widthPx: PANEL.widthPx,
  rightPx: 82,
  topPx: PANEL.topPx,
  belowPx: PANEL.belowPx,
  /** A wide screen as tall as this (CSS px) has 4 px art pixels, a shorter one 3. */
  roomyPx: 700,
  /** A phone: the sheet's top edge stays this far down the screen (CSS px), under the header, with room for the seals above it. */
  phoneMinTop: 180,
  /** The photo's side: the largest, and the smallest a short screen shrinks it to. */
  photo: { max: 50, min: 34, phoneMax: 42, phoneMin: 30 },
  /** The pewter frame round the photo. */
  rail: 6,
} as const

export interface CardLayout {
  /** CSS px per art pixel. */
  k: number
  /** The folio's width, art pixels. */
  w: number
  /** Its left edge, CSS px, on a whole device pixel. */
  left: number
  /** Wide screens: its top edge, CSS px. A phone's sheet starts as high as it needs (sheetTop). */
  top: number
  /** The tallest it can be, art pixels (a phone: with the part past the screen's bottom edge). */
  maxH: number
  phone: boolean
}

/**
 * Where the card goes: by the right edge under the header, as wide as the
 * panel, or a sheet from the bottom on a phone. With seals hanging below it
 * (`drop`: how far, art pixels), a wide screen keeps room for them under the
 * folio. A wide screen shorter than `roomy` px gets smaller art pixels.
 */
export function cardLayout(vw: number, vh: number, dpr = 1, phone = false, drop = 0, roomy: number = CARD.roomyPx): CardLayout {
  if (phone) {
    const k = snapPx(Math.min(3, (vw - 6) / 128), dpr)
    const w = Math.floor((vw - 6) / k)
    const left = Math.round(((vw - w * k) / 2) * dpr) / dpr
    const maxH = Math.max(CARD.phoneTop + CARD.phoneBottom + 24, Math.ceil((vh - CARD.phoneMinTop) / k) + CARD.phoneUnder)
    return { k, w, left, top: 0, maxH, phone }
  }
  const k = snapPx(vh >= roomy ? 4 : 3, dpr)
  const w = Math.round(CARD.widthPx / k)
  const left = Math.round((vw - CARD.rightPx - w * k) * dpr) / dpr
  const below = drop ? Math.max(CARD.belowPx, drop * k + 16) : CARD.belowPx
  const maxH = Math.max(CARD.top + CARD.bottom + 24, Math.floor((vh - CARD.topPx - below) / k))
  return { k, w, left, top: CARD.topPx, maxH, phone }
}

/** From the folio's edges to its words, art pixels; on a phone the screen's safe area at the bottom adds to it. */
export function cardPad(lay: CardLayout, safePx = 0): { top: number; bottom: number } {
  if (!lay.phone) return { top: CARD.top, bottom: CARD.bottom }
  return { top: CARD.phoneTop, bottom: CARD.phoneBottom + Math.ceil(safePx / lay.k - 1e-6) }
}

export interface CardFit {
  /** The photo's side, art pixels. */
  photo: number
  /** The folio's height, art pixels. */
  h: number
}

/** The picture's side, art pixels: the largest, and the smallest a short screen shrinks it to (a phone: its own). */
export interface PhotoSizes { max: number; min: number; phoneMax: number; phoneMin: number }

/**
 * The photo's size and the folio's height for the words round the photo
 * (`restPx` CSS px tall): the photo as big as it can be, smaller on a short
 * screen (down to its smallest; past that the words scroll inside).
 */
export function cardFit(lay: CardLayout, restPx: number, safePx = 0, sizes: PhotoSizes = CARD.photo): CardFit {
  const { top, bottom } = cardPad(lay, safePx)
  const rest = restPx / lay.k
  const max = lay.phone ? sizes.phoneMax : sizes.max
  const min = lay.phone ? sizes.phoneMin : sizes.min
  const room = lay.maxH - top - bottom - rest - 2 * CARD.rail
  const photo = Math.max(min, Math.min(max, Math.floor(room + 1e-6)))
  const words = Math.ceil(rest + photo + 2 * CARD.rail - 1e-6)
  return { photo, h: Math.min(lay.maxH, top + words + bottom) }
}

/** A phone's sheet: its top edge, CSS px on a whole device pixel, its front edge just past the screen's bottom. */
export function sheetTop(lay: CardLayout, h: number, vh: number, dpr = 1): number {
  return Math.round((vh - (h - CARD.phoneUnder) * lay.k) * dpr) / dpr
}

// ---- the seals ----

/** What a seal stands for: a tag, or the heart itself. */
export type SealId = TagId | 'heart'
/** What hangs from a card: those, or a community's own seal, bigger, two hearts linked in it. */
export type CardSealId = SealId | 'community'
/** A seal as a card hangs it (components/CardFolio.vue). */
export type FolioSeal = Omit<CardSeal, 'id'> & { id: CardSealId }

/** A seal's sizes, art pixels: its canvas's width, the wax's height, the wax's radius without its lumps, its ribbon's width, the furthest it hangs below the folio; `aside`: on a phone it stands by the sheet's left end, this far in, not in the middle. */
export interface SealSize { w: number; wax: number; r: number; ribbon: number; drop: number; aside?: number }
/** A tag's seal, and the gap between two of them. */
export const SEAL = { w: 15, wax: 15, r: 6.3, ribbon: 5, drop: 22, gap: 6 } as const
/** A community's: one of a kind, it hangs alone; on a phone to the side, so the community shows beside it. */
export const COMMUNITY_SEAL: SealSize = { w: 23, wax: 23, r: 10.2, ribbon: 7, drop: 30, aside: 7 }
export const sealSize = (id?: CardSealId): SealSize => (id === 'community' ? COMMUNITY_SEAL : SEAL)
/** The furthest a tag's seal hangs below the folio, art pixels. */
export const SEAL_DROP = SEAL.drop

export interface SealSpot {
  /** The canvas's left and top, art pixels from the folio's top-left corner, and its height. */
  x: number
  y: number
  h: number
  /** The ribbon above the wax, art pixels. */
  len: number
  /** Wide screens: the rows of the ribbon from under the page to the bottom of the cover. */
  edge: number
}

/**
 * The seals in a row in the middle of the folio, each hanging a little
 * differently (wide screens: below the folio; a phone: standing above the
 * sheet). Many seals sit closer, so the row stays within the folio.
 */
export function sealSpots(n: number, w: number, h: number, phone: boolean, room = w, seal: SealSize = SEAL): SealSpot[] {
  if (n <= 0) return []
  const fit = Math.min(w, room) - 4
  const gap = n > 1 ? Math.max(1, Math.min(SEAL.gap, Math.floor((fit - n * seal.w) / (n - 1)))) : 0
  const row = n * seal.w + (n - 1) * gap
  // Centred under the card; moved left (and closer together) when the belt is in the way.
  const x0 = phone && seal.aside ? seal.aside : Math.max(2, Math.min(Math.round((w - row) / 2), room - 2 - row))
  return Array.from({ length: n }, (_, i) => {
    const x = x0 + i * (seal.w + gap)
    if (phone) {
      const len = 12 + [0, 4, 2][i % 3]!
      const sh = len + seal.wax
      return { x, y: -(sh - 6), h: sh, len, edge: 0 }
    }
    const top = h - 14
    const edge = h - 1 - top
    const len = edge + [1, 4, 0][i % 3]!
    return { x, y: top, h: len + seal.wax + 4, len, edge }
  })
}

/**
 * How far right (art px from the card's left edge) a wide screen's seals may
 * reach: clear of the corner's belt (WallControls, `gap` px from the
 * bottom-right corner) when they hang down beside it, the card's width when
 * they end above it. `h`: the folio's height.
 */
export function sealRoom(lay: CardLayout, h: number, vw: number, vh: number, dpr = 1, drop: number = SEAL_DROP, gap = 16): number {
  if (lay.phone) return lay.w
  const bk = panelLayout(vw, vh, dpr).k
  const beltTop = vh - gap - (BELT.h + 3 + BELT.up) * bk
  if (lay.top + (h + drop) * lay.k <= beltTop - 4) return lay.w
  return Math.floor((vw - gap - BELT.w * bk - 6 - lay.left) / lay.k)
}

/** Wax and ribbon for each seal: the tag's colour (shared/tags.ts), darker. A community's is blood red, as the one that lands on it when it is named. */
export const WAX: Record<CardSealId, { ribbon: readonly [string, string, string]; deep: string; dark: string; base: string; light: string; hi: string }> = {
  'founder': { ribbon: ['#E8564A', '#CF312A', '#9A231D'], deep: '#3D070B', dark: '#7A1218', base: '#A51C24', light: '#CF3A3C', hi: '#F2827A' },
  'lucky': { ribbon: ['#FFE08A', '#E8B84A', '#A87A1A'], deep: '#43300A', dark: '#7A5812', base: '#B8892A', light: '#DDAE48', hi: '#FFE49A' },
  'heart-neighbour': { ribbon: ['#FFC0CB', '#F08CA0', '#B0546A'], deep: '#421724', dark: '#7E2C44', base: '#B5476A', light: '#D86E8E', hi: '#FFB4C6' },
  'first-in-zone': { ribbon: ['#A8EFC2', '#5FC88A', '#2E8A55'], deep: '#0D2E1B', dark: '#1D5C38', base: '#2E8552', light: '#4DAE73', hi: '#9AE6B8' },
  'last-spot': { ribbon: ['#FFC898', '#F0954A', '#A85A1C'], deep: '#421E07', dark: '#803C10', base: '#B85A1E', light: '#E07E36', hi: '#FFC08A' },
  'first-wave': { ribbon: ['#A6F0E6', '#5ED3C4', '#2E8F84'], deep: '#0B2E2A', dark: '#1A5C55', base: '#2A857A', light: '#45AE9F', hi: '#9AE8DC' },
  'heart': { ribbon: ['#E8564A', '#CF312A', '#9A231D'], deep: '#3D070B', dark: '#7A1218', base: '#A51C24', light: '#CF3A3C', hi: '#F2827A' },
  'community': { ribbon: ['#E8564A', '#CF312A', '#9A231D'], deep: '#3D070B', dark: '#7A1218', base: '#A51C24', light: '#CF3A3C', hi: '#F2827A' },
}

/** A community's seal: two hearts linked, one standing up from the wax ('o'), one pressed into it ('#'); each is on top at one of their crossings. */
export const LINKED_HEARTS: readonly string[] = [
  '.oo...oo.......',
  'o..o.o.#o...##.',
  'o...o.#.o#.#..#',
  'o.....#.o.#...#',
  '.o....#o......#',
  '..o...o#.....#.',
  '...o.o..#...#..',
  '....o....#.#...',
  '..........#....',
]
/** What is in a seal's wax: the tag's glyph, or the linked hearts. */
export const pressedIn = (id: CardSealId) => (id === 'community' ? LINKED_HEARTS : GLYPHS[id])

/**
 * A wax seal on a cloth ribbon, canvas sealSize(id).w × spot.h. Wide screens: the
 * ribbon comes from under the page, in shadow where it passes the cover's
 * front edge, the seal hangs on it and its end is cut in a V below. A phone:
 * the seal stands up, its ribbon going down under the sheet. The wax is a
 * lumpy disc lit from the top left with the stamp's groove, the tag's glyph
 * pressed into it.
 */
export function paintSeal(ctx: Ctx, id: CardSealId, spot: SealSpot, phone: boolean) {
  const C = WAX[id]
  const glyph = pressedIn(id)
  const { w: W, wax: D, r: R, ribbon } = sealSize(id), H = spot.h, len = spot.len
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const img: (string | null)[][] = Array.from({ length: H }, () => new Array<string | null>(W).fill(null))
  const set = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < W && y < H) img[y]![x] = c }
  const mid = (W - 1) / 2, left = mid - (ribbon - 1) / 2
  const sy = phone ? 0 : len, cx = mid, cy = sy + mid
  const cloth = (i: number) => (i === 0 ? C.ribbon[0] : i === ribbon - 1 ? C.ribbon[2] : C.ribbon[1])
  if (!phone) {
    const end = H - 1
    for (let y = 0; y <= end; y++) {
      for (let i = 0; i < ribbon; i++) {
        // Its end is cut in a V.
        if (i > end - y && i < ribbon - 1 - (end - y)) continue
        let col = cloth(i)
        if (y > spot.edge - 4 && y <= spot.edge) col = i === 0 ? C.ribbon[1] : C.ribbon[2]
        set(left + i, y, col)
      }
    }
  } else {
    for (let y = cy; y < H; y++) for (let i = 0; i < ribbon; i++) set(left + i, y, cloth(i))
  }
  const lumps: [number, number][] = [[3.5, 1.2], [5.6, 1.0], [0.8, 1.1], [2.0, 0.7]]
  const rimR = (ang: number) => {
    let rr: number = R
    for (const [a, s] of lumps) {
      const d = Math.atan2(Math.sin(ang - a), Math.cos(ang - a))
      rr += s * Math.max(0, 1 - Math.abs(d) / 0.42)
    }
    return rr
  }
  for (let y = sy - 2; y < sy + D + 2; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy)
      if (rr > rimR(Math.atan2(dy, dx))) continue
      const lit = rr < 0.01 ? 0 : -(dx + dy) / (Math.SQRT2 * rr)
      let col = C.base
      if (rr > R - 1.2) col = lit > 0.3 ? C.light : lit < -0.3 ? C.dark : C.base
      else if (rr > R - 2.2) col = lit > 0 ? C.dark : C.light
      set(x, y, col)
    }
  }
  const hi = Math.round((R - 0.6) / Math.SQRT2)
  set(cx - hi, cy - hi, C.hi)
  set(cx - hi - 1, cy - hi + 1, C.hi)
  set(cx - hi + 1, cy - hi - 1, C.hi)
  // The face inside the groove is plain wax; the glyph is pressed in, its lower edge catching the light.
  const gw = glyph[0]!.length, gh = glyph.length, gx = cx - (gw >> 1), gy = cy - (gh >> 1)
  const on = (x: number, y: number) => glyph[y]?.[x] === '#'
  // (The linked hearts' thin lines go without that edge: it would blur them.)
  if (id !== 'community') for (let y = 0; y <= gh; y++) for (let x = 0; x < gw; x++) if (!on(x, y) && on(x, y - 1)) set(gx + x, gy + y, C.light)
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (glyph[y]![x] !== '.') set(gx + x, gy + y, on(x, y) ? C.deep : C.hi)
  const put = painter(ctx)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (img[y]![x]) put(img[y]![x]!, x, y)
  outline(ctx, '#07050A')
}

// ---- the photo's frame ----

/** The pewter frame's canvas for a photo this big (`tall`: a picture that is not square), art pixels: the frame and its shadow. */
export function photoFrameSize(photo: number, tall = photo): { w: number; h: number } {
  return { w: photo + 2 * CARD.rail + 2, h: tall + 2 * CARD.rail + 3 }
}

/**
 * One pewter frame for every photo, as the book's: mitred corners,
 * the top and left rails lit, the bottom and right in shadow, a faint grain;
 * its hard shadow down and to the right. The photo shows through the middle.
 */
export function paintPewterFrame(ctx: Ctx, photo: number, tall = photo) {
  const T = CARD.rail, W = photo + 2 * T, H = tall + 2 * T
  const put = painter(ctx)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  // From the outer edge in, one colour per row of the rail.
  const lit = ['#07050A', '#86707B', '#4E3A43', '#3A2830', '#22161B', '#07050A']
  const shade = ['#07050A', '#22161B', '#3A2830', '#33232A', '#5E424B', '#07050A']
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dl = x, dr = W - 1 - x, dt = y, db = H - 1 - y
      const m = Math.min(dl, dr, dt, db)
      if (m >= T) continue
      // Mitred: the nearest edge decides which rail a pixel is on.
      const top = m === dt || m === dl
      const low = m === db || m === dr
      const onLit = (m === dt && dt <= db) || (m === dl && dl <= dr && m !== db)
      put((top && !low ? lit : low && !top ? shade : onLit ? lit : shade)[m]!, x, y)
    }
  }
  const r = rng(17)
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const m = Math.min(x, W - 1 - x, y, H - 1 - y)
      if ((m === 2 || m === 3) && r() < 0.08) put('#2C1D24', x, y)
    }
  }
  dropShadow(ctx, 1, 2, 0.5)
}

// ---- a community's card (components/CommunityCard.vue) ----

/** A community's picture gives way sooner than a photo: there is more under it (its head, the way in). */
export const COMMUNITY_PHOTO: PhotoSizes = { max: 50, min: 24, phoneMax: 42, phoneMin: 26 }
/** So its card takes the smaller art pixels sooner too, CSS px. */
export const COMMUNITY_ROOMY = 860

// ---- a free cell's card (components/SpotCard.vue) ----

/**
 * A free cell's card, 25.12.2026: "the empty charter", the owner's pick of
 * three demos. The frame's card with its pewter frame still empty, smaller
 * than a photo's: nothing hangs in it yet.
 */
export const SPOT_PHOTO: PhotoSizes = { max: 28, min: 22, phoneMax: 26, phoneMin: 22 }

/** What a free cell's card says: free to claim, held while someone pays for it, or in a ring not on sale yet. */
export type SpotKind = 'free' | 'held' | 'closed'

/** A ring not on sale yet says so whoever holds the cell; then a hold; else the cell is free. */
export function spotKind(open: boolean, held: boolean): SpotKind {
  return !open ? 'closed' : held ? 'held' : 'free'
}

/** A sprite: one character per art pixel ('.' is clear), its colours by character. */
export interface SpotSign { rows: readonly string[]; colors: Readonly<Record<string, string>> }

/** The sign in the empty frame: a dim heart waiting, an hourglass while someone pays, a lock on a ring not on sale yet. */
export const SPOT_SIGNS: Record<SpotKind, SpotSign> = {
  free: {
    rows: [
      '..ooo...ooo..',
      '.ohhro.orrro.',
      'ohlrrrorrrrso',
      'olrrrrrrrrrso',
      'orrrrrrrrrrso',
      '.orrrrrrrrso.',
      '..orrrrrrso..',
      '...orrrrso...',
      '....orrso....',
      '.....oso.....',
      '......o......',
    ],
    colors: { o: '#0E0609', r: '#5A1A22', l: '#7A262D', h: '#A83A3C', s: '#3A1016' },
  },
  held: {
    rows: [
      'ooooooooo',
      'oLLLLLLDo',
      'ooooooooo',
      '.oggggSo.',
      '.oSSSSSo.',
      '..oSSSo..',
      '...oSo...',
      '...oso...',
      '..ogsgo..',
      '.oggsggo.',
      '.oSSSSSo.',
      'ooooooooo',
      'oLLLLLLDo',
      'ooooooooo',
    ],
    colors: { o: '#07050A', L: '#C9B8C0', D: '#6E5A64', g: '#2A1C22', S: '#E8B84A', s: '#C9922B' },
  },
  closed: {
    rows: [
      '..ooooo..',
      '.oLLLLDo.',
      '.oLo.oDo.',
      '.oLo.oDo.',
      'ooooooooo',
      'oLLLLLLDo',
      'oLMMoMMDo',
      'oLMMoMMDo',
      'oLMMMMMDo',
      'oDDDDDDDo',
      'ooooooooo',
    ],
    colors: { o: '#07050A', L: '#C9B8C0', M: '#86707B', D: '#4E3A43' },
  },
}

/** Where a sign sits on the empty frame's ground (`art` across, reaching an art pixel under the rails): the middle of the opening. */
export function signSpot(art: number, sign: SpotSign): { x: number; y: number; w: number; h: number } {
  const w = sign.rows[0]!.length, h = sign.rows.length, opening = art - 2
  return { x: 1 + Math.floor((opening - w) / 2), y: 1 + Math.floor((opening - h) / 2), w, h }
}

/**
 * The empty frame's ground, n art pixels square: the wall's dark ground set
 * back under the frame, its top and left edges in shadow, the bottom and
 * right caught by the light. A ring not on sale yet: the closed ring's
 * hatching, as on the wall.
 */
export function paintEmptySlot(ctx: Ctx, n: number, kind: SpotKind) {
  const put = painter(ctx), r = rng(29)
  const closed = kind === 'closed'
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = r()
      let c = closed ? '#120A0E' : '#1E0E14'
      if (closed) { if ((x + y) % 4 === 0) c = '#1A1015' }
      else if (v < 0.07) c = '#25121A'
      else if (v < 0.13) c = '#180A10'
      put(c, x, y)
    }
  }
  for (let i = 1; i < n - 1; i++) {
    put('#2C1820', i, n - 2)
    put('#2C1820', n - 2, i)
    put('#130709', i, 2)
    put('#130709', 2, i)
    put('#0A0407', i, 1)
    put('#0A0407', 1, i)
  }
}
