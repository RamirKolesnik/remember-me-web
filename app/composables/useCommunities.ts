import { fromApi, type WallFrame } from '~/composables/useWall'
import type { CommunityAnswer, CommunityTop, CommunityTopRow } from '~/shared/api'
import { demoCommunityInfo, demoCommunityTop } from '~/shared/demo'
import { outlineOf, type Outline } from '~/shared/perimeter'
import { searchCommunities } from '~/shared/community'

export type { CommunityTop, CommunityTopRow }

/** What a community's plate shows: the answer, with the head as a wall frame. */
export type CommunityInfo = Omit<CommunityAnswer, 'head'> & { head: WallFrame }

/** A community on the loaded wall: its outline and box, its picture (its own, else its head's photo) and, without one, its head's face. */
export interface CommunityShape extends Outline {
  id: number
  photoUrl: string | null
  color: string
  ink: string
  initials: string
}

const INFO_TTL_MS = 30_000

const state = {
  info: new Map<number, { at: number; p: Promise<CommunityInfo | null> }>(),
}

/**
 * Communities: the top (from the shared poll, useLive, once a minute while
 * the tab is visible), a community's plate (GET /communities/:id, kept half a
 * minute) and those on the loaded wall as shapes, from their frames: outlines
 * with the pictures the far view covers them with. Demo: the top and the
 * plates are worked out from the demo wall's frames (shared/demo.ts).
 */
export function useCommunities() {
  const api = useApi()
  const { frames, communities: onWall, byId } = useWall()
  const { communities: liveTop } = useLive()
  const top = computed<CommunityTop | null>(() => (api.live ? liveTop.value : demoCommunityTop(frames.value)))

  /** A community's plate; `fresh` skips the half-minute cache (after renaming it). */
  function info(id: number, fresh = false): Promise<CommunityInfo | null> {
    if (!api.live) return Promise.resolve(demoCommunityInfo(frames.value, id))
    const hit = state.info.get(id)
    if (hit && !fresh && Date.now() - hit.at < INFO_TTL_MS) return hit.p
    const p = api.community(id)
      .then((c) => ({ ...c, head: fromApi(c.head) }))
      .catch(() => null)
    state.info.set(id, { at: Date.now(), p })
    return p
  }

  // Outlines of the communities on the wall, from the frames that carry them.
  const outlines = computed(() => {
    const cells = new Map<number, WallFrame[]>()
    for (const f of frames.value) {
      if (!f.community) continue
      const list = cells.get(f.community)
      if (list) list.push(f)
      else cells.set(f.community, [f])
    }
    const out: (Outline & { id: number; first: WallFrame })[] = []
    for (const [id, list] of cells) {
      const o = outlineOf(list)
      if (o) out.push({ id, first: list[0]!, ...o })
    }
    return out
  })
  const shapes = computed<CommunityShape[]>(() => {
    const known = new Map(onWall.value.map((c) => [c.id, c]))
    return outlines.value.map(({ first, ...o }) => {
      const c = known.get(o.id)
      // One named since the wall loaded is not on its list yet: its first frame stands in for the head.
      const head = (c && byId(c.head)) ?? first
      return { ...o, photoUrl: c?.photoUrl ?? head.photoUrl, color: head.color, ink: head.ink, initials: head.initials }
    })
  })

  /** Communities by name, wherever they stand (GET /communities?q); demo: from its top. Null if the API failed. */
  function search(q: string, limit = 5): Promise<CommunityTopRow[] | null> {
    if (!api.live) return Promise.resolve(searchCommunities(top.value?.communities ?? [], q, limit))
    return api.searchCommunities(q, limit).then((r) => r.communities).catch(() => null)
  }

  /** The frames of a community on the loaded wall. */
  const membersOf = (id: number) => frames.value.filter((f) => f.community === id)

  return { top, info, search, shapes, membersOf }
}
