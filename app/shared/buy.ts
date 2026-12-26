// The purchase book over the wall (components/PurchaseBook.vue, 21.12.2026):
// its address and its pages. /?buy=me or /?buy=gift opens it, with what the
// link brought along: at (a free cell picked on the wall), near (next to a
// frame), join (a community), cancelled (back from a cancelled payment).
// The old purchase pages (/immortalize, /immortalize/spot) send their links here.

import { parseCell, parseId, type Cell } from './nearby.ts'

/** The bookmark: a frame for yourself or a gift. */
export type BuyMode = 'me' | 'gift'

export interface BuyAsk {
  /** Null: the draft decides (back from the payment page, /?buy=1). */
  mode: BuyMode | null
  at: Cell | null
  near: Cell | null
  join: number | null
  cancelled: boolean
}

type Query = Record<string, unknown>

/** What /?buy=… asks for; null when the book is closed. */
export function buyOf(q: Query): BuyAsk | null {
  if (!('buy' in q) || q.buy === undefined) return null
  return {
    mode: q.buy === 'gift' ? 'gift' : q.buy === 'me' ? 'me' : null,
    at: parseCell(q.at),
    near: parseCell(q.near),
    join: parseId(q.join),
    cancelled: q.cancelled === '1',
  }
}

export interface BuyLink {
  gift?: boolean
  at?: Cell | null
  near?: Cell | null
  join?: number | null
}

/** A link that opens the book on the wall page. */
export function buyLink(o: BuyLink = {}): { path: string; query: Record<string, string> } {
  const query: Record<string, string> = { buy: o.gift ? 'gift' : 'me' }
  if (o.at) query.at = `${o.at.x},${o.at.y}`
  if (o.near) query.near = `${o.near.x},${o.near.y}`
  if (o.join) query.join = String(o.join)
  return { path: '/', query }
}

/**
 * An old purchase address → the book's query. /immortalize/spot is where the
 * payment page sends a buyer who cancelled: the draft knows if it was a gift.
 */
export function legacyBuyQuery(q: Query, spotStep: boolean): Record<string, string> {
  const query: Record<string, string> = { buy: q.gift === '1' ? 'gift' : spotStep ? '1' : 'me' }
  const at = parseCell(q.at)
  const near = parseCell(q.near)
  const join = parseId(q.join)
  if (at) query.at = `${at.x},${at.y}`
  if (near) query.near = `${near.x},${near.y}`
  if (join) query.join = String(join)
  if (q.cancelled === '1') query.cancelled = '1'
  return query
}

/** The address without the book (the purchase, a profile, shared/profileBook.ts, or the ranks, shared/ranks.ts): what closing it leaves. */
export function withoutBuy(q: Query): Query {
  const { buy: _b, at: _a, near: _n, join: _j, cancelled: _c, profile: _p, who: _w, page: _g, ranks: _r, ...rest } = q
  return rest
}

export type BookStep = 'details' | 'spot' | 'pay'

/** The book's pages: a gift has no details, its recipient adds them. */
export function bookSteps(mode: BuyMode): BookStep[] {
  return mode === 'gift' ? ['spot', 'pay'] : ['details', 'spot', 'pay']
}

/** The page the book opens on: back from the payment page with the details done, straight at the spot. */
export function firstStep(mode: BuyMode, cancelled: boolean, detailsDone: boolean): number {
  return mode === 'me' && cancelled && detailsDone ? 1 : 0
}

/**
 * A line cut into words and numbers ("$2.99", "1,997", "#12", "(453, 519)"):
 * the book's pixel font has a 5 like an S, so its numbers are set in Inter.
 */
export function numberRuns(text: string): { text: string; num: boolean }[] {
  const out: { text: string; num: boolean }[] = []
  let last = 0
  for (const m of text.matchAll(/\(\d+, \d+\)|[#$]?\d+(?:[.,]\d+)*/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), num: false })
    out.push({ text: m[0], num: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), num: false })
  return out
}

export interface BookPage { mode: BuyMode; step: number }

/**
 * Which way the page turns: 1 forward, -1 back, 0 for the same page. The
 * gift's pages come after For me's, as their bookmarks sit.
 */
export function turnDir(from: BookPage, to: BookPage): -1 | 0 | 1 {
  const rank = (p: BookPage) => (p.mode === 'gift' ? 10 : 0) + p.step
  return Math.sign(rank(to) - rank(from)) as -1 | 0 | 1
}
