// The profile's Communities (components/ProfileCommunities.vue, the owner's
// idea, 27.12.2026): every group the visitor's frames are part of, as rows.
// What waits for a name comes first, then the communities they lead, the ones
// they settled in, and last the groups still growing round their frames. Each
// is known by its head's frame: one frame heads one group.

import { foundable, growing } from './found.ts'

/** `name`: enough people, no name yet; `lead`: their own, named; `in`: somebody else's; `grow`: not enough people yet. */
export type GroupKind = 'name' | 'lead' | 'in' | 'grow'

export interface GroupRow {
  kind: GroupKind
  /** The head's frame. */
  head: number
  /** The community's id once it has a name. */
  id: number | null
  /** Its name; '' until it has one. */
  name: string
  about: string
  /** Its picture; null: the head's photo stands in for it. */
  photoUrl: string | null
  /** Everyone in it, the head counted. */
  members: number
  /** The visitor's frames in it, the head left out. */
  mine: number[]
}

interface Own { id: number; members: number; inGroup: boolean }
interface Named { id: number; headFrameId: number; name: string; description: string; photoUrl: string | null; members: number }
interface Joined { id: number | null; name: string | null; description: string; photoUrl: string | null; members: number; head: { id: number }; frameIds: number[] }

export const GROUP_KINDS: readonly GroupKind[] = ['name', 'lead', 'in', 'grow']

export function groupRows(frames: readonly Own[], named: readonly Named[], joined: readonly Joined[]): GroupRow[] {
  const own = (kind: GroupKind) => (f: Own): GroupRow => ({ kind, head: f.id, id: null, name: '', about: '', photoUrl: null, members: f.members + 1, mine: [] })
  const bySize = (a: GroupRow, b: GroupRow) => b.members - a.members || a.head - b.head
  return [
    ...foundable(frames, named).map(own('name')),
    ...named.map((c): GroupRow => ({ kind: 'lead', head: c.headFrameId, id: c.id, name: c.name, about: c.description, photoUrl: c.photoUrl, members: c.members, mine: [] })).sort(bySize),
    ...joined.map((g): GroupRow => ({ kind: 'in', head: g.head.id, id: g.id, name: g.name ?? '', about: g.description, photoUrl: g.photoUrl, members: g.members, mine: g.frameIds })).sort(bySize),
    ...growing(frames, named).map(own('grow')),
  ]
}

/** The group a frame of theirs is in or heads; null when nobody has settled by it. */
export const groupWith = (rows: readonly GroupRow[], frame: number): GroupRow | null =>
  rows.find((r) => r.head === frame) ?? rows.find((r) => r.mine.includes(frame)) ?? null
