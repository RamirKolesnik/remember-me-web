/**
 * The segmented progress bar (PixelBar.vue): a share of 0..1 split over a few
 * segments, filled left to right, each segment full before the next starts.
 */

/** How many segments a bar has: the zones' five price steps, and the same elsewhere. */
export const BAR_SEGMENTS = 5

/** How full segment i is (0..1) when the whole bar is `share` full. */
export function segmentFill(share: number, i: number, segments = BAR_SEGMENTS): number {
  const s = Number.isFinite(share) ? Math.min(Math.max(share, 0), 1) : 0
  return Math.min(Math.max(s * segments - i, 0), 1)
}

/**
 * The CSS width of the ribbon in segment i's groove, which has 2px walls on
 * both sides (21.12.2026): anything started shows at least a 2px sliver.
 */
export function segmentWidth(share: number, i: number, segments = BAR_SEGMENTS): string {
  const f = segmentFill(share, i, segments)
  return f > 0 ? `max(2px, ${f * 100}% - 4px)` : '0'
}
