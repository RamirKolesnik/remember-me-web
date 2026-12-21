// "Claim a spot nearby": the free cells closest to a frame, nearest first.
// "Pick a ring" in the purchase book: a free cell of a zone, close to the heart.

import { WALL_SIZE, ZONES, zoneOfCell, type ZoneId } from './wall.ts'

export interface Cell { x: number; y: number }

/**
 * Up to `n` cells around (x, y) that `ok` accepts, nearest first (by straight
 * distance, ties by angle so the list reads round the frame). Looks out ring
 * by ring up to `maxRing` cells away.
 */
export function nearestFree(x: number, y: number, ok: (x: number, y: number) => boolean, n = 8, maxRing = 40): Cell[] {
  const found: (Cell & { d: number; a: number })[] = []
  for (let r = 1; r <= maxRing; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (ok(x + dx, y + dy)) found.push({ x: x + dx, y: y + dy, d: Math.hypot(dx, dy), a: Math.atan2(dy, dx) })
      }
    }
    // A ring further out can still hold a closer cell (its corners are far,
    // its middle is not), so keep going until the n-th best is inside this ring.
    if (found.length >= n) {
      found.sort((p, q) => p.d - q.d || p.a - q.a)
      if (found[n - 1]!.d <= r) break
    }
  }
  found.sort((p, q) => p.d - q.d || p.a - q.a)
  return found.slice(0, n).map(({ x: cx, y: cy }) => ({ x: cx, y: cy }))
}

/**
 * "Pick a ring": a cell of zone `id` that `ok` accepts, as close to the heart
 * as the ring allows. The zones are nested squares round the wall's centre,
 * so this walks the zone's square rings from the inside out and takes a cell
 * of the first one with any, at random (two buyers rarely get the same one).
 */
export function ringPick(id: ZoneId, ok: (x: number, y: number) => boolean, rand: () => number = Math.random): Cell | null {
  const c = WALL_SIZE / 2
  const zone = ZONES[id - 1]!
  // Ring d holds the cells from c - 1 - d to c + d on each side.
  const d0 = id === 1 ? 0 : ZONES[id - 2]!.max - (c - 1)
  const d1 = zone.max - c
  for (let d = d0; d <= d1; d++) {
    const a = c - 1 - d, b = c + d
    const found: Cell[] = []
    const take = (x: number, y: number) => {
      if (zoneOfCell(x, y).id === id && ok(x, y)) found.push({ x, y })
    }
    for (let x = a; x <= b; x++) { take(x, a); take(x, b) }
    for (let y = a + 1; y < b; y++) { take(a, y); take(b, y) }
    if (found.length) return found[Math.min(found.length - 1, Math.floor(rand() * found.length))]!
  }
  return null
}

/** "300,412" → { x: 300, y: 412 }; anything else → null. */
export function parseCell(s: unknown): Cell | null {
  if (typeof s !== 'string') return null
  const m = /^(\d{1,4}),(\d{1,4})$/.exec(s.trim())
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null
}

/** "12" → 12 (a community to join); anything else → null. */
export function parseId(s: unknown): number | null {
  if (typeof s !== 'string' || !/^\d{1,12}$/.test(s.trim())) return null
  const n = Number(s.trim())
  return n > 0 ? n : null
}
