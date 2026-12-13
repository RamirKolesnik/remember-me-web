// The demo wall, used when no API is configured. Two shapes:
// - the default: about 1800 frames scattered around the heart, the same on
//   every visit (what the owner looks at with `npm run dev`);
// - `?demo=N`: a crowded wall of N frames filling outward from the heart, for
//   load tests (`?demo=200000&bench`, see app/canvas/bench.ts). Its first zone
//   comes first and whole, cut into named communities (demoCommunities).

import type { WallFrame } from '../composables/useWall.ts'
import type { CommunityAnswer, CommunityTop } from './api.ts'
import { COMMUNITY_THRESHOLD } from './community.ts'
import { demoCountry } from './countries.ts'
import { GIFT_NAME } from './gifts.ts'
import { PLAIN_SWATCHES, swatchOf } from './swatches.ts'
import { isHeartArea, overlapsHeart, WALL_SIZE, ZONES, type FrameSize } from './wall.ts'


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
    rnd() // once picked a swatch; kept so the demo wall stays the same
    const [color, ink] = swatchOf(frames.length + 1, x, y, n)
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
const DEMO_PHOTOS = PLAIN_SWATCHES.map(([bg, ink]) => 'data:image/svg+xml,' + encodeURIComponent(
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
  const { at: communityAt } = demoCommunities()
  for (let y = 0; y < WALL_SIZE; y++) {
    for (let x = 0; x < WALL_SIZE; x++) {
      if (isHeartArea(x, y)) continue
      const ring = Math.max(Math.abs(x - mid), Math.abs(y - mid))
      const fray = rnd() * FRAY
      const hole = rnd() < HOLES
      // The first zone (every cell of it in a community) goes first and
      // whole: no fray, no holes, and its rings are nearer than any outside.
      const first = communityAt(x, y) > 0
      let r = Math.floor(first ? ring : ring + fray)
      if (hole && !first) r += holeRank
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
    rnd() // once picked a swatch; kept so the demo wall stays the same
    const [color, ink] = swatchOf(id, c % WALL_SIZE, Math.floor(c / WALL_SIZE))
    const community = communityAt(c % WALL_SIZE, Math.floor(c / WALL_SIZE)) || null
    // Gifts never join a community, so the first zone has none.
    const wrapped = rnd() < 0.025 && !community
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
      community,
    }
  }
  return frames
}

// ---- Demo communities -------------------------------------------------------

const COMMUNITY_NAMES = [
  'Night Owls', 'Tashkent Runners', 'Coffee Before Code', 'The Late Bloomers', 'Grandma\'s Kitchen',
  'Indie Hackers Club', 'Sunday Painters', 'Class of 2009', 'Lost in Lisbon', 'Board Game Nerds',
  'Mountain People', 'First-Time Parents', 'Vinyl Diggers', 'The Night Shift', 'Silk Road Riders',
  'Plant Moms', 'Chess at Noon', 'Rooftop Choir', 'Second Chances', 'The Quiet Ones',
  'Dog People', 'Cat People', 'Marathon or Bust', 'Bookworms Anonymous', 'Startup Graveyard',
  'Samarkand Sunsets', 'Pixel Pushers', 'Old Friends', 'Surf & Coffee', 'Jazz on Tuesdays',
  'Medical Interns', 'Long Distance Love', 'The Wanderers', 'Home Bakers', 'Retro Gamers',
  'Teachers Lounge', 'Stargazers', 'Cyclists of Almaty', 'The Remote Crew', 'Brave New Moms',
  'Ramen Hunters', 'Daydreamers', 'Open Source Folks', 'Garage Band', 'The Kind Strangers',
]
const COMMUNITY_ABOUT = [
  'We met here by accident and stayed on purpose.',
  'Every Saturday, 7 am, rain or shine. Join us on the wall.',
  'A corner of the wall for people who never quite fit the others.',
  'Started by one frame, grown by friends of friends.',
  '',
  'If you are reading this, you are already one of us.',
  'Ten strangers, one idea: leave something that stays.',
  'For everyone who stayed up too late building something.',
]
/** How many communities to seed; the smallest merge into a neighbour. */
const COMMUNITY_SEEDS = 42
/** Fewest cells (Chebyshev) between two seeds. */
const SEED_GAP = 7
/** Smaller than this (head counted) and a community could not be named: it merges into a neighbour. */
const COMMUNITY_MIN = COMMUNITY_THRESHOLD + 2
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** A community of the crowded demo wall. */
export interface DemoCommunity {
  id: number
  name: string
  description: string
  /** Its head's cell. */
  head: { x: number; y: number }
}

type DemoCommunities = { list: DemoCommunity[]; at: (x: number, y: number) => number }
let communitiesCache: DemoCommunities | null = null

/**
 * The communities of the crowded demo wall: the first zone, every free cell,
 * cut into patches of all sizes round seed cells (their heads). All grow from
 * their seeds at once, each at its own pace, a cell at a time across sides,
 * so every patch is one piece. `at(x, y)`: a cell's community id, 0 for none.
 */
export function demoCommunities(): DemoCommunities {
  if (communitiesCache) return communitiesCache
  let seed = 20261213
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const zone = ZONES[0]!
  const S = zone.max - zone.min + 1
  const free = (k: number) => !isHeartArea(zone.min + (k % S), zone.min + Math.floor(k / S))
  const near = (k: number, f: (nk: number) => void) => {
    const i = k % S, j = Math.floor(k / S)
    for (const [di, dj] of SIDES) {
      const ni = i + di, nj = j + dj
      if (ni >= 0 && nj >= 0 && ni < S && nj < S) f(nj * S + ni)
    }
  }

  const seeds: { k: number; speed: number }[] = []
  for (let t = 0; t < 20_000 && seeds.length < COMMUNITY_SEEDS; t++) {
    const k = Math.floor(rnd() * S * S)
    if (!free(k)) continue
    const i = k % S, j = Math.floor(k / S)
    if (seeds.some((s) => Math.max(Math.abs((s.k % S) - i), Math.abs(Math.floor(s.k / S) - j)) < SEED_GAP)) continue
    // Paces from slow to fast, so sizes run from a dozen frames to many hundreds.
    seeds.push({ k, speed: 0.45 + rnd() ** 2 * 2.2 })
  }

  // Grow every seed at once (Dijkstra over a binary heap): a cell goes to
  // whichever patch reaches it first.
  const owner = new Int16Array(S * S)
  const heap: { d: number; k: number; o: number }[] = []
  const push = (e: { d: number; k: number; o: number }) => {
    heap.push(e)
    for (let i = heap.length - 1; i > 0;) {
      const p = (i - 1) >> 1
      if (heap[p]!.d <= heap[i]!.d) break
      ;[heap[p], heap[i]] = [heap[i]!, heap[p]!]
      i = p
    }
  }
  const pop = () => {
    const top = heap[0]!
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1
        let m = i
        if (l < heap.length && heap[l]!.d < heap[m]!.d) m = l
        if (r < heap.length && heap[r]!.d < heap[m]!.d) m = r
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i]!, heap[m]!]
        i = m
      }
    }
    return top
  }
  seeds.forEach((s, n) => push({ d: 0, k: s.k, o: n + 1 }))
  while (heap.length) {
    const { d, k, o } = pop()
    if (owner[k]) continue
    owner[k] = o
    near(k, (nk) => {
      if (!owner[nk] && free(nk)) push({ d: d + (0.6 + rnd() * 0.8) / seeds[o - 1]!.speed, k: nk, o })
    })
  }

  // Too small to be named: merge into the neighbour it shares most sides with.
  for (;;) {
    const size = new Int32Array(seeds.length + 1)
    for (const o of owner) size[o]!++
    let small = 0
    for (let o = 1; o <= seeds.length; o++) {
      if (size[o]! > 0 && size[o]! < COMMUNITY_MIN && (!small || size[o]! < size[small]!)) small = o
    }
    if (!small) break
    const sides = new Map<number, number>()
    for (let k = 0; k < owner.length; k++) {
      if (owner[k] !== small) continue
      near(k, (nk) => {
        const n = owner[nk]!
        if (n && n !== small) sides.set(n, (sides.get(n) ?? 0) + 1)
      })
    }
    const into = [...sides].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]
    for (let k = 0; k < owner.length; k++) if (owner[k] === small) owner[k] = into
  }

  // Number the survivors 1, 2, 3... in seed order and name them.
  const idOf = new Int16Array(seeds.length + 1)
  const list: DemoCommunity[] = []
  seeds.forEach((s, n) => {
    if (owner[s.k] !== n + 1) return
    const id = list.length + 1
    idOf[n + 1] = id
    list.push({
      id,
      name: COMMUNITY_NAMES[(id - 1) % COMMUNITY_NAMES.length]!,
      description: COMMUNITY_ABOUT[(id - 1) % COMMUNITY_ABOUT.length]!,
      head: { x: zone.min + (s.k % S), y: zone.min + Math.floor(s.k / S) },
    })
  })
  const at = (x: number, y: number): number => {
    const i = x - zone.min, j = y - zone.min
    return i < 0 || j < 0 || i >= S || j >= S ? 0 : idOf[owner[j * S + i]!]!
  }
  communitiesCache = { list, at }
  return communitiesCache
}

