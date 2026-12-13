import { readMine } from '~/shared/mine'

/**
 * The frames this visitor bought (the wall marks them "You"): remembered in
 * the browser (shared/mine.ts), plus the frames of their owner key from any
 * device that used the key. A frame bought in another tab of this browser
 * becomes "You" here too. `heads`: the communities their frames head (from
 * the owner key).
 */
export function useMine() {
  const api = useApi()
  const mine = ref<number[]>([])
  const heads = ref<number[]>([])
  const { remember: rememberGroups } = useMyGroups()

  function add(ids: readonly number[]) {
    const fresh = ids.filter((id) => !mine.value.includes(id))
    if (fresh.length) mine.value = [...new Set([...mine.value, ...fresh])]
  }

  async function loadOwned() {
    if (!api.live || !api.hasOwnerKey()) return
    try {
      const res = await api.me.frames()
      rememberGroups(res.frames)
      add(res.frames.map((f) => f.id))
      heads.value = (res.communities ?? []).map((c) => c.id)
    } catch { /* the browser's own list still works */ }
  }

  function onStorage(e: StorageEvent) {
    if (e.key === 'rm.mine') mine.value = [...new Set([...mine.value, ...readMine()])]
  }

  onMounted(() => {
    mine.value = readMine()
    loadOwned()
    window.addEventListener('storage', onStorage)
  })
  onBeforeUnmount(() => window.removeEventListener('storage', onStorage))

  return { mine, heads, add }
}
