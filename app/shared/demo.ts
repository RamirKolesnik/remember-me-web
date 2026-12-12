// The demo wall, used when no API is configured. Two shapes:
// - the default: about 1800 frames scattered around the heart, the same on
//   every visit (what the owner looks at with `npm run dev`);
// - `?demo=N`: a crowded wall of N frames filling outward from the heart, for
//   load tests (`?demo=200000&bench`, see app/canvas/bench.ts).

import type { WallFrame } from '../composables/useWall.ts'
import { demoCountry } from './countries.ts'
import { GIFT_NAME } from './gifts.ts'
import { isHeartArea, overlapsHeart, WALL_SIZE, type FrameSize } from './wall.ts'

/** Swatches shown while a photo loads, or when there is none (real frames use them too). */
export const SWATCHES: readonly [string, string][] = [
  ['#C9C3F0', '#3C3489'], ['#F4C0D1', '#72243E'], ['#9FE1CB', '#085041'],
  ['#FAC775', '#633806'], ['#B5D4F4', '#0C447C'], ['#F5C4B3', '#712B13'],
  ['#C0DD97', '#27500A'], ['#D3D1C7', '#444441'],
]

const FIRST = ['Aziza', 'Timur', 'Lena', 'Diego', 'Mei', 'Omar', 'Sofia', 'Ravi', 'Nodira', 'Jonas', 'Aiko', 'Malik', 'Elif', 'Kofi', 'Ana', 'Yusuf', 'Ingrid', 'Bekzod', 'Chloe', 'Arjun']
const LAST = ['K.', 'R.', 'M.', 'S.', 'T.', 'B.', 'A.', 'L.', 'N.', 'H.']
const NOTES = [
  'Was here before it was cool.', 'Hi mom!', 'Say hi on insta — @{h}', 'To whoever finds this: be kind today.',
  'First frame I ever bought. Not the last.', 'Remember us — {n} & friends, Tashkent.', 'Find me on X: @{h}',
  'Ship it.', 'Forever is a long time. Good.', 'Painter, runner, dad. @{h}',
]

/**
 * The query string the page was opened with. Not `location.search`: while the
 * app starts, the router briefly replaces the URL with the bare path.
 */
export function openedQuery(): string {
  const nav = performance.getEntriesByType?.('navigation')[0]
  return nav ? new URL(nav.name).search : location.search
}

/**
 * N from `?demo=N` in a query string; null without it. Past the free cells
 * of the wall the crowd simply fills every one of them.
 */
export function demoCount(search: string): number | null {
  const raw = new URLSearchParams(search).get('demo')
  if (raw === null) return null
  const n = Math.floor(Number(raw))
  return Number.isFinite(n) && n > 0 ? Math.min(n, WALL_SIZE * WALL_SIZE) : null
}

/** Demo frames: the default wall, or a crowded one of `count` frames. */
export function buildDemoFrames(count?: number | null): WallFrame[] {
  return count ? crowdedWall(count) : scatteredWall()
}

/** The default demo wall: about 1800 frames around the heart. */
function scatteredWall(): WallFrame[] {
  let seed = 20261122
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const taken = new Uint8Array(WALL_SIZE * WALL_SIZE)
  const fits = (x: number, y: number, n: number) => {
    if (x < 0 || y < 0 || x + n > WALL_SIZE || y + n > WALL_SIZE || overlapsHeart(x, y, n)) return false
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (taken[(y + j) * WALL_SIZE + x + i]) return false
    return true
  }
  const frames: WallFrame[] = []
  const gauss = () => rnd() + rnd() + rnd() - 1.5
  for (let t = 0; t < 12000 && frames.length < 1800; t++) {
    const n: FrameSize = 1
    const spread = rnd() < 0.85 ? 34 : 160
    const x = Math.round(WALL_SIZE / 2 + gauss() * spread)
    const y = Math.round(WALL_SIZE / 2 + gauss() * spread)
    if (!fits(x, y, n)) continue
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) taken[(y + j) * WALL_SIZE + x + i] = 1
    const [color, ink] = SWATCHES[Math.floor(rnd() * SWATCHES.length)]!
    // About one in forty demo frames is a gift nobody has opened yet.
    const wrapped = rnd() < 0.025
    const first = FIRST[Math.floor(rnd() * FIRST.length)]!
    const last = LAST[Math.floor(rnd() * LAST.length)]!
    const handle = `${first.toLowerCase()}.${Math.floor(rnd() * 90 + 10)}`
    const note = NOTES[Math.floor(rnd() * NOTES.length)]!.replace('{h}', handle).replace('{n}', first)
    frames.push({
      id: frames.length + 1, number: frames.length + 1, x, y, size: n,
      name: wrapped ? GIFT_NAME : `${first} ${last}`, note: wrapped ? '' : note,
      color, ink, initials: wrapped ? '' : first[0]! + last[0]!,
      placedAt: `${['Sep', 'Oct', 'Nov'][Math.floor(rnd() * 3)]} 2026`, liveAt: null, photoUrl: null,
      country: wrapped ? null : demoCountry(frames.length + 1),
      gift: wrapped ? 'wrapped' : null,
      community: null,
    })
  }
  return frames
}