const headOf = (frames: readonly WallFrame[], c: DemoCommunity) =>
  frames.find((f) => f.community === c.id && f.x === c.head.x && f.y === c.head.y) ?? null

/** The communities' top, worked out from the loaded demo frames. */
export function demoCommunityTop(frames: readonly WallFrame[]): CommunityTop {
  const members = new Map<number, number>()
  for (const f of frames) if (f.community) members.set(f.community, (members.get(f.community) ?? 0) + 1)
  const rows = demoCommunities().list
    .flatMap((c) => {
      const head = headOf(frames, c)
      if (!head) return []
      return [{
        id: c.id, name: c.name, members: members.get(c.id)!, place: 0,
        head: { id: head.id, number: head.number, name: head.name, photoUrl: head.photoUrl },
      }]
    })
    .sort((a, b) => b.members - a.members || a.id - b.id)
  // Equal members share a place, like rank() in SQL.
  rows.forEach((r, i) => { r.place = i > 0 && rows[i - 1]!.members === r.members ? rows[i - 1]!.place : i + 1 })
  return { total: rows.length, communities: rows }
}

/** A community's plate on the demo wall, from the loaded frames; null when its head is not there. */
export function demoCommunityInfo(frames: readonly WallFrame[], id: number): (Omit<CommunityAnswer, 'head'> & { head: WallFrame }) | null {
  const c = demoCommunities().list.find((x) => x.id === id)
  const head = c ? headOf(frames, c) : null
  if (!c || !head) return null
  const top = demoCommunityTop(frames)
  const row = top.communities.find((r) => r.id === id)!
  return {
    id, name: c.name, description: c.description, createdAt: '2026-11-20T12:00:00.000Z',
    members: row.members, place: row.place, of: top.total, head, headHandle: null,
  }
}
