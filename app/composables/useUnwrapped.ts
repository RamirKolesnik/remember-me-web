import type { Ref } from 'vue'
import { fromApi, type WallFrame } from '~/composables/useWall'

/**
 * Gifts opened while the wall is open: the chest turns into the recipient's
 * frame (and an open gift card into their frame card) without a reload. They
 * come with the shared poll (useLive); its first answer covers the last day,
 * so a gift opened while the wall was loading is caught once it is ready.
 */
export function useUnwrapped(selected: Ref<WallFrame | null>) {
  const { status, updateFrames } = useWall()
  const { unwrapped } = useLive()
  watch([status, unwrapped], ([st, list]) => {
    if (st !== 'ready' || !list.length) return
    const changed = updateFrames(list.map(fromApi))
    const sel = selected.value
    if (sel) selected.value = changed.find((f) => f.id === sel.id) ?? sel
  }, { immediate: true })
}
