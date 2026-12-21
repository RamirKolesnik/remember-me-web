<script setup lang="ts">
import { MAGNIFIER, paintStrap, spritePaths, STRAP_SHADOW, strapLayout, strapSlot, type StrapLayout } from '~/canvas/folio'

// The search in the wall's header (21.12.2026): a leather strap with metal
// tips and a slot for the words, the purchase book's leather (canvas/folio.ts).
// It opens Find and steps aside while Find is open: Find's tab takes its place.
defineProps<{ away?: boolean }>()
const emit = defineEmits<{ open: [] }>()

const el = ref<HTMLButtonElement | null>(null)
const art = ref<HTMLCanvasElement | null>(null)
const lay = ref<StrapLayout>({ k: 3, w: 133, h: 15 })
const mag = spritePaths(MAGNIFIER, { a: '#A08A96', d: '#56434C', b: '#3A2830', g: '#E8DCE0', h: '#86707B' })

const boxStyle = computed(() => ({ '--p': `${lay.value.k}px`, height: `${lay.value.h * lay.value.k}px` }))
const artStyle = computed(() => {
  const { k, w, h } = lay.value
  return { width: `${(w + 2 + STRAP_SHADOW.x) * k}px`, height: `${(h + 2 + STRAP_SHADOW.y) * k}px` }
})
const slotStyle = computed(() => {
  const { k, w, h } = lay.value
  const s = strapSlot(w, h)
  return { left: `${s.x0 * k}px`, width: `${(s.x1 - s.x0) * k}px`, top: `${s.y0 * k}px`, height: `${(s.y1 - s.y0) * k}px` }
})

function paint() {
  const ctx = art.value?.getContext('2d')
  if (ctx) paintStrap(ctx, lay.value.w, lay.value.h)
}
function fit() {
  if (!el.value) return
  const next = strapLayout(el.value.clientWidth, window.devicePixelRatio || 1)
  const { k, w, h } = lay.value
  if (next.k === k && next.w === w && next.h === h && art.value?.dataset.painted) return
  lay.value = next
  // New canvas sizes clear it: paint after they land.
  nextTick(() => {
    paint()
    if (art.value) art.value.dataset.painted = '1'
  })
}
let ro: ResizeObserver | null = null
onMounted(() => {
  fit()
  ro = new ResizeObserver(fit)
  if (el.value) ro.observe(el.value)
  window.addEventListener('resize', fit)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('resize', fit)
})
</script>

<template>
  <button
    ref="el"
    type="button"
    class="strap"
    :class="{ 'strap--away': away }"
    :style="boxStyle"
    aria-haspopup="dialog"
    aria-label="Find a heartbeat, country, tag or community"
    @click="emit('open')"
  >
    <canvas ref="art" class="strap__art" :width="lay.w + 2 + STRAP_SHADOW.x" :height="lay.h + 2 + STRAP_SHADOW.y" :style="artStyle" aria-hidden="true" />
    <span class="strap__slot" :style="slotStyle">
      <svg class="strap__mag" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path v-for="p in mag" :key="p.fill" :d="p.d" :fill="p.fill" />
      </svg>
      <span class="strap__text">Find a heartbeat, country, tag…</span>
    </span>
  </button>
</template>

<style scoped>
.strap {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #B3A3A7;
  font-family: 'Pixelify Sans', var(--font);
  font-size: 15px;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: opacity 0.14s var(--ease);
}
.strap__art {
  position: absolute;
  left: calc(-1 * var(--p));
  top: calc(-1 * var(--p));
  image-rendering: pixelated;
  pointer-events: none;
}
.strap__slot { position: absolute; display: flex; align-items: center; gap: 9px; min-width: 0; }
.strap__mag { flex: none; }
.strap__text { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; }
.strap:hover .strap__art, .strap:focus-visible .strap__art { filter: brightness(1.2); }
.strap:hover { color: #E3D3D7; }
.strap:focus-visible { color: #FFFFFF; }
.strap:active { transform: translateY(var(--p)); }
/* Find is open: its tab stands where the strap was. */
.strap--away { opacity: 0; pointer-events: none; }
:global(.rm-calm) .strap { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .strap { transition: none; }
}
</style>
