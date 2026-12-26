// The ranks in the book (components/PurchaseBook.vue, the Ranks tab; the
// owner's pick of 26.12.2026, "the ledger"): its address, its pages, the rows
// of each and what a buyer's points are made of. Countries go by frames,
// communities by members, buyers by the points of the zones they bought in
// (ZONE_POINTS in wall.ts). Open to everyone, with or without a frame.

import type { BuyerRow, BuyersTop, CommunityTopRow, CountryStats, MyRankAnswer } from './api.ts'
import { withoutBuy } from './buy.ts'
import { countryName } from './countries.ts'
import type { DemoPerson } from './demoPeople.ts'
import { initialsOf } from './frames.ts'
import { tierOf } from './tiers.ts'
import { byPoints, NOTHING_SOLD, pointsOf, ZONE_POINTS, zoneOfCell, ZONES, type ZoneCounts, type ZoneId } from './wall.ts'

/** The bookmarks, top to bottom; each is one page. */
export const RANK_PAGES = ['countries', 'communities', 'buyers'] as const
export type RankPage = typeof RANK_PAGES[number]

type Query = Record<string, unknown>

/** The page /?ranks=… asks for (Countries when it names none); null without ?ranks. */
export function ranksOf(q: Query): RankPage | null {
  if (!('ranks' in q) || q.ranks === undefined) return null
  const p = String(q.ranks ?? '')
  return (RANK_PAGES as readonly string[]).includes(p) ? (p as RankPage) : 'countries'
}

/** A link that opens the book at the ranks. */
export function ranksLink(page: RankPage = 'countries'): { path: string; query: Record<string, string> } {
  return { path: '/', query: { ranks: page } }
}

/** The address with the book at a page of the ranks: the purchase's and the profile's parts go. */
export function ranksQuery(q: Query, page: RankPage): Query {
  return { ...withoutBuy(q), ranks: page }
}

/** What a row (or the left page) shows on the wall: a country lit up, or the flight to a community. */
export type RankLight = { country: string } | { community: number }

/** One line of the ledger. */
export interface RankRow {
  key: string
  place: number
  name: string
  /** Frames, members or points. */
  value: number
  /** The visitor's own country, community or place. */
  mine: boolean
  /** Its picture: a flag, or a photo with initials on a colour to fall back on. */
  flag?: string
  photoUrl?: string | null
  initials?: string
  color?: string
  /** A click shows this on the wall… */
  light?: RankLight
  /** …or opens this public profile. */
  handle?: string
}

/** Every country with a frame, most frames first; equal ones share the better place. */
export function countryRows(stats: CountryStats, mine: string | null): RankRow[] {
  const list = stats.countries.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
  let place = 0
  return list.map((c, i) => {
    if (!i || list[i - 1]!.count !== c.count) place = i + 1
    return { key: c.code, place, name: countryName(c.code), value: c.count, mine: c.code === mine, flag: c.code, light: { country: c.code } }
  })
}

/** The communities' top as rows; `mine`: the ones the visitor heads. */
export function communityRows(top: readonly CommunityTopRow[], mine: ReadonlySet<number>): RankRow[] {
  return top.map((c) => ({
    key: String(c.id), place: c.place, name: c.name, value: c.members, mine: mine.has(c.id),
    photoUrl: c.head.photoUrl, initials: initialsOf(c.head.name), light: { community: c.id },
  }))
}

/** The dearest zone someone has a frame in. */
const bestZone = (n: ZoneCounts): ZoneId => ZONES.find((z) => n[z.id] > 0)?.id ?? 4

/** A buyer as a row; without a photo, their initials on their dearest zone's colour. */
export function buyerRow(b: BuyerRow, myHandle: string | null): RankRow {
  return {
    key: b.handle, place: b.place, name: b.name, value: b.points, mine: b.handle === myHandle,
    photoUrl: b.photoUrl, initials: initialsOf(b.name), color: tierOf(bestZone(b.zones)).map, handle: b.handle,
  }
}

/** A line of what the points are made of: "Arteries  3 × 10  30". */
export interface PointsLine { id: ZoneId; name: string; color: string; frames: number; each: number; points: number }

/** Every zone, dearest first, with what its frames bring. */
export function pointsLines(n: ZoneCounts): PointsLine[] {
  return ZONES.map((z) => {
    const t = tierOf(z.id), each = ZONE_POINTS[z.id]
    return { id: z.id, name: t.name, color: t.accent, frames: n[z.id], each, points: n[z.id] * each }
  })
}

// ---- The demo wall (no API) ----------------------------------------------------

/**
 * The buyers' ranking of the demo wall's people (dealOut in
 * shared/demoPeople.ts; 'me' is the visitor). Gifts count for nobody, as in
 * the API.
 */
export function demoRanks(people: ReadonlyMap<string, DemoPerson>, limit = 50): BuyersTop & { mine: MyRankAnswer } {
  const list = [...people].flatMap(([key, p]) => {
    const bought = p.frames.filter((f) => !f.gift)
    if (!bought.length) return []
    const zones: Record<ZoneId, number> = { ...NOTHING_SOLD }
    let reachedAt = 0
    for (const f of bought) {
      zones[zoneOfCell(f.x, f.y).id]++
      reachedAt = Math.max(reachedAt, f.number ?? f.id)
    }
    return [{ key, reachedAt, points: pointsOf(zones), row: { place: 0, handle: p.handle, name: p.name, photoUrl: p.photoUrl, points: pointsOf(zones), zones } }]
  }).sort(byPoints)
  list.forEach((b, i) => { b.row.place = i + 1 })
  return {
    total: list.length,
    buyers: list.slice(0, limit).map((b) => b.row),
    mine: { rank: list.find((b) => b.key === 'me')?.row ?? null, of: list.length },
  }
}
