import type { ApiFrameCard } from '~/shared/api'
import { withDetail } from '~/shared/frames'
import type { WallFrame } from '~/composables/useWall'

// Cards asked for in this tab, by frame id: a frame never changes its note.
const cards = new Map<number, Promise<ApiFrameCard | null>>()

/**
 * The frame a card shows, whole: a frame loaded light with the wall (no note,
 * see GET /wall/cells) is shown at once and gets its note from GET /frames/:id
 * a moment later. Whole frames and demo frames are shown as they are.
 */
export function useFrameDetail(frame: () => WallFrame) {
  const api = useApi()
  const detail = shallowRef<WallFrame | null>(null)

  watch(frame, async (f) => {
    detail.value = null
    if (!f.light || !api.live) return
    let card = cards.get(f.id)
    if (!card) {
      card = api.frames.byId(f.id).catch(() => {
        // Not kept: the next open tries again.
        cards.delete(f.id)
        return null
      })
      cards.set(f.id, card)
    }
    const c = await card
    if (c && frame() === f) detail.value = withDetail(f, c)
  }, { immediate: true })

  return computed(() => detail.value ?? frame())
}
