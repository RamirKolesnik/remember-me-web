// Blood vessels of the living wall: stair-step paths that run along the seams
// between cells, from the heart out towards the edge. They are generated from
// a fixed seed, so every visitor sees the same wall.
//
// A vessel is a list of grid nodes (cell corners, 0..WALL_SIZE) joined by
// horizontal and vertical segments. `width` is relative: 1 for a main vessel,
// less for its branches.

import { HEART, isHeartCell, WALL_SIZE } from './wall.ts'

export interface Vessel {
  /** Flat list of grid nodes: x0, y0, x1, y1, ... */
  points: number[]
  width: number
}

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const clampNode = (v: number) => Math.min(WALL_SIZE, Math.max(0, v))

export function makeVessels(seed = 4812): Vessel[] {
  const r = rng(seed)
  const out: Vessel[] = []
  // A node is inside the heart when all four cells around it are the heart's
  // drawing. Vessels start right on the drawing's edge and cross its glow
  // (no photos there), but never cut through the drawing.
  const inHeart = (x: number, y: number) =>
    isHeartCell(x - 1, y - 1) && isHeartCell(x, y - 1) && isHeartCell(x - 1, y) && isHeartCell(x, y)
  /** Next to the heart: no branching there, so the vessels leave it cleanly. */
  const nearHeart = (x: number, y: number) =>
    Math.max(x - (HEART.x + HEART.w), HEART.x - x, y - (HEART.y + HEART.h), HEART.y - y) < 8

  // A stair-step walk that heads towards `angle`, wandering a little, like a
  // vessel finding its way between the photos. `out` cells go straight out
  // first, along the main direction: through the glow, away from the heart.
  function grow(x: number, y: number, angle: number, width: number, depth: number, budget: number, outFirst = 0) {
    const pts = [x, y]
    let len = 0
    while (len < budget) {
      angle += (r() - 0.5) * 0.22
      const ax = Math.cos(angle), ay = Math.sin(angle)
      let run = 1 + Math.floor(r() * 5)
      let horizontal = r() < Math.abs(ax) / (Math.abs(ax) + Math.abs(ay))
      if (len < outFirst) {
        horizontal = Math.abs(ax) >= Math.abs(ay)
        run = outFirst - len
      }
      const dx = horizontal ? Math.sign(ax) : 0, dy = horizontal ? 0 : Math.sign(ay)
      let nx = x, ny = y
      for (let k = 0; k < run; k++) {
        const tx = clampNode(nx + dx), ty = clampNode(ny + dy)
        if (inHeart(tx, ty) || (tx === nx && ty === ny)) break
        nx = tx; ny = ty
      }
      if (nx === x && ny === y) {
        if (len < outFirst) { outFirst = 0; continue }
        break
      }
      len += Math.abs(nx - x) + Math.abs(ny - y)
      x = nx; y = ny
      // Merge straight runs into one segment.
      const n = pts.length
      if (n >= 4 && ((pts[n - 2] === pts[n - 4] && x === pts[n - 2]) || (pts[n - 1] === pts[n - 3] && y === pts[n - 1]))) {
        pts[n - 2] = x; pts[n - 1] = y
      } else {
        pts.push(x, y)
      }
      if (x === 0 || y === 0 || x === WALL_SIZE || y === WALL_SIZE) break
      if (depth < 2 && !nearHeart(x, y) && r() < (depth === 0 ? 0.014 : 0.01)) {
        const turn = (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.6)
        grow(x, y, angle + turn, width * 0.6, depth + 1, 30 + r() * (depth === 0 ? 200 : 70))
      }
    }
    if (pts.length >= 4) out.push({ points: pts, width })
  }

  // Main vessels leave the heart in every direction, from the edge of its drawing.
  const MAIN = 14
  for (let i = 0; i < MAIN; i++) {
    const angle = (i / MAIN) * Math.PI * 2 + (r() - 0.5) * 0.3
    let t = 0, x = Math.round(HEART.cx), y = Math.round(HEART.cy)
    while (inHeart(x, y)) {
      t += 0.25
      x = Math.round(HEART.cx + Math.cos(angle) * t)
      y = Math.round(HEART.cy + Math.sin(angle) * t)
    }
    grow(x, y, angle, 1, 0, WALL_SIZE * 0.75, 3)
  }
  return out
}
