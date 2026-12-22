// The way from the heart to a frame: a drop of blood leaves the heart, runs
// along the vessels and, where the vessels end, grows a short capillary along
// the seams to the frame's cell. (The flight to a frame followed it until
// 22.12.2026; it now flies over the tilted wall, canvas/flight.ts.
// smoothZoom is the purchase finale's.)
//
// Vessels are walks on the grid of cell corners (see vessels.ts). Here they
// are cut into unit steps so branches that leave a vessel mid-segment and
// vessels that cross are joined, and the shortest way out of the heart is
// found once for every node of the network.

import { HEART, isHeartArea, WALL_SIZE } from './wall.ts'
import { makeVessels, type Vessel } from './vessels.ts'

export interface Route {
  /** Polyline in cell units: x0, y0, x1, y1, ... from the heart's center to the cell's center. */
  points: number[]
  /** Cumulative length at every point (same count as points / 2). */
  at: number[]
  /** Total length, in cells. */
  length: number
  /** Where the capillary starts (length along the route): beyond it the path is new. */
  capillaryFrom: number
}

const N = WALL_SIZE + 1
const key = (x: number, y: number) => y * N + x

interface Network {
  /** Distance from the heart along the vessels, -1 where there is no vessel. */
  dist: Int32Array
  /** The node one step closer to the heart. */
  prev: Int32Array
  /** Every node on a vessel, for the nearest-node search. */
  nodes: Int32Array
}

const networks = new WeakMap<Vessel[], Network>()

function network(vessels: Vessel[]): Network {
  const got = networks.get(vessels)
  if (got) return got
  const adj = new Map<number, number[]>()
  const link = (a: number, b: number) => {
    let l = adj.get(a)
    if (!l) adj.set(a, l = [])
    if (!l.includes(b)) l.push(b)
    let m = adj.get(b)
    if (!m) adj.set(b, m = [])
    if (!m.includes(a)) m.push(a)
  }
  const starts: number[] = []
  for (const v of vessels) {
    const p = v.points
    starts.push(key(p[0]!, p[1]!))
    for (let i = 2; i < p.length; i += 2) {
      let x = p[i - 2]!, y = p[i - 1]!
      const tx = p[i]!, ty = p[i + 1]!
      while (x !== tx || y !== ty) {
        const nx = x + Math.sign(tx - x), ny = y + Math.sign(ty - y)
        link(key(x, y), key(nx, ny))
        x = nx; y = ny
      }
    }
  }
  const dist = new Int32Array(N * N).fill(-1)
  const prev = new Int32Array(N * N).fill(-1)
  // Main vessels leave from the edge of the heart's glow: all of them are one step away.
  const heartBorder = (k: number) => {
    const x = k % N, y = Math.floor(k / N)
    return isHeartArea(x - 1, y - 1) || isHeartArea(x, y - 1) || isHeartArea(x - 1, y) || isHeartArea(x, y)
  }
  const queue: number[] = []
  for (const s of starts) {
    if (!heartBorder(s) || dist[s] !== -1) continue
    dist[s] = 0
    queue.push(s)
  }
  for (let q = 0; q < queue.length; q++) {
    const a = queue[q]!
    for (const b of adj.get(a) ?? []) {
      if (dist[b] !== -1) continue
      dist[b] = dist[a]! + 1
      prev[b] = a
      queue.push(b)
    }
  }
  const net = { dist, prev, nodes: Int32Array.from(queue) }
  networks.set(vessels, net)
  return net
}

let defaultVessels: Vessel[] | null = null

/** A capillary costs this much more per cell than a vessel: leave the vessels late. */
const CAPILLARY_COST = 6

/** A small deterministic random, so the same cell always gets the same capillary. */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Stair steps from (x, y) to (tx, ty) along the seams, wandering a little. */
function capillary(x: number, y: number, tx: number, ty: number, seed: number): number[] {
  const r = rng(seed)
  const pts: number[] = []
  let horizontal = r() < 0.5
  while (x !== tx || y !== ty) {
    if (x === tx) horizontal = false
    else if (y === ty) horizontal = true
    const left = horizontal ? Math.abs(tx - x) : Math.abs(ty - y)
    const run = Math.min(left, 1 + Math.floor(r() * 3))
    if (horizontal) x += Math.sign(tx - x) * run
    else y += Math.sign(ty - y) * run
    pts.push(x, y)
    horizontal = !horizontal
  }
  return pts
}

/** Drops points that sit in the middle of a straight run. */
function simplify(p: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < p.length; i += 2) {
    const n = out.length
    if (n >= 2 && out[n - 2] === p[i] && out[n - 1] === p[i + 1]) continue
    if (n >= 4) {
      const ax = out[n - 4]!, ay = out[n - 3]!, bx = out[n - 2]!, by = out[n - 1]!
      const cx = p[i]!, cy = p[i + 1]!
      if ((ax === bx && bx === cx) || (ay === by && by === cy)) {
        out[n - 2] = cx; out[n - 1] = cy
        continue
      }
    }
    out.push(p[i]!, p[i + 1]!)
  }
  return out
}

/**
 * The way from the heart to the cell (x, y) of a frame `size` cells wide:
 * out of the heart, along the vessels to the node that is best to leave them
 * at, then a capillary to the nearest corner of the frame and into its center.
 */