/** A few tiny pictures, so the photo path of the drawing loop runs too (one in six frames). */
const DEMO_PHOTOS = SWATCHES.map(([bg, ink]) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="${bg}"/>`
  + `<circle cx="4" cy="3" r="1.6" fill="${ink}"/><rect x="1.5" y="5.2" width="5" height="2.8" rx="1.4" fill="${ink}"/></svg>`))

/** How far the edge of the crowd frays, in cells. */
const FRAY = 24
/** Share of cells inside the crowd left empty, so it is not one solid block. */
const HOLES = 0.06

/**
 * A crowded demo wall: `count` frames filling the wall outward from the heart,
 * square ring by square ring like the zones, with a frayed edge and a few
 * empty cells inside. Frame numbers grow outward. The same on every visit.
 */
function crowdedWall(count: number): WallFrame[] {
  // mulberry32: a small seeded generator, the same sequence everywhere.
  let seed = 20261212
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // Rank every free cell by its ring plus some noise, then take the lowest
  // ranks first (a counting sort: one pass to count, one to place).
  const mid = (WALL_SIZE - 1) / 2
  const holeRank = Math.ceil(mid) + FRAY + 1
  const buckets = holeRank * 2
  const rank = new Int16Array(WALL_SIZE * WALL_SIZE).fill(-1)
  const counts = new Int32Array(buckets + 1)
  for (let y = 0; y < WALL_SIZE; y++) {
    for (let x = 0; x < WALL_SIZE; x++) {
      if (isHeartArea(x, y)) continue
      const ring = Math.max(Math.abs(x - mid), Math.abs(y - mid))
      let r = Math.floor(ring + rnd() * FRAY)
      if (rnd() < HOLES) r += holeRank
      rank[y * WALL_SIZE + x] = r
      counts[r + 1]!++
    }
  }
  for (let r = 1; r <= buckets; r++) counts[r]! += counts[r - 1]!
  const order = new Int32Array(counts[buckets]!)
  for (let c = 0; c < rank.length; c++) {
    const r = rank[c]!
    if (r >= 0) order[counts[r]!++] = c
  }

  const n = Math.min(count, order.length)
  const frames: WallFrame[] = new Array(n)
  const months = ['Sep', 'Oct', 'Nov']
  for (let i = 0; i < n; i++) {
    const c = order[i]!
    const id = i + 1
    const [color, ink] = SWATCHES[Math.floor(rnd() * SWATCHES.length)]!
    const wrapped = rnd() < 0.025
    const first = FIRST[Math.floor(rnd() * FIRST.length)]!
    const last = LAST[Math.floor(rnd() * LAST.length)]!
    const note = NOTES[Math.floor(rnd() * NOTES.length)]!
      .replace('{h}', `${first.toLowerCase()}.${10 + (id % 90)}`).replace('{n}', first)
    const photo = !wrapped && rnd() < 1 / 6 ? DEMO_PHOTOS[id % DEMO_PHOTOS.length]! : null
    frames[i] = {
      id, number: id, x: c % WALL_SIZE, y: Math.floor(c / WALL_SIZE), size: 1,
      name: wrapped ? GIFT_NAME : `${first} ${last}`, note: wrapped ? '' : note,
      color, ink, initials: wrapped ? '' : first[0]! + last[0]!,
      placedAt: `${months[id % 3]} 2026`, liveAt: null, photoUrl: photo,
      country: wrapped ? null : demoCountry(id),
      gift: wrapped ? 'wrapped' : null,
      community: null,
    }
  }
  return frames
}
