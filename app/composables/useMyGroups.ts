// The groups round this visitor's own frames, from GET /me/frames: how many
// people settled round each (its members, the frame not counted) and whether
// the frame is itself a member of someone else's group. Filled wherever that
// list is loaded (the wall, My frames); a frame card reads it to offer naming
// a community.
export interface MyGroup { members: number; inGroup: boolean }

const groups = shallowRef<ReadonlyMap<number, MyGroup>>(new Map())

export function useMyGroups() {
  function remember(frames: readonly { id: number; members?: number; inGroup?: boolean }[]) {
    const next = new Map(groups.value)
    for (const f of frames) {
      if (typeof f.members === 'number') next.set(f.id, { members: f.members, inGroup: !!f.inGroup })
    }
    groups.value = next
  }
  return { groups, remember }
}
