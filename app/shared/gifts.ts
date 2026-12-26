// Gifts: the giver pays for a spot, the frame goes live wrapped (a sealed chest on
// the wall) and whoever has the gift link names it once. The giver's browser
// remembers each gift's link, by frame id, so the gift's card and the profile's
// Gifts page can show it again; the API gives it back to the giver's owner key too.

const KEY = 'rm.gifts'
const MAX = 100

export type { GiftState } from './api.ts'

/** What a wrapped gift is called until its recipient names it. */
export const GIFT_NAME = 'A gift'

export const GIFT_TOKEN = /^[A-Za-z0-9_-]{32,64}$/

export function parseGifts(raw: string | null): Record<number, string> {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: Record<number, string> = {}
    for (const [id, token] of Object.entries(v as Record<string, unknown>).slice(-MAX)) {
      const n = Number(id)
      if (Number.isInteger(n) && n > 0 && typeof token === 'string' && GIFT_TOKEN.test(token)) out[n] = token
    }
    return out
  } catch {
    return {}
  }
}

export function readGifts(): Record<number, string> {
  try {
    return parseGifts(localStorage.getItem(KEY))
  } catch {
    return {}
  }
}

export function rememberGift(id: number, token: string): void {
  if (!GIFT_TOKEN.test(token)) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readGifts(), [id]: token }))
  } catch { /* private mode: the API still gives it to the giver's owner key */ }
}

/**
 * The link the giver sends: /gift/?t=<token> on this site. The gift page is a
 * real (prerendered) page, so the link answers 200 everywhere — messengers and
 * link previews give up on GitHub Pages' 404 fallback that /gift/<token> needs.
 */
export function giftLink(origin: string, base: string, token: string): string {
  return `${origin}${base.replace(/\/+$/, '')}/gift/?t=${token}`
}

/** The token from a gift link (either form) or the bare token. */
export function parseGiftToken(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').trim()
  const m = s.match(/(?:^|\/gift\/|[?&]t=)([A-Za-z0-9_-]{32,64})(?:[/?#&]|$)/)
  return m ? m[1]! : null
}
