// API frames → the wall's frames (WallFrame, see composables/useWall.ts).
// Whole frames come with cards, feeds and profiles (ApiFrame); the wall
// itself loads light, as columns (CellsAnswer from GET /wall/cells): no
// note, which the card asks for when it opens (withDetail).
import type { ApiFrame, CellsAnswer } from './api.ts'
import type { WallFrame } from '../composables/useWall.ts'
import { SWATCHES } from './demo.ts'
import { GIFT_NAME, type GiftState } from './gifts.ts'
import type { FrameSize } from './wall.ts'

export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'

// "Nov 2026", formatted once per month: toLocaleDateString per frame made
// 200,000 frames cost seconds.
let monthFormat: Intl.DateTimeFormat | null = null
const months = new Map<number, string>()
export function monthAt(ms: number): string {
  const d = new Date(ms)
  const key = d.getFullYear() * 12 + d.getMonth()
  let m = months.get(key)
  if (m === undefined) {
    monthFormat ??= new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' })
    m = monthFormat.format(d)
    months.set(key, m)
  }
  return m
}
export const monthOf = (iso: string | null) => (iso ? monthAt(Date.parse(iso)) : '')

const swatchOf = (id: number) => SWATCHES[id % SWATCHES.length]!
const countryOf = (c: unknown) => (typeof c === 'string' && /^[A-Z]{2}$/.test(c) ? c : null)
const communityOf = (c: unknown) => (typeof c === 'number' && c > 0 ? c : null)

export function fromApi(f: ApiFrame): WallFrame {
  const [color, ink] = swatchOf(f.id)
  const gift: GiftState = f.gift === 'wrapped' || f.gift === 'unwrapped' ? f.gift : null
  // A wrapped gift has no name yet: it reads "A gift" everywhere.
  const name = gift === 'wrapped' ? GIFT_NAME : f.name
  return {
    id: f.id, number: f.number ?? null, x: f.x, y: f.y, size: f.size as FrameSize, name, note: gift === 'wrapped' ? '' : f.note,
    gift,
    color, ink, initials: gift === 'wrapped' ? '' : initialsOf(f.name), placedAt: monthOf(f.placedAt),
    liveAt: f.placedAt ? Date.parse(f.placedAt) : null, photoUrl: f.photoUrl,
    country: countryOf(f.country),
    community: communityOf(f.community),
  }
}

const GIFTS: readonly GiftState[] = [null, 'wrapped', 'unwrapped']

/** The light wall (GET /wall/cells) as frames: marked `light`, the note still to come. */
export function fromCells(a: CellsAnswer): WallFrame[] {
  const out: WallFrame[] = new Array(a.id.length)
  for (let i = 0; i < a.id.length; i++) {
    const id = a.id[i]!
    const [color, ink] = swatchOf(id)
    const gift = GIFTS[a.gift[i]!] ?? null
    const wrapped = gift === 'wrapped'
    const photo = a.photo[i]
    const paid = a.paid[i]!
    const liveAt = paid >= 0 ? (a.paidBase + paid) * 1000 : null
    out[i] = {
      id, number: a.number[i] || null, x: a.x[i]!, y: a.y[i]!, size: a.size[i] as FrameSize,
      name: wrapped ? GIFT_NAME : a.name[i]!, note: '', gift,
      color, ink, initials: wrapped ? '' : initialsOf(a.name[i]!), placedAt: liveAt === null ? '' : monthAt(liveAt), liveAt,
      photoUrl: photo ? a.photoBase + photo : null,
      country: countryOf(a.country[i]), community: communityOf(a.community[i]),
      light: true,
    }
  }
  return out
}

/**
 * A light frame with its note from its card (GET /frames/:id). The rest stays
 * as the wall has it, so the card does not jump.
 */
export function withDetail(f: WallFrame, card: ApiFrame): WallFrame {
  const { light: _, ...rest } = f
  return { ...rest, note: fromApi(card).note }
}
