// Pure rules of the wall page (pages/index.vue): what Esc closes, and what
// the page's query asks for (a flight to a frame, a tour).

/** What is open over the wall, as far as Esc cares. */
export type OpenState = { settings?: boolean; panel: boolean; community: boolean; card: boolean; spot: boolean }

/**
 * What Esc closes, in this order: the settings over the corner's belt, the
 * panel, a community's plate, a frame's card, the card of a free cell. Null:
 * nothing is open, Esc clears the filter.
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

/**
 * Where a buyer goes as soon as the payment is through, and whoever opened a
 * gift: the wall, where the finale plays on their frame (see finaleOf).
 */
export function finaleLink(f: { id: number; number: number | null }, unwrapped = false): { path: string; query: Record<string, string> } {
  return {
    path: '/',
    query: { ...(f.number ? { n: String(f.number) } : { frame: String(f.id) }), mine: '1', ...(unwrapped ? { unwrapped: '1' } : {}) },
  }
}

/**
 * The address once the finale has played: the frame alone, so a reload or a
 * copied link flies to it like any other. Null when there is nothing to drop.
 */
export function afterFinale(q: Query): Query | null {
  if (!('mine' in q) && !('unwrapped' in q)) return null
  const { mine: _mine, unwrapped: _unwrapped, ...rest } = q
  return rest
}

/** /?tour=212,777,1004: the frame numbers, at most 50; anything else is dropped. */
export function tourNumbers(t: string): number[] {
  return t.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50)
}