export function routeTo(x: number, y: number, size = 1, vessels?: Vessel[]): Route {
  const vs = vessels ?? (defaultVessels ??= makeVessels())
  const net = network(vs)
  // The drop leaves from the grid node nearest the heart's center.
  const hx = Math.round(HEART.cx), hy = Math.round(HEART.cy)
  const tcx = x + size / 2, tcy = y + size / 2
  const corners = [[x, y], [x + size, y], [x, y + size], [x + size, y + size]] as const
  const toCorner = (nx: number, ny: number) => {
    let best = corners[0], bd = Infinity
    for (const c of corners) {
      const d = Math.abs(c[0] - nx) + Math.abs(c[1] - ny)
      if (d < bd) { bd = d; best = c }
    }
    return { c: best, d: bd }
  }

  // The heart itself: nothing to travel.
  if (x === HEART.x && y === HEART.y) {
    return { points: [hx, hy], at: [0], length: 0, capillaryFrom: 0 }
  }

  let exit = -1, cost = Infinity
  for (const k of net.nodes) {
    const nx = k % N, ny = Math.floor(k / N)
    const c = net.dist[k]! + CAPILLARY_COST * toCorner(nx, ny).d
    if (c < cost || (c === cost && net.dist[k]! < net.dist[exit]!)) { cost = c; exit = k }
  }

  const vesselPath: number[] = []
  for (let k = exit; k !== -1; k = net.prev[k]!) vesselPath.push(k % N, Math.floor(k / N))
  // Reverse pairs: from the heart outwards.
  const along: number[] = []
  for (let i = vesselPath.length - 2; i >= 0; i -= 2) along.push(vesselPath[i]!, vesselPath[i + 1]!)

  const ex = exit % N, ey = Math.floor(exit / N)
  const { c } = toCorner(ex, ey)
  const cap = capillary(ex, ey, c[0], c[1], x * 7919 + y * 104729)

  // Out of the heart: from its center straight to the vessel's start on its border.
  const first = simplify([hx, hy, along[0]!, hy, ...along])
  const vesselLen = lengthOf(first)
  const points = simplify([...first, ...cap, tcx, tcy])
  const at = cumulative(points)
  return { points, at, length: at[at.length - 1]!, capillaryFrom: vesselLen }
}

function lengthOf(p: number[]) {
  let l = 0
  for (let i = 2; i < p.length; i += 2) l += Math.abs(p[i]! - p[i - 2]!) + Math.abs(p[i + 1]! - p[i - 1]!)
  return l
}

function cumulative(p: number[]) {
  const at = [0]
  for (let i = 2; i < p.length; i += 2) at.push(at[at.length - 1]! + Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!))
  return at
}

/** The point at length `l` along the route. */
export function pointAt(r: Route, l: number): { x: number; y: number } {
  const p = r.points
  if (l <= 0 || r.at.length < 2) return { x: p[0]!, y: p[1]! }
  if (l >= r.length) return { x: p[p.length - 2]!, y: p[p.length - 1]! }
  let lo = 0, hi = r.at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (r.at[mid]! <= l) lo = mid
    else hi = mid
  }
  const seg = r.at[hi]! - r.at[lo]!
  const k = seg > 0 ? (l - r.at[lo]!) / seg : 0
  return {
    x: p[lo * 2]! + (p[hi * 2]! - p[lo * 2]!) * k,
    y: p[lo * 2 + 1]! + (p[hi * 2 + 1]! - p[lo * 2 + 1]!) * k,
  }
}

/** The route up to length `l`, as a polyline (for drawing the lit trail). */
export function routeUpTo(r: Route, l: number, from = 0): number[] {
  const out: number[] = []
  const a = pointAt(r, from)
  out.push(a.x, a.y)
  for (let i = 1; i < r.at.length; i++) {
    if (r.at[i]! <= from) continue
    if (r.at[i]! >= l) break
    out.push(r.points[i * 2]!, r.points[i * 2 + 1]!)
  }
  const b = pointAt(r, l)
  out.push(b.x, b.y)
  return out
}

/**
 * Smooth zoom-and-pan between two views (van Wijk & Nuij): it zooms out on
 * the way when the views are far apart. Views are a center and a width in
 * cells. Returns the length of the move (for its duration) and a function of
 * t in 0..1.
 */
export function smoothZoom(from: { x: number; y: number; w: number }, to: { x: number; y: number; w: number }) {
  const rho = 1.42, rho2 = rho * rho, rho4 = rho2 * rho2
  const ux0 = from.x, uy0 = from.y, w0 = from.w
  const ux1 = to.x, uy1 = to.y, w1 = to.w
  const dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy
  if (d2 < 1e-12) {
    const S = Math.log(w1 / w0) / rho
    return {
      S: Math.abs(S),
      at: (t: number) => ({ x: ux0 + t * dx, y: uy0 + t * dy, w: w0 * Math.exp(rho * t * S) }),
    }
  }
  const d1 = Math.sqrt(d2)
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1)
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1)
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
  const S = (r1 - r0) / rho
  return {
    S,
    at: (t: number) => {
      const s = t * S
      const coshr0 = Math.cosh(r0)
      const u = (w0 / (rho2 * d1)) * (coshr0 * Math.tanh(rho * s + r0) - Math.sinh(r0))
      return { x: ux0 + u * dx, y: uy0 + u * dy, w: (w0 * coshr0) / Math.cosh(rho * s + r0) }
    },
  }
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** Starts slow and speeds up to the end: the drop gathering pace along the vessels. */
export const easeIn = (t: number) => t * t
