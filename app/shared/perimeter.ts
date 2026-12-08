// The outline of a community on the wall: its outer edge (and the edges of
// any holes in it), along the seams between cells, not a rim per frame.

export interface Cell { x: number; y: number }

/** A patch of cells as closed loops of cell corners: [x0, y0, x1, y1, …]. */
export interface Outline {
  loops: number[][]
  /** Its bounding box in cells, inclusive. */
  box: { x0: number; y0: number; x1: number; y1: number }
}

const key = (x: number, y: number) => `${x},${y}`

/**
 * Walks the edges of a patch: every cell side with no cell of the patch
 * across it, chained into closed loops. Edges run clockwise round the patch
 * on screen (y down), so holes run the other way and an even-odd fill leaves
 * them empty. Straight runs are merged into one segment.
 */
export function outlineOf(cells: readonly Cell[]): Outline | null {
  if (!cells.length) return null
  const has = new Set(cells.map((c) => key(c.x, c.y)))
  // Each edge from a corner to the next: start corner → end corners.
  const out = new Map<string, Cell[]>()
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const k = key(ax, ay)
    const list = out.get(k)
    if (list) list.push({ x: bx, y: by })
    else out.set(k, [{ x: bx, y: by }])
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const { x, y } of cells) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    if (!has.has(key(x, y - 1))) add(x, y, x + 1, y)
    if (!has.has(key(x + 1, y))) add(x + 1, y, x + 1, y + 1)
    if (!has.has(key(x, y + 1))) add(x + 1, y + 1, x, y + 1)
    if (!has.has(key(x - 1, y))) add(x, y + 1, x, y)
  }

  const loops: number[][] = []
  for (const [start, ends] of out) {
    while (ends.length) {
      const [sx, sy] = start.split(',').map(Number) as [number, number]
      const pts: number[] = [sx, sy]
      let at = ends.pop()!
      // Where two patches touch by a corner, a corner has two ways out:
      // either one closes a loop, and the outline looks the same.
      for (let guard = 0; guard < 1_000_000; guard++) {
        pts.push(at.x, at.y)
        if (at.x === sx && at.y === sy) break
        const next = out.get(key(at.x, at.y))
        if (!next?.length) break
        at = next.pop()!
      }
      loops.push(simplify(pts))
    }
  }
  return { loops, box: { x0, y0, x1, y1 } }
}

/** Drops corners in the middle of a straight run; the loop stays closed. */
function simplify(pts: number[]): number[] {
  // The last point repeats the first: work on the open ring.
  const ring: [number, number][] = []
  for (let i = 0; i + 1 < pts.length - 2; i += 2) ring.push([pts[i]!, pts[i + 1]!])
  const n = ring.length
  const kept: number[] = []
  for (let i = 0; i < n; i++) {
    const [ax, ay] = ring[(i - 1 + n) % n]!
    const [bx, by] = ring[i]!
    const [cx, cy] = ring[(i + 1) % n]!
    const straight = (bx - ax) * (cy - by) - (by - ay) * (cx - bx) === 0
    if (!straight) kept.push(bx, by)
  }
  if (kept.length < 4) return pts
  kept.push(kept[0]!, kept[1]!)
  return kept
}

/** Free cells touching the patch by a side or a corner, nearest to `from` first. */
export function cellsAround(cells: readonly Cell[], ok: (x: number, y: number) => boolean, from: Cell, max = 400): Cell[] {
  const has = new Set(cells.map((c) => key(c.x, c.y)))
  const seen = new Set<string>()
  const found: (Cell & { d: number })[] = []
  for (const c of cells) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const x = c.x + dx, y = c.y + dy, k = key(x, y)
        if (has.has(k) || seen.has(k)) continue
        seen.add(k)
        if (ok(x, y)) found.push({ x, y, d: Math.hypot(x - from.x, y - from.y) })
      }
    }
  }
  found.sort((p, q) => p.d - q.d || p.y - q.y || p.x - q.x)
  return found.slice(0, max).map(({ x, y }) => ({ x, y }))
}
