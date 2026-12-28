/**
 * What rises off the wall and lies down again: far out, the community under
 * the pointer and the one that is open (layers/communities.ts). Each goes its
 * own way up or down in LIFT_MS from wherever it was; with nothing moving it is
 * simply up or down. Covered by tests/lifts.test.ts.
 */
import { lerp, smooth, span } from './motion.ts'

export const LIFT_MS = 150

export function createLifts() {
  const all = new Map<number, { from: number; to: 0 | 1; t0: number; k: number }>()
  return {
    /** Raises these and lets the rest down, once a frame; true while something is on its way. */
    step(up: readonly (number | null)[], now: number, still = false): boolean {
      for (const id of up) if (id !== null && !all.has(id)) all.set(id, { from: 0, to: 0, t0: now, k: 0 })
      let moving = false
      for (const [id, l] of all) {
        const to = up.includes(id) ? 1 : 0
        if (to !== l.to) Object.assign(l, { from: l.k, to, t0: now })
        const t = still ? 1 : span(now, l.t0, l.t0 + LIFT_MS)
        l.k = lerp(l.from, l.to, smooth(t))
        if (t < 1) moving = true
        else if (!l.to) all.delete(id)
      }
      return moving
    },
    /** How far up it is, 0..1. */
    of: (id: number): number => all.get(id)?.k ?? 0,
  }
}
