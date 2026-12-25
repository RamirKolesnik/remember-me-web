// A profile's pictures: the heartbeat line (one beat per frame), the
// constellation of its frames on the wall, the tag collection and how close
// it gets to the heart. Gifts given are never on it: only their giver sees
// them (the book's Gifts page, 25.12.2026).
import { cellsToHeart, HEART, tagsOf, ZONES, type Milestones, type TagId } from './wall.ts'

/** Where a profile lives: /p/?u=<handle> (a prerendered page, so the link answers 200). */
export function profileLink(origin: string, baseURL: string, handle: string): string {
  const base = `/${baseURL.replace(/^\/+|\/+$/g, '')}/`.replace(/\/+/g, '/')
  return `${origin.replace(/\/+$/, '')}${base}p/?u=${encodeURIComponent(handle)}`
}

export const profileRoute = (handle: string) => ({ path: '/p', query: { u: handle } })

const DAY = 86_400_000

interface Numbered { id: number; number: number | null; x: number; y: number; size: number }

export interface Beat<F extends Numbered = Numbered> {
  /** ms since epoch. */
  t: number
  /** 0…1 along the line, left to right. */
  at: number
  /** Labels of beats close together take turns on two rows. */
  row: 0 | 1
  /** Founder or lucky number: drawn in gold. */
  gold: boolean
  frame: F
}

/**
 * The beats of a profile in time order: its frames, at `beatAt`. The line
 * runs from the first beat to `now`; beats are kept at least `gap` apart so
 * they don't sit on one another.
 */
export function beatsOf<F extends Numbered>(
  frames: readonly (F & { beatAt: number | null })[],
  now: number,
  gold: (f: F) => boolean,
  gap = 0.06,
): Beat<F>[] {
  const raw: Omit<Beat<F>, 'at' | 'row'>[] = frames
    .filter((f) => f.beatAt !== null)
    .map((f) => ({ t: f.beatAt!, gold: gold(f), frame: f }))
    .sort((a, b) => a.t - b.t)
  if (!raw.length) return []
  const start = raw[0]!.t
  const span = Math.max(now - start, DAY)
  // Leave room at the right end for the live dot.
  const max = 0.92
  const out: Beat<F>[] = []
  let prev = -Infinity
  let row: 0 | 1 = 0
  for (const b of raw) {
    let at = Math.min(max, ((b.t - start) / span) * max)
    if (at - prev < gap) {
      at = prev + gap
      row = row === 0 ? 1 : 0
    } else {
      row = 0
    }
    out.push({ ...b, at, row })
    prev = at
  }
  // Pushed past the end: squeeze everything back into 0…max, keeping the order.
  const last = out[out.length - 1]!.at
  if (last > max) for (const b of out) b.at = (b.at / last) * max
  return out
}

/** The heartbeat line in a 1000×160 box: flat at y = 100, a spike per beat. */
export function ecgPaths(beats: readonly Pick<Beat, 'at' | 'gold'>[], width = 1000) {
  const base = 100
  const xOf = (at: number) => 16 + at * (width - 32)
  const spike = (x: number) => {
    const r = (n: number) => Math.round(n * 10) / 10
    return `L${r(x - 14)},${base} L${r(x - 8)},110 L${r(x)},20 L${r(x + 8)},122 L${r(x + 16)},${base}`
  }
  let line = `M0,${base}`
  const gold: string[] = []
  for (const b of beats) {
    const x = xOf(b.at)
    const s = spike(x)
    line += ` ${s}`
    if (b.gold) gold.push(`M${Math.round((x - 14) * 10) / 10},${base} ${s}`)
  }
  line += ` L${width},${base}`
  return { line, gold: gold.join(' ') }
}

/** Cells between a frame and the heart's glow (0: touching it). */
export function cellsFromHeart(f: { x: number; y: number; size: number }): number {
  return cellsToHeart(f.x, f.y, f.size)
}

export interface Constellation {
  /** The square of the wall it shows, in cells. */
  x0: number; y0: number; size: number
  /** Zone squares and the heart inside the view, as % of it. */
  zones: { id: number; left: number; top: number; width: number; height: number }[]
  heart: { left: number; top: number; width: number; height: number }
  /** The frames, as % of the view, in the order given. */
  points: { id: number; left: number; top: number }[]
}

/**
 * A square view of the wall around the heart that holds every frame, with a
 * margin. Never smaller than the Chambers, never larger than the wall.
 */
export function constellationOf(frames: readonly { id: number; x: number; y: number; size: number }[], wall = 1002): Constellation {
  const hc = wall / 2
  let half = 50 + 6
  for (const f of frames) {
    // A fifth of room past the farthest frame, so it and its label sit inside.
    const d = Math.max(Math.abs(f.x + f.size / 2 - hc), Math.abs(f.y + f.size / 2 - hc))
    half = Math.max(half, d * 1.2 + 6)
  }
  half = Math.min(Math.ceil(half), wall / 2)
  const x0 = Math.max(0, Math.min(wall - 2 * half, Math.round(hc - half)))
  const size = 2 * half
  const pct = (v: number) => Math.round(((v - x0) / size) * 10000) / 100
  const box = (min: number, max: number) => ({ left: pct(min), top: pct(min), width: pct(max + 1) - pct(min), height: pct(max + 1) - pct(min) })
  const rect = (x: number, y: number, w: number, h: number) => ({ left: pct(x), top: pct(y), width: pct(x + w) - pct(x), height: pct(y + h) - pct(y) })
  return {
    x0, y0: x0, size,
    zones: [...ZONES].reverse().map((z) => ({ id: z.id, ...box(Math.max(z.min, x0), Math.min(z.max, x0 + size - 1)) })),
    heart: rect(HEART.x, HEART.y, HEART.w, HEART.h),
    points: frames.map((f) => ({ id: f.id, left: pct(f.x + f.size / 2), top: pct(f.y + f.size / 2) })),
  }
}

/**
 * Every tag in the collection's order, with the numbers of the frames that
 * have it. "First wave" counts once the second wave opens (until then every
 * frame has it), as on the cards and the book's seals (shared/tags.ts cardSeals).
 */
export const COLLECTION: readonly TagId[] = ['founder', 'lucky', 'heart-neighbour', 'first-wave', 'first-in-zone', 'last-spot']

export function collectionOf(frames: readonly Numbered[], m: Milestones | null): { id: TagId; label: string; numbers: number[] }[] {
  const LABELS: Record<TagId, string> = {
    'founder': 'Founder', 'lucky': 'Lucky number', 'heart-neighbour': 'Heart neighbour',
    'first-wave': 'First wave', 'first-in-zone': 'First in zone', 'last-spot': 'Last spot',
  }
  return COLLECTION.map((id) => {
    const numbers: number[] = []
    let label = LABELS[id]
    if (id === 'first-wave' && m && m.firstWaveLast === null) return { id, label, numbers }
    for (const f of frames) {
      const t = tagsOf(f, m).find((x) => x.id === id)
      if (!t) continue
      if (f.number !== null) numbers.push(f.number)
      // Lucky numbers have kinds: "Round number", "Straight"…
      if (id === 'lucky' && numbers.length === 1) label = t.label
    }
    return { id, label, numbers }
  })
}
