import { fromApi, type WallFrame } from '~/composables/useWall'
import type { CommunityAnswer, CommunityTop, CommunityTopRow } from '~/shared/api'
import { outlineOf, type Outline } from '~/shared/perimeter'

export type { CommunityTop, CommunityTopRow }

/** What a community's plate shows: the answer, with the head as a wall frame. */
export type CommunityInfo = Omit<CommunityAnswer, 'head'> & { head: WallFrame }

/** A community on the loaded wall: its outline and box. */
export interface CommunityShape extends Outline { id: number }

const INFO_TTL_MS = 30_000

const state = {
  info: new Map<number, { at: number; p: Promise<CommunityInfo | null> }>(),
}

/**
 * Communities: the top (from the shared poll, useLive, once a minute while
 * the tab is visible), a community's plate (GET /communities/:id, kept half a
 * minute) and the outlines of those on the loaded wall, from their frames.
 * The demo wall has none.
 */
export function useCommunities() {
  const api = useApi()
  const { frames } = useWall()
  const { communities: top } = useLive()

  /** A community's plate; `fresh` skips the half-minute cache (after renaming it). */
  function info(id: number, fresh = false): Promise<CommunityInfo | null> {
    if (!api.live) return Promise.resolve(null)
    const hit = state.info.get(id)
    if (hit && !fresh && Date.now() - hit.at < INFO_TTL_MS) return hit.p
    const p = api.community(id)
      .then((c) => ({ ...c, head: fromApi(c.head) }))
      .catch(() => null)
    state.info.set(id, { at: Date.now(), p })
    return p
  }

  // Outlines of the communities on the wall, from the frames that carry them.
  const shapes = computed<CommunityShape[]>(() => {
    const cells = new Map<number, { x: number; y: number }[]>()
    for (const f of frames.value) {
      if (!f.community) continue
      const list = cells.get(f.community)
      if (list) list.push({ x: f.x, y: f.y })
      else cells.set(f.community, [{ x: f.x, y: f.y }])
    }
    const out: CommunityShape[] = []
    for (const [id, list] of cells) {
      const o = outlineOf(list)
      if (o) out.push({ id, ...o })
    }
    return out
  })

  /** The frames of a community on the loaded wall. */
  const membersOf = (id: number) => frames.value.filter((f) => f.community === id)

  return { top, info, shapes, membersOf }
}
