// Pure rules of the wall page (pages/index.vue): what Esc closes, and what
// the page's query asks for (a flight to a frame, a tour).

/** What is open over the wall, as far as Esc cares. */
export type OpenState = { settings?: boolean; panel: boolean; community: boolean; card: boolean; spot: boolean }

/**
 * What Esc closes, in this order: the settings over the corner's belt, the
 * panel, a community's plate, the card of a free cell. With a frame's card
 * open Esc is the card's ('card': nothing else happens). Null: nothing is
 * open, Esc clears the filter.
 */
export function escapeStep(s: OpenState): 'settings' | 'panel' | 'community' | 'card' | 'spot' | null {
  if (s.settings) return 'settings'
  if (s.panel) return 'panel'
  if (s.community) return 'community'
  if (s.card) return 'card'
  if (s.spot) return 'spot'
  return null
}

type Query = Record<string, unknown>

/** /?n=…&mine=1: back from the payment, the frame is born; &unwrapped=1 too: a gift just opened. */
export function finaleOf(q: Query): 'select' | 'birth' | 'unwrap' {
  if (q.mine !== '1') return 'select'
  return q.unwrapped === '1' ? 'unwrap' : 'birth'
}

/** /?tour=212,777,1004: the frame numbers, at most 50; anything else is dropped. */
export function tourNumbers(t: string): number[] {
  return t.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50)
}
