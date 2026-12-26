// The people of the demo wall (no API): its frames have no owners, so they are
// dealt out, the same way every time: most people have one frame, a few dozen
// have several. The ranks (shared/ranks.ts) and everybody's profile in the
// book (composables/useGuestBook.ts) are worked out from them.

import type { WallFrame } from '../composables/useWall.ts'
import { isHeart } from './wall.ts'

/** Someone on the demo site: their profile and their frames. */
export interface DemoPerson { handle: string; name: string; photoUrl: string | null; bio?: string; frames: readonly WallFrame[] }

/** How many people have several frames, and what some of them say about themselves. */
const COLLECTORS = 40
const BIOS = [
  'I collect small places that stay put.',
  'One frame for every city I have lived in.',
  'Dad of two. Each of us has a cell here, close to each other so we never get lost.',
]

const scramble = (id: number) => {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Everybody by a key of their own. `me`: the visitor with their own demo
 * frames, theirs and nobody else's (key 'me'). A gift nobody has opened yet is
 * nobody's; one opened is the only frame of whoever opened it.
 */
export function dealOut(wall: readonly WallFrame[], me: DemoPerson | null): Map<string, DemoPerson> {
  const own = new Set(me?.frames.map((f) => f.id))
  const people = new Map<string, DemoPerson & { frames: WallFrame[] }>()
  for (const f of wall) {
    if (f.gift === 'wrapped' || own.has(f.id) || isHeart(f.x, f.y, f.size)) continue
    const h = scramble(f.id)
    // One frame in six goes to a collector, more often to the first of them.
    const n = !f.gift && h % 6 === 0 ? Math.floor(COLLECTORS * ((h >>> 8) / 0x1000000) ** 2) : -1
    const key = n < 0 ? `f${f.id}` : `c${n}`
    const p = people.get(key)
    if (p) p.frames.push(f)
    else people.set(key, { handle: `hb${f.number ?? f.id}`, name: f.name, photoUrl: f.photoUrl, bio: n < 0 ? '' : BIOS[n % 4] ?? '', frames: [f] })
  }
  if (me?.frames.length) people.set('me', { ...me, frames: [...me.frames] })
  return people
}

/**
 * When a demo frame became its owner's, ms: demo frames only know their month
 * ("Nov 2026"), so the day is made up, the same every time.
 */
export function demoBeatAt(f: WallFrame): number | null {
  if (f.liveAt !== null) return f.liveAt
  const month = f.placedAt ? Date.parse(`1 ${f.placedAt} 12:00`) : NaN
  return Number.isNaN(month) ? null : month + (scramble(f.id) % 28) * 86_400_000
}
