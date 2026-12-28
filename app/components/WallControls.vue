<script setup lang="ts">
import {
  ASK, BELT, GEAR, LEVER_COLORS, LEVER_OFF, LEVER_ON, PANEL, PEWTER, paintBelt, paintCover, paintFolioPages, panelGeo, panelLayout,
  roundBoss, SOUND_OFF, SOUND_ON, spritePaths,
} from '~/canvas/folio'
import { guideLink } from '~/shared/guide'

// The corner (21.12.2026): a short leather belt with three pewter bosses, the
// way to the guide (28.12.2026), the heart's sound and the wall's settings. The settings open as a small folio
// over the belt, Zones and Effects as levers; a click anywhere else or Esc
// (pages/index.vue) closes it. Zoom is the wheel, pinch or keyboard; the way
// back to the heart is the logo (09.12.2026: the zoom, heart and minimap
// buttons were removed). The art pixel is the panel's (canvas/folio.ts).
const props = defineProps<{ mobile: boolean; zones: boolean; effects: boolean; sound: boolean; open: boolean }>()
const emit = defineEmits<{ zones: []; effects: []; sound: []; 'update:open': [open: boolean] }>()

const k = ref(4)
function measure() {
  k.value = panelLayout(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, props.mobile).k
}
const px = (art: number) => `${art * k.value}px`

const rows = computed(() => [
  { id: 'zones' as const, label: 'Zones', hint: 'Colour the rings by price', on: props.zones },
  { id: 'effects' as const, label: 'Effects', hint: 'Heartbeat, glow, pulses', on: props.effects },
])
function flip(id: 'zones' | 'effects') {
  if (id === 'zones') emit('zones')
  else emit('effects')
}

const sprites = {
  soundOn: spritePaths(roundBoss(SOUND_ON), PEWTER),
  soundOff: spritePaths(roundBoss(SOUND_OFF), PEWTER),
  gear: spritePaths(roundBoss(GEAR), PEWTER),
  ask: spritePaths(roundBoss(ASK), PEWTER),
  on: spritePaths(LEVER_ON, LEVER_COLORS),
  off: spritePaths(LEVER_OFF, LEVER_COLORS),
}

// ---- the belt ----
const rootStyle = computed(() => ({ '--p': `${k.value}px`, width: px(BELT.w), height: px(BELT.h + 3) }))
const beltStyle = computed(() => ({ left: px(-1), top: px(-1), width: px(BELT.w + 5), height: px(BELT.h + 6) }))
const bossStyle = (i: number) => ({ left: px(BELT.bosses[i]!), top: px(-BELT.up), width: px(13), height: px(14) })

// ---- the settings: a folio as tall as its rows, always laid out so it opens at its size ----
const SW = computed(() => (props.mobile ? 100 : 80))
const HS = ref(40)
const geo = computed(() => panelGeo(SW.value, HS.value))
const setStyle = computed(() => ({ width: px(SW.value), height: px(HS.value) }))
const artStyle = computed(() => ({ left: px(-1), top: px(-1), width: px(geo.value.cw), height: px(geo.value.ch) }))
const wordsStyle = computed(() => ({ left: px(PANEL.side), top: px(PANEL.top), width: px(SW.value - 2 * PANEL.side) }))

const root = ref<HTMLElement | null>(null)
const beltEl = ref<HTMLCanvasElement | null>(null)
const coverEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
const wordsEl = ref<HTMLElement | null>(null)
function paintSettings() {
  const c = coverEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  if (c) paintCover(c, geo.value)
  if (p) paintFolioPages(p, geo.value)
}
watch(geo, () => nextTick(paintSettings))

let ro: ResizeObserver | null = null
function onResized() {
  const el = wordsEl.value
  if (el) HS.value = PANEL.top + Math.ceil(el.offsetHeight / k.value - 1e-6) + PANEL.bottom
}
watch(k, () => nextTick(onResized))

function onDoc(e: PointerEvent) {
  if (props.open && root.value && !root.value.contains(e.target as Node)) emit('update:open', false)
}
watch(() => props.mobile, measure)
onMounted(() => {
  measure()
  const b = beltEl.value?.getContext('2d')
  if (b) paintBelt(b, BELT.w, BELT.h)
  ro = new ResizeObserver(onResized)
  if (wordsEl.value) ro.observe(wordsEl.value)
  nextTick(paintSettings)
  window.addEventListener('resize', measure)
  document.addEventListener('pointerdown', onDoc)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('resize', measure)
  document.removeEventListener('pointerdown', onDoc)
})
</script>

