/**
 * The panel tabs' pixel dissolve (13.12.2026, option 2 of the demo): the old
 * tab's red breaks up into 4px blocks while the new one fills in with them,
 * in a fixed random order, over a few frames.
 */

/** A block's side, CSS px. */
export const DISSOLVE_BLOCK = 4
/** Frames of the switch… */
export const DISSOLVE_FRAMES = 5
/** …and how long each one stays: about 175 ms in all. */
export const DISSOLVE_FRAME_MS = 35

/** Each block's place in the order (0 lights first), a seeded shuffle: the same every time. */
export function dissolveRanks(n: number, seed = 7): number[] {
  const order = Array.from({ length: n }, (_, i) => i)
  let s = seed
  for (let i = n - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648
    const j = s % (i + 1)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const rank = new Array<number>(n)
  order.forEach((block, place) => { rank[block] = place })
  return rank
}

/** Blocks lit on the new tab after `frame` (1…frames); the old tab keeps the rest. */
export function dissolveCut(n: number, frame: number, frames = DISSOLVE_FRAMES): number {
  return Math.round((n * Math.min(Math.max(frame, 0), frames)) / frames)
}
