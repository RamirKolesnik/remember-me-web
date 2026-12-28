// Groups and communities on the demo site (no API), by the API's own rules
// (migration 014): whoever buys next to a frame settles in its group when the
// cell touches it, and the group's head may name it once it is big enough.
// What this tab bought and named is kept in its sessionStorage; the groups the
// demo wall comes with are in demo.ts.

import type { WallFrame } from '../composables/useWall.ts'
import type { MyCommunity } from './api.ts'
import { touches } from './community.ts'

const KEY = 'rm.demo.groups'

/** A community of the demo wall: seeded with it, or named in this tab. */
export interface DemoCommunity {
  id: number
  name: string
  description: string
  /** Its own picture; null: the head's photo. */
  photo: string | null
  /** Its head's cell. */
  head: { x: number; y: number }
}

/** What this tab added: who settled round whom (frame id → the group's head), and the communities named. */
export interface DemoGroups {
  roots: [number, number][]
  named: DemoCommunity[]
}

export function parseDemoGroups(raw: string | null): DemoGroups {
  try {
    const v = JSON.parse(raw ?? 'null') as DemoGroups | null
    if (v && Array.isArray(v.roots) && Array.isArray(v.named)) return v
  } catch { /* not ours */ }
  return { roots: [], named: [] }
}

export function readDemoGroups(): DemoGroups {
  try {
    return parseDemoGroups(sessionStorage.getItem(KEY))
  } catch {
    return { roots: [], named: [] }
  }
}

export function writeDemoGroups(g: DemoGroups): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(g))
  } catch { /* full or blocked: it lasts until the page reloads */ }
}

/** Every frame's group on the demo wall: frame id → the head's id. */
export type Roots = ReadonlyMap<number, number>

/**
 * The group a new frame settles in, bought next to `source`: that frame's own
 * group, if the cell touches the head or a member. Null: it stays by itself.
 */
export function groupOf(cell: { x: number; y: number }, source: number, roots: Roots, frameAt: (x: number, y: number) => { id: number } | null): number | null {
  const root = roots.get(source) ?? source
  const joined = touches(cell.x, cell.y, (x, y) => {
    const f = frameAt(x, y)
    return !!f && (f.id === root || roots.get(f.id) === root)
  })
  return joined ? root : null
}

/** A group round somebody else's frame that some of `mine` settled in. */
export interface DemoGroup {
  id: number | null
  name: string | null
  description: string
  photoUrl: string | null
  /** The head counted. */
  members: number
  head: WallFrame
  headHandle: null
  frameIds: number[]
}

/** The visitor's side of the demo wall's groups: how many settled round each frame of theirs, the communities they head, the groups they are in. */
export function demoMine(mine: readonly WallFrame[], wall: readonly WallFrame[], roots: Roots, list: readonly DemoCommunity[]) {
  const size = new Map<number, number>()
  for (const root of roots.values()) size.set(root, (size.get(root) ?? 0) + 1)
  const own = new Set(mine.map((f) => f.id))
  const named = (head: WallFrame) => list.find((c) => c.id === head.community && c.head.x === head.x && c.head.y === head.y) ?? null
  const byId = new Map(wall.map((f) => [f.id, f]))

  const communities: MyCommunity[] = []
  const groups = new Map<number, DemoGroup>()
  for (const f of mine) {
    const now = byId.get(f.id) ?? f
    const c = named(now)
    if (c) {
      communities.push({
        id: c.id, headFrameId: f.id, name: c.name, description: c.description,
        photoUrl: c.photo ?? now.photoUrl, ownPhoto: !!c.photo, members: 1 + (size.get(f.id) ?? 0),
      })
    }
    const root = roots.get(f.id)
    const head = root === undefined || own.has(root) ? null : byId.get(root)
    if (!head) continue
    const g = groups.get(head.id)
    if (g) {
      g.frameIds.push(f.id)
      continue
    }
    const of = named(head)
    groups.set(head.id, {
      id: of?.id ?? null, name: of?.name ?? null, description: of?.description ?? '',
      photoUrl: of?.photo ?? head.photoUrl, members: 1 + (size.get(head.id) ?? 0),
      head, headHandle: null, frameIds: [f.id],
    })
  }
  return {
    members: (id: number) => size.get(id) ?? 0,
    inGroup: (id: number) => roots.has(id),
    communities,
    groups: [...groups.values()],
  }
}
