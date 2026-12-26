import { copyText } from '~/shared/clipboard'

/**
 * A Share chip that copies a link: 'copied' for a moment, or 'shown' when the
 * browser would not copy it, so the page shows the link to take by hand.
 */
export function useCopyLink(link: () => string) {
  const state = ref<'idle' | 'copied' | 'shown'>('idle')
  let timer: ReturnType<typeof setTimeout> | null = null
  async function copy() {
    if (!link()) return
    if (!(await copyText(link()))) {
      state.value = 'shown'
      return
    }
    state.value = 'copied'
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { state.value = 'idle' }, 2500)
  }
  onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
  return { state, copy }
}
