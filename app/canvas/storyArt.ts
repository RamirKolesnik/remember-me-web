/**
 * The story card's art ("the charter", owner's pick of three, 27.12.2026): the
 * wall from straight ahead with made-up neighbours, the leather folio on it
 * with its pewter boss, the frame, the seals. The same leather, pewter and wax
 * as the frame's card on the site, one canvas pixel per art pixel, seeded, so
 * it looks the same every time. Where things go: shared/storyCard.ts.
 *
 * The demo site draws it here (canvas/demoStory.ts). The API has it as PNGs:
 * after a change here, or in the painters it uses, run `npm run story-art`.
 */
import { painter } from './book.ts'
import { PEWTER, paintCover, paintFolioPages, panelGeo, roundBoss } from './folio.ts'
import { paintPewterFrame, paintSeal, photoFrameSize } from './frameCard.ts'
import { GLYPHS } from '../shared/glyphs.ts'
import { STORY_ART, STORY_DARK, type StorySeal } from '../shared/storyCard.ts'

type Ctx = CanvasRenderingContext2D
export type Rgb = readonly [number, number, number]

function sheet(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return { canvas, ctx: canvas.getContext('2d')! }
}

export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
export const hex = (c: Rgb) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')

/** A stable random number 0..1 for a cell and a purpose k. */
export function hash(x: number, y: number, k: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k + 1, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const SKIN = ['#F6D3B8', '#EDB98A', '#D69B6E', '#A86F48', '#7A4B2E', '#F2C6A6'].map(rgb)
const HAIR = ['#2B1B16', '#4A2E22', '#7A4A2A', '#C98B4B', '#E3C27A', '#1C1C24', '#8C2F2A', '#B9B3AE'].map(rgb)
const BACK = ['#7FB3D6', '#E8A86C', '#8CC08A', '#B39AD6', '#E58C86', '#DDD3BC', '#66BDB4', '#EACB68', '#5C7FB8', '#C8627A'].map(rgb)
const SHIRT = ['#E3A33B', '#3A5F8F', '#D9D4CC', '#4E8B5F', '#B5413C', '#2E2A38', '#7A5AA6', '#C46A3C'].map(rgb)
const pick = (list: readonly Rgb[], v: number): Rgb => list[Math.floor(v * list.length)]!

/** A made-up neighbour at (u, v) of its cell: head, hair, shoulders. No real person's photo goes on somebody else's card. */
export function neighbour(x: number, y: number, u: number, v: number): Rgb {
  const n = (k: number) => hash(x, y, k)
  const cx = 0.5 + (n(1) - 0.5) * 0.12
  if (((u - cx) / 0.2) ** 2 + ((v - 0.46) / 0.25) ** 2 < 1 && v > 0.33 + 0.05 * n(3)) return pick(SKIN, n(4))
  const long = n(2) < 0.45 && Math.abs(u - cx) < 0.27 && v > 0.4 && v < 0.78
  if (long || ((u - cx) / 0.27) ** 2 + ((v - 0.4) / 0.27) ** 2 < 1) return pick(HAIR, n(5))
  if (v > 0.72 && Math.abs(u - cx) < 0.12 + (v - 0.72) * 1.6) return pick(SHIRT, n(6))
  return pick(BACK, n(7))
}

/** The wall behind, 15 art pixels a cell: dim and red, darker away from the middle; some cells are still free. */
function paintWall(ctx: Ctx) {
  const { w: W, h: H } = STORY_ART, N = 15
  const put = painter(ctx)
  const bare = rgb('#1E0C13'), seam = rgb('#8E2435'), dark = rgb(STORY_DARK)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cx = Math.floor(x / N), cy = Math.floor(y / N)
      let c = x % N === 0 || y % N === 0 ? seam : hash(cx, cy, 31) > 0.72 ? bare : neighbour(cx + 50, cy, (x % N) / N + 0.03, (y % N) / N + 0.03)
      c = mix(c, [c[0] * 0.9 + 40, c[1] * 0.45, c[2] * 0.5], 0.55)
      const far = Math.hypot((x - W / 2) / 88, (y - H * 0.46) / 140)
      put(hex(mix(dark, c, Math.max(0.12, 0.6 - 0.34 * far))), x, y)
    }
  }
}

/** What lies under the seals: the wall and the leather cover. */
export function storyGround(): HTMLCanvasElement {
  const { w, h, folio } = STORY_ART
  const { canvas, ctx } = sheet(w, h)
  paintWall(ctx)
  painter(ctx)('rgba(4, 1, 3, 0.5)', folio.x + 3, folio.y + 5, folio.w, folio.h + 3)
  const g = panelGeo(folio.w, folio.h)
  const cover = sheet(g.cw, g.ch)
  paintCover(cover.ctx, g)
  ctx.drawImage(cover.canvas, folio.x - 1, folio.y - 1)
  return canvas
}

/** What lies over the seals' ribbons: the page, and the boss with the heart struck into it. */
export function storyPages(): HTMLCanvasElement {
  const { w, h, folio } = STORY_ART
  const { canvas, ctx } = sheet(w, h)
  const g = panelGeo(folio.w, folio.h)
  const pages = sheet(g.cw, g.ch)
  paintFolioPages(pages.ctx, g)
  ctx.drawImage(pages.canvas, folio.x - 1, folio.y - 1)
  const put = painter(ctx)
  // The page's own ornament would peek out from under the boss.
  put('#1F1419', (w - 9) / 2, folio.y + 10, 9, 2)
  const colors: Readonly<Record<string, string>> = { ...PEWTER, X: '#CF312A' }
  const boss = roundBoss(GLYPHS.heart, 15)
  boss.forEach((row, y) => [...row].forEach((ch, x) => {
    if (colors[ch]) put(colors[ch], (w - row.length) / 2 + x, folio.y - 6 + y)
  }))
  return canvas
}

/** The pewter frame for a photo this big, with its shadow. */
export function storyFrame(photo: number): HTMLCanvasElement {
  const size = photoFrameSize(photo)
  const { canvas, ctx } = sheet(size.w, size.h)
  paintPewterFrame(ctx, photo)
  return canvas
}

/** A seal on its ribbon, hanging by `hang` (an index of STORY_ART.seal.hang). */
export function storySeal(id: StorySeal, hang: number): HTMLCanvasElement {
  const s = STORY_ART.seal
  const { canvas, ctx } = sheet(s.w, s.h)
  const len = s.len + s.hang[hang]!
  paintSeal(ctx, id, { x: 0, y: 0, h: len + 19, len, edge: s.edge }, false)
  return canvas
}