<template>
  <div ref="root" class="belt" :style="rootStyle">
    <div class="belt__set" :class="{ 'belt__set--open': open }" :style="setStyle" role="group" aria-label="Wall settings">
      <canvas ref="coverEl" class="belt__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />
      <canvas ref="pagesEl" class="belt__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />
      <div ref="wordsEl" class="belt__words" :style="wordsStyle">
        <button
          v-for="r in rows"
          :key="r.id"
          type="button"
          role="switch"
          class="belt__row"
          :aria-checked="r.on"
          @click="flip(r.id)"
        >
          <span class="belt__text"><b>{{ r.label }}</b><small>{{ r.hint }}</small></span>
          <svg class="belt__lever" :width="12 * k" :height="6 * k" viewBox="0 0 12 6" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
            <path v-for="p in (r.on ? sprites.on : sprites.off)" :key="p.fill" :d="p.d" :fill="p.fill" />
          </svg>
        </button>
      </div>
    </div>

    <canvas ref="beltEl" class="belt__art" :width="BELT.w + 5" :height="BELT.h + 6" :style="beltStyle" aria-hidden="true" />
    <NuxtLink :to="guideLink()" class="belt__boss" :style="bossStyle(0)" aria-label="The guide and the rules" title="How it works, the rules">
      <svg viewBox="0 0 13 14" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path v-for="p in sprites.ask" :key="p.fill" :d="p.d" :fill="p.fill" />
      </svg>
    </NuxtLink>
    <button
      type="button"
      class="belt__boss"
      :style="bossStyle(1)"
      :aria-pressed="sound"
      :aria-label="sound ? 'Mute the heart' : 'Hear the heart'"
      :title="sound ? 'Mute the heart' : 'Hear the heart beat'"
      @click="emit('sound')"
    >
      <svg viewBox="0 0 13 14" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path v-for="p in (sound ? sprites.soundOn : sprites.soundOff)" :key="p.fill" :d="p.d" :fill="p.fill" />
      </svg>
    </button>
    <button
      type="button"
      class="belt__boss"
      :class="{ 'belt__boss--down': open }"
      :style="bossStyle(2)"
      aria-label="Wall settings"
      title="Zones, effects"
      :aria-expanded="open"
      @click="emit('update:open', !open)"
    >
      <svg viewBox="0 0 13 14" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path v-for="p in sprites.gear" :key="p.fill" :d="p.d" :fill="p.fill" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
/* Measured in art pixels: --p is one of them in CSS px. */
.belt { position: relative; }
.belt__art { position: absolute; image-rendering: pixelated; pointer-events: none; }

/* A boss: the struck picture dark, red under the pointer; pressed, it sinks into the leather. */
.belt__boss {
  position: absolute;
  padding: 0;
  border: 0;
  color: #241A1F;
  background: transparent;
  cursor: pointer;
  transition: transform 0.08s steps(1, end);
}
/* A finger-sized target when the art pixel is small. */
.belt__boss::before { content: ''; position: absolute; inset: -4px; }
.belt__boss svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.belt__boss:hover { color: #CF312A; }
.belt__boss:active, .belt__boss--down { transform: translateY(var(--p)); }
.belt__boss--down { color: #CF312A; }
.belt__boss--down svg { clip-path: inset(0 0 var(--p) 0); }
.belt__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }

/* The settings: over the belt, by its right end. */
.belt__set {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6 * var(--p));
  visibility: hidden;
  transform-origin: 100% 100%;
}
.belt__set--open { visibility: visible; animation: belt-in 0.22s cubic-bezier(0.3, 1.25, 0.4, 1) both; }
@keyframes belt-in { from { opacity: 0; transform: translateY(10px) scale(0.97); } }
.belt__words {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: 'Pixelify Sans', var(--font);
}
.belt__row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: calc(100% + 16px);
  margin: 0 -8px;
  padding: 6px 8px;
  border: 2px solid transparent;
  font: inherit;
  text-align: left;
  background: transparent;
  cursor: pointer;
}
.belt__row:hover { background: #2C1D24; border-color: #4E1D23; }
.belt__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
.belt__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.belt__text b { font-size: 16px; font-weight: 600; color: #EDE3E5; }
.belt__text small { font-size: 13px; color: #B3A3A7; }
.belt__lever { flex: none; display: block; }

:global(.rm-calm) .belt__set--open { animation: none; }
:global(.rm-calm) .belt__boss { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .belt__set--open { animation: none; }
  .belt__boss { transition: none; }
}
</style>
