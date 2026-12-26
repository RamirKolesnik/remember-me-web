// Public profiles as the API sends them (GET /profiles/:handle, /me/profile),
// and whose a frame of the wall is. The book's pages: useMe, useGuestBook,
// shared/profileBook.ts.
import { fromApi, useWall, type WallFrame } from '~/composables/useWall'
import type { ApiProfile, FrameProfile, MyProfileAnswer } from '~/shared/api'
import { dealOut, type DemoPerson } from '~/shared/demoPeople'

export type { ApiProfile, FrameProfile, MyProfileAnswer }

export type ProfileFrame = WallFrame & { beatAt: number | null }

export function profileFrames(p: ApiProfile): ProfileFrame[] {
  return p.frames.map((f) => ({ ...fromApi(f), beatAt: f.beatAt ? Date.parse(f.beatAt) : null }))
}

let people: ComputedRef<ReadonlyMap<string, DemoPerson>> | null = null
/** The demo wall's people, the visitor with their demo frames among them; nobody on the real one. */
export function useDemoPeople(): ComputedRef<ReadonlyMap<string, DemoPerson>> {
  const api = useApi()
  const me = useMe()
  const { frames } = useWall()
  // One for the tab: a big demo wall takes a moment to deal out.
  return people ??= computed(() => {
    if (api.live) return new Map()
    const p = me.profile.value
    return dealOut(frames.value, p && { handle: p.handle, name: p.name, photoUrl: p.photoUrl, bio: p.bio, frames: me.frames.value })
  })
}

const OWNER_TTL_MS = 60_000
/** Owners looked up, by frame id (null: none), for a minute. */
const owners = new Map<number, { at: number; p: Promise<FrameProfile | null> }>()

/** Whose frame it is: their handle and name (GET /frames/:id/profile); null for a gift still in its box. */
export function useFrameOwner() {
  const api = useApi()
  const demo = useDemoPeople()
  return (f: Pick<WallFrame, 'id' | 'gift'>): Promise<FrameProfile | null> => {
    if (f.gift === 'wrapped') return Promise.resolve(null)
    if (!api.live) {
      const p = [...demo.value.values()].find((x) => x.frames.some((y) => y.id === f.id))
      return Promise.resolve(p ? { handle: p.handle, name: p.name, frames: p.frames.length } : null)
    }
    const hit = owners.get(f.id)
    if (hit && Date.now() - hit.at < OWNER_TTL_MS) return hit.p
    const p = api.frames.profile(f.id).catch(() => null)
    owners.set(f.id, { at: Date.now(), p })
    return p
  }
}
