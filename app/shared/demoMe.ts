// The profile on the demo site (no API, composables/useMe.ts): the frames and
// gifts of this tab's demo purchases (shared/demoBuys.ts) and the profile
// made from the first of them, kept in this tab's sessionStorage. "Try it
// with sample frames" borrows a few frames of the demo wall (a founder with a
// lucky number, one by the heart, an early one, a later one with a photo), a
// wrapped gift and two opened ones, so the whole profile can be seen without
// buying anything.

import type { WallFrame } from '../composables/useWall.ts'
import { GIFT_NAME } from './gifts.ts'
import { isFounder, isHeartNeighbour, luckyKind, type ZoneId } from './wall.ts'

const SAMPLE = 'rm.demo.sample'
const PROFILE = 'rm.demo.profile'
const DAY = 86_400_000

export interface DemoSample {
  /** Oldest first; beatAt: when each became "yours", ms. */
  frames: (WallFrame & { beatAt: number })[]
  gifts: WallFrame[]
  opened: { zone: ZoneId; openedAt: number }[]
}

/**
 * The sample: frames of the demo wall that carry seals, a wrapped gift, two
 * opened ones. `more`: ids that join the frames (the head of a group that can
 * be named and a member of a community, demoSampleIds).
 */
export function sampleOf(wall: readonly WallFrame[], now: number, more: readonly number[] = []): DemoSample {
  const taken = new Set<number>()
  const pick = (ok: (f: WallFrame) => boolean) => {
    const f = wall.find((w) => w.size === 1 && !w.gift && w.number !== null && !taken.has(w.id) && ok(w)) ?? null
    if (f) taken.add(f.id)
    return f
  }
  const chosen = [
    pick((f) => isFounder(f.number) && luckyKind(f.number) !== null),
    pick((f) => isHeartNeighbour(f.x, f.y, f.size)),
    pick((f) => isFounder(f.number)),
    pick((f) => !isFounder(f.number) && !!f.photoUrl),
  ].filter((f): f is WallFrame => f !== null)
  const ages = [18, 16, 7, 2]
  const frames = chosen.map((f, i) => ({ ...f, beatAt: now - ages[i]! * DAY }))
  more.forEach((id, i) => {
    const f = wall.find((w) => w.id === id && !taken.has(w.id))
    if (f) frames.push({ ...f, beatAt: now - (12 - 3 * i) * DAY })
  })
  frames.sort((a, b) => a.beatAt - b.beatAt)
  let id = 0, number = 0
  for (const f of wall) {
    if (f.id > id) id = f.id
    if ((f.number ?? 0) > number) number = f.number!
  }
  const gift: WallFrame = {
    id: id + 1, number: number + 1, x: 300, y: 700, size: 1, name: GIFT_NAME, note: '', color: '#A04A34', ink: '#FFFFFF',
    initials: '', placedAt: '', liveAt: now - 4 * DAY, photoUrl: null, country: null, gift: 'wrapped', community: null,
  }
  return { frames, gifts: [gift], opened: [{ zone: 3, openedAt: now - 5 * DAY }, { zone: 2, openedAt: now - 13 * DAY }] }
}

function read<T>(key: string, ok: (v: unknown) => v is T): T | null {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return ok(v) ? v : null
  } catch {
    return null
  }
}

function write(key: string, v: unknown): void {
  try {
    if (v === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, JSON.stringify(v))
  } catch { /* full or blocked: it lasts until the page reloads */ }
}

const isSample = (v: unknown): v is DemoSample =>
  !!v && typeof v === 'object' && Array.isArray((v as DemoSample).frames) && Array.isArray((v as DemoSample).gifts) && Array.isArray((v as DemoSample).opened)

export const readSample = () => read(SAMPLE, isSample)
export const writeSample = (s: DemoSample | null) => write(SAMPLE, s)

/** The demo profile as last saved in this tab. */
export interface DemoProfile {
  handle: string
  name: string
  bio: string
  photoUrl: string | null
  photoFrameId: number | null
  ownPhoto: boolean
}

const isProfile = (v: unknown): v is DemoProfile =>
  !!v && typeof v === 'object' && typeof (v as DemoProfile).handle === 'string' && typeof (v as DemoProfile).name === 'string'

export const readDemoProfile = () => read(PROFILE, isProfile)
export const writeDemoProfile = (p: DemoProfile | null) => write(PROFILE, p)
