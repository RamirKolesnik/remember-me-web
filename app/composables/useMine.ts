import { readMine } from '~/shared/mine'

/**
 * The frames this visitor bought (the wall marks them "You"): remembered in
 * the browser (shared/mine.ts), plus the frames of their owner key from any
 * device that used the key (useMe, which the profile shares). A frame bought
 * in another tab of this browser becomes "You" here too. `heads`: the
 * communities their frames head (from the owner key).
 */
export function useMine() {
  const me = useMe()
  const mine = ref<number[]>([])
  const heads = computed(() => me.communities.value.map((c) => c.id))

  function add(ids: readonly number[]) {
    const fresh = ids.filter((id) => !mine.value.includes(id))
    if (fresh.length) mine.value = [...new Set([...mine.value, ...fresh])]
  }
  watch(me.frames, (list) => add(list.map((f) => f.id)))

  function onStorage(e: StorageEvent) {
    if (e.key === 'rm.mine') mine.value = [...new Set([...mine.value, ...readMine()])]
  }

  onMounted(() => {
    mine.value = readMine()
    add(me.frames.value.map((f) => f.id))
    void me.load()
    window.addEventListener('storage', onStorage)
  })
  onBeforeUnmount(() => window.removeEventListener('storage', onStorage))

  return { mine, heads, add }
}
