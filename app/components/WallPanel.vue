<script setup lang="ts">
import { DISSOLVE_BLOCK, DISSOLVE_FRAME_MS, DISSOLVE_FRAMES, dissolveCut, dissolveRanks } from '~/shared/dissolve'

// The one panel over the wall: Live · Countries · Communities · Prices.
// A side panel on wide screens, a sheet from the bottom on phones. Only one
// is open at a time; its contents stay mounted while it is closed, so the
// live feed keeps listening.
export type PanelTab = 'live' | 'countries' | 'communities' | 'prices'

// Two roots (the phone's scrim and the panel): the page's class goes on the panel.
defineOptions({ inheritAttrs: false })

const props = defineProps<{ tab: PanelTab | null; mobile: boolean }>()
const emit = defineEmits<{ 'update:tab': [tab: PanelTab | null] }>()

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'countries', label: 'Countries' },
  { id: 'communities', label: 'Communities' },
  { id: 'prices', label: 'Prices' },
]
const label = computed(() => TABS.find((t) => t.id === props.tab)?.label ?? 'The wall')

// Switching tabs: the old tab's red breaks up into 4px blocks while the new
// one fills in with them (shared/dissolve.ts). Each of the two tabs gets a
// canvas under its label for the few frames; with Effects off (rm-calm on
// <html>) or reduced motion the switch is instant, as before.
const fade = ref<{ from: PanelTab; to: PanelTab; half: boolean } | null>(null)
const tabEls = new Map<PanelTab, HTMLButtonElement>()
const pxEls = new Map<PanelTab, HTMLCanvasElement>()
const ranks = new Map<number, number[]>()
let timer: ReturnType<typeof setTimeout> | undefined

function calm() {
  return document.documentElement.classList.contains('rm-calm')
    || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
function stopFade() {
  clearTimeout(timer)
  fade.value = null
}
/** One frame on one tab: the blocks it holds after `frame` of the switch. */
function paint(id: PanelTab, frame: number, incoming: boolean) {
  const tab = tabEls.get(id)
  const cv = pxEls.get(id)
  const ctx = cv?.getContext('2d')
  if (!tab || !cv || !ctx) return
  const w = tab.clientWidth
  const h = tab.clientHeight
  const dpr = window.devicePixelRatio || 1
  cv.width = Math.round(w * dpr)
  cv.height = Math.round(h * dpr)
  const cols = Math.ceil(w / DISSOLVE_BLOCK)
  const rows = Math.ceil(h / DISSOLVE_BLOCK)
  const n = cols * rows
  let rank = ranks.get(n)
  if (!rank) ranks.set(n, (rank = dissolveRanks(n)))
  const cut = dissolveCut(n, frame)
  const edge = (i: number) => Math.round(i * DISSOLVE_BLOCK * dpr)
  ctx.fillStyle = getComputedStyle(tab).getPropertyValue('--accent').trim() || '#CF312A'
  for (let i = 0; i < n; i++) {
    if ((rank[i]! < cut) !== incoming) continue
    const x = i % cols
    const y = (i - x) / cols
    ctx.fillRect(edge(x), edge(y), edge(x + 1) - edge(x), edge(y + 1) - edge(y))
  }
}

watch(() => props.tab, (to, from) => {
  stopFade()
  if (!to || !from || to === from || calm()) return
  fade.value = { from, to, half: false }
  let frame = 0
  const step = () => {
    frame++
    if (frame >= DISSOLVE_FRAMES) return stopFade()
    if (fade.value && frame * 2 >= DISSOLVE_FRAMES) fade.value.half = true
    paint(from, frame, false)
    paint(to, frame, true)
    timer = setTimeout(step, DISSOLVE_FRAME_MS)
  }
  // The canvases are in the DOM after this tick; drawn before the browser paints.
  nextTick(step)
})
onBeforeUnmount(() => clearTimeout(timer))

/** The tab's look during a switch: red only from its canvas; the label turns over halfway. */
function fadeClass(id: PanelTab) {
  const f = fade.value
  if (!f || (id !== f.from && id !== f.to)) return null
  return { 'wp__tab--fade': true, 'wp__tab--on': (id === f.from) !== f.half }
}
</script>

<template>
  <div v-if="mobile && tab" class="wp-scrim" aria-hidden="true" @click="emit('update:tab', null)" />
  <section v-show="tab" v-bind="$attrs" class="wp" :class="mobile ? 'sheet wp--sheet' : 'surface wp--side'" :aria-label="label">
    <span v-if="mobile" class="sheet__grip" aria-hidden="true" />
    <div class="wp__head">
      <div class="seg wp__tabs" role="tablist" aria-label="The wall">
        <button
          v-for="t in TABS"
          :key="t.id"
          type="button"
          role="tab"
          :ref="(el) => el ? tabEls.set(t.id, el as HTMLButtonElement) : tabEls.delete(t.id)"
          class="seg__tab"
          :class="fadeClass(t.id)"
          :aria-selected="tab === t.id"
          @click="emit('update:tab', t.id)"
        >
          <canvas
            v-if="fade && (fade.from === t.id || fade.to === t.id)"
            :ref="(el) => el ? pxEls.set(t.id, el as HTMLCanvasElement) : pxEls.delete(t.id)"
            class="wp__px"
            aria-hidden="true"
          />{{ t.label }}
        </button>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" @click="emit('update:tab', null)">
        <UiIcon icon="close" />
      </button>
    </div>
    <div class="wp__body">
      <div v-show="tab === 'live'"><slot name="live" /></div>
      <div v-show="tab === 'countries'"><slot name="countries" /></div>
      <div v-show="tab === 'communities'"><slot name="communities" /></div>
      <div v-show="tab === 'prices'"><slot name="prices" /></div>
    </div>
  </section>
</template>

<style scoped>
.wp { display: flex; flex-direction: column; min-height: 0; }
.wp--side {
  width: 360px;
  max-height: 100%;
  padding: var(--s-3);
  gap: var(--s-3);
}
.wp--sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-sheet);
  max-height: 78dvh;
  gap: var(--s-3);
}
.wp-scrim { position: fixed; inset: 0; z-index: var(--z-overlay); background: rgba(11, 7, 9, 0.45); }
.wp__head { display: flex; align-items: center; gap: var(--s-2); }
.wp__tabs { flex: 1; min-width: 0; }
/* The dissolve (see the script): the two tabs' red comes from their canvas. */
.wp__tabs .seg__tab.wp__tab--fade { background: transparent; color: var(--muted); font-weight: 400; }
.wp__tabs .seg__tab.wp__tab--fade.wp__tab--on { color: #fff; font-weight: 600; }
.wp__px { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; pointer-events: none; image-rendering: pixelated; }
.wp__body { min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: 0 2px; }
/* The boards were widgets of their own: inside the panel they take its width. */
.wp__body :deep(.feed), .wp__body :deep(.cty), .wp__body :deep(.stats) { width: auto; }
@media (max-width: 380px) {
  .wp__tabs .seg__tab { font-size: var(--fs-sm); padding: 0 4px; }
}
</style>
