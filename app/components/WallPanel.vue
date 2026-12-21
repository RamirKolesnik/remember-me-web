<script setup lang="ts">
import {
  BOSS, DIAMOND, HEART_PLAIN, PANEL, PEWTER, paintCover, paintFolioPages, paintSheet, panelAway, panelGeo, panelHeight, panelLayout,
  spritePaths, type PanelLayout,
} from '~/canvas/folio'
import { buyLink } from '~/shared/buy'
import type { IconName } from '~/shared/pixelIcons'

// The one panel over the wall: Live · Countries · Communities · Prices.
// Since 21.12.2026 a leather folio like Find (canvas/folio.ts) with cloth
// bookmarks on its left edge: closed, it waits past the right edge of the
// screen and only the bookmarks show; a click pulls it out, another bookmark
// turns the page, the red one or the boss on the corner puts it back. On a
// phone the folio is a sheet from the bottom, its bookmarks along its top
// edge, next to the gift and the way in (where the dock was). Every page stays
// mounted, so the live feed keeps listening; the folio is as tall as its page
// (a phone's sheet is always the same).
export type PanelTab = 'live' | 'countries' | 'communities' | 'prices'

const props = withDefaults(defineProps<{
  tab: PanelTab | null
  mobile: boolean
  /** New frames since Live was last looked at: a bead on its bookmark. */
  unseen?: boolean
}>(), { unseen: false })
const emit = defineEmits<{ 'update:tab': [tab: PanelTab | null] }>()

const TABS: { id: PanelTab; label: string; icon: IconName; aria: string }[] = [
  { id: 'live', label: 'Live', icon: 'feed', aria: 'Live: just immortalized' },
  { id: 'countries', label: 'Countries', icon: 'globe', aria: 'Countries' },
  { id: 'communities', label: 'Communities', icon: 'people', aria: 'Communities' },
  { id: 'prices', label: 'Prices', icon: 'prices', aria: 'Prices' },
]
const order = (t: PanelTab) => TABS.findIndex((x) => x.id === t)

/** The page on show: the tab's, except while a page turns back (the old one stays until the sheet is down). */
const page = ref<PanelTab>(props.tab ?? 'live')
const title = computed(() => TABS.find((t) => t.id === (props.tab ?? page.value))!.label)
const pick = (id: PanelTab) => emit('update:tab', props.tab === id ? null : id)
const close = () => emit('update:tab', null)

// ---- the folio: whole device pixels per art pixel ----
const lay = ref<PanelLayout>({ k: 4, w: 106, top: PANEL.topPx, maxH: 182 })
const vp = ref({ w: 1440, h: 900, dpr: 1 })
/** Each page's height (CSS px): the folio fits the open one. */
const heights = reactive<Record<PanelTab, number>>({ live: 0, countries: 0, communities: 0, prices: 0 })
const H = computed(() => {
  const { k, maxH } = lay.value
  return props.mobile ? maxH : panelHeight(heights[props.tab ?? page.value], k, maxH)
})
const geo = computed(() => panelGeo(lay.value.w, H.value))
function measure() {
  const dpr = window.devicePixelRatio || 1
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr }
  lay.value = panelLayout(window.innerWidth, window.innerHeight, dpr, props.mobile)
}

const px = (art: number) => `${art * lay.value.k}px`
const GAP = 16
const rootStyle = computed(() => ({ '--p': `${lay.value.k}px` }))
const slideStyle = computed(() => {
  const { k, w, top } = lay.value
  const { w: vw, h: vh, dpr } = vp.value
  const W = w * k
  // The folio's left edge on a whole device pixel, so the art stays sharp.
  const left = Math.round((props.mobile ? (vw - W) / 2 : vw - GAP - W) * dpr) / dpr
  return { left: `${left}px`, top: `${top}px`, width: `${W}px`, height: px(H.value), '--away': `${panelAway(lay.value, vh, props.mobile, GAP)}px` }
})
const artStyle = computed(() => ({ width: px(geo.value.cw), height: px(geo.value.ch) }))
// The words: 12 px wider on each side than the page's column, for the rows' hover to reach out.
const wordsStyle = computed(() => {
  const { k, w, top } = lay.value
  const style: Record<string, string> = {
    left: `${PANEL.side * k - 12}px`,
    top: px(PANEL.top),
    width: `${(w - 2 * PANEL.side) * k + 24}px`,
  }
  if (props.mobile) style.height = `calc(${vp.value.h - top - PANEL.top * k - 12}px - env(safe-area-inset-bottom, 0px))`
  else style.height = px(H.value - PANEL.top - PANEL.bottom)
  return style
})
function markStyle(i: number) {
  const { k } = lay.value
  return props.mobile
    ? { left: `${(PANEL.phoneMarks.first + i * PANEL.phoneMarks.step) * k}px` }
    : { top: `${(PANEL.marks.first + i * PANEL.marks.step) * k}px` }
}
// The boss keeps a finger-sized button on a phone, the drawing where it belongs.
const bossStyle = computed(() => {
  const { k, w } = lay.value
  return { left: `${(w - 11) * k - Math.max(0, 44 - 11 * k) / 2}px`, top: px(-4) }
})

const coverEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
const sheetEl = ref<HTMLCanvasElement | null>(null)
function paintArt() {
  const g = geo.value
  const c = coverEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  if (c) paintCover(c, g)
  if (p) paintFolioPages(p, g)
}
// A new height resizes the canvases, which clears them.
watch(geo, () => nextTick(paintArt))

const sprites = {
  boss: spritePaths(BOSS, PEWTER),
  diamond: spritePaths(DIAMOND, { '#': '#6B262C' }),
  heart: spritePaths(HEART_PLAIN, { '#': '#FFFFFF' }),
}

// ---- the pages: each one measured; a long page scrolls, its foot fading out ----
const wordsEl = ref<HTMLElement | null>(null)
const pageEls = new Map<PanelTab, HTMLElement>()
let ro: ResizeObserver | null = null
function setPage(id: PanelTab, el: Element | null) {
  const old = pageEls.get(id)
  if (old === el) return
  if (old) ro?.unobserve(old)
  if (el) {
    pageEls.set(id, el as HTMLElement)
    ro?.observe(el)
  } else pageEls.delete(id)
}
function onResized() {
  for (const [id, el] of pageEls) heights[id] = el.offsetHeight
  nextTick(onScroll)
}
/** More below: the foot of the page fades out. */
const more = ref(false)
function onScroll() {
  const el = wordsEl.value
  more.value = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 2
}
function show(id: PanelTab) {
  if (page.value === id) return
  page.value = id
  nextTick(() => {
    if (wordsEl.value) wordsEl.value.scrollTop = 0
    onScroll()
  })
}

// ---- turning the page: a sheet lifts off to the left (forward) or comes down over the old page (back) ----
const TURN_MS = 460
let raf = 0
let turnTo: PanelTab | null = null
function calm() {
  return document.documentElement.classList.contains('rm-calm')
    || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
function stopTurn() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  const cv = sheetEl.value
  cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height)
  if (wordsEl.value) wordsEl.value.style.clipPath = ''
  if (turnTo) show(turnTo)
  turnTo = null
}
watch(() => props.tab, (to, from) => {
  stopTurn()
  if (!to) return
  if (!from || calm()) return show(to)
  const dir = order(to) > order(from) ? 1 : -1
  if (dir > 0) show(to)
  turnTo = to
  const t0 = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / TURN_MS)
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    const ctx = sheetEl.value?.getContext('2d')
    if (ctx && wordsEl.value) {
      const edge = paintSheet(ctx, geo.value, (dir > 0 ? e : 1 - e) * Math.PI / 2)
      // The page shows only past the sheet's free edge.
      const k = lay.value.k
      wordsEl.value.style.clipPath = `inset(-8px -8px -8px ${Math.max(0, (edge + 1) * k - (PANEL.side * k - 12))}px)`
    }
    if (t < 1) { raf = requestAnimationFrame(step); return }
    raf = 0
    stopTurn()
  }
  raf = requestAnimationFrame(step)
})

function onResize() { measure() }
watch(() => props.mobile, measure)
onMounted(() => {
  ro = new ResizeObserver(onResized)
  for (const el of pageEls.values()) ro.observe(el)
  if (wordsEl.value) ro.observe(wordsEl.value)
  measure()
  nextTick(paintArt)
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  stopTurn()
  ro?.disconnect()
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <div class="fp" :class="{ 'fp--open': !!tab, 'fp--phone': mobile }" :style="rootStyle">
    <!-- A phone: the gift and the way in stay by the bottom edge, next to the bookmarks. -->
    <template v-if="mobile">
      <NuxtLink :to="buyLink({ gift: true })" class="fp__mark fp__mark--gift" aria-label="Gift a spot">
        <span class="fp__face" />
        <span class="fp__row"><UiIcon icon="gift" /></span>
      </NuxtLink>
      <NuxtLink :to="buyLink()" class="fp__cta">
        <svg class="fp__cta-heart" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in sprites.heart" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
        Immortalize
      </NuxtLink>
      <div class="fp__scrim" aria-hidden="true" @click="close" />
    </template>

    <div class="fp__slide" :style="slideStyle">
      <canvas ref="coverEl" class="fp__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

      <nav class="fp__marks" aria-label="Wall panels">
        <button
          v-for="(t, i) in TABS"
          :key="t.id"
          type="button"
          class="fp__mark"
          :class="{ 'fp__mark--on': tab === t.id }"
          :style="markStyle(i)"
          :aria-label="t.aria"
          :aria-pressed="tab === t.id"
          aria-controls="wall-panel"
          @click="pick(t.id)"
        >
          <span class="fp__face" />
          <span class="fp__row"><span class="fp__label">{{ t.label }}</span><UiIcon :icon="t.icon" /></span>
          <i v-if="t.id === 'live' && unseen" class="fp__bead" aria-hidden="true" />
        </button>
      </nav>

      <section id="wall-panel" class="fp__folio" :aria-label="title" :inert="!tab || undefined">
        <canvas ref="pagesEl" class="fp__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />
        <div ref="wordsEl" class="fp__words" :class="{ 'fp__words--more': more }" :style="wordsStyle" @scroll.passive="onScroll">
          <div class="fp__pages">
            <div
              v-for="t in TABS"
              :key="t.id"
              :ref="(el) => setPage(t.id, el as Element | null)"
              class="fp__page"
              :class="{ 'fp__page--on': page === t.id }"
            >
              <h2 class="fp__h">
                {{ t.label }}
                <span class="fp__rule" aria-hidden="true"><i /><svg width="10" height="10" viewBox="0 0 5 5" shape-rendering="crispEdges" focusable="false"><path v-for="p in sprites.diamond" :key="p.fill" :d="p.d" :fill="p.fill" /></svg></span>
              </h2>
              <slot :name="t.id" />
            </div>
          </div>
        </div>
        <canvas ref="sheetEl" class="fp__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />
        <button type="button" class="fp__boss" :style="bossStyle" aria-label="Close" title="Close (Esc)" @click="close">
          <svg class="fp__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
            <path v-for="p in sprites.boss" :key="p.fill" :d="p.d" :fill="p.fill" />
          </svg>
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Measured in art pixels: --p is one of them in CSS px (canvas/folio.ts panelLayout). */
.fp { position: absolute; inset: 0; z-index: var(--z-ui); pointer-events: none; }
.fp--phone.fp--open { z-index: var(--z-sheet); }

/* The folio slides out from past the right edge (a phone: up from the bottom), with a little bounce. */
.fp__slide {
  position: absolute;
  transform: translateX(var(--away));
  transition: transform 0.22s cubic-bezier(0.5, 0, 0.9, 0.4);
}
.fp--open .fp__slide { transform: none; transition: transform 0.38s cubic-bezier(0.25, 1.3, 0.45, 1); }
.fp--phone .fp__slide { transform: translateY(calc(var(--away) - env(safe-area-inset-bottom, 0px))); }
.fp--phone.fp--open .fp__slide { transform: none; }
.fp__art { position: absolute; left: calc(-1 * var(--p)); top: calc(-1 * var(--p)); image-rendering: pixelated; pointer-events: none; }
/* Closed, the pages hide once the folio is away. */
.fp__folio { position: absolute; inset: 0; visibility: hidden; transition: visibility 0s linear 0.22s; }
.fp--open .fp__folio { visibility: visible; transition: none; pointer-events: auto; }

/* Bookmarks: cloth from under the pages, sticking out of the folio's left edge. */
.fp__marks { position: absolute; inset: 0; }
.fp__mark {
  position: absolute;
  right: calc(100% - 8 * var(--p));
  height: calc(11 * var(--p));
  display: flex;
  align-items: center;
  padding: 0 calc(11 * var(--p)) 0 calc(3 * var(--p));
  border: 0;
  outline: none;
  color: #C9BABE;
  background: transparent;
  font: 600 15px/20px 'Pixelify Sans', var(--font);
  text-decoration: none;
  cursor: pointer;
  pointer-events: auto;
  isolation: isolate;
  filter: drop-shadow(0 calc(2 * var(--p)) 0 rgba(7, 5, 10, 0.5));
  transition: transform 0.12s steps(2, end);
}
.fp__mark::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background: #07050A;
  clip-path: polygon(calc(2 * var(--p)) 0, 100% 0, 100% 100%, calc(2 * var(--p)) 100%, calc(2 * var(--p)) calc(100% - var(--p)), var(--p) calc(100% - var(--p)), var(--p) calc(100% - 2 * var(--p)), 0 calc(100% - 2 * var(--p)), 0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p));
}
/* The cloth: lit along the top, in shadow along the bottom and where it slips under the pages. */
.fp__face {
  position: absolute;
  inset: var(--p) 0 var(--p) var(--p);
  z-index: -1;
  background:
    linear-gradient(90deg, transparent calc(100% - 4 * var(--p)), rgba(7, 5, 10, 0.5) calc(100% - 4 * var(--p))),
    linear-gradient(180deg, #4E363F 0 var(--p), #33232A var(--p) calc(100% - var(--p)), #22161B calc(100% - var(--p)));
  clip-path: polygon(var(--p) 0, 100% 0, 100% 100%, var(--p) 100%, var(--p) calc(100% - var(--p)), 0 calc(100% - var(--p)), 0 var(--p), var(--p) var(--p));
}
/* Its hem, stitched. */
.fp__face::before {
  content: '';
  position: absolute;
  left: calc(2 * var(--p));
  top: var(--p);
  bottom: var(--p);
  width: var(--p);
  background: repeating-linear-gradient(180deg, #5A4049 0 var(--p), transparent var(--p) calc(2 * var(--p)));
}
.fp__row { position: relative; display: flex; align-items: center; }
.fp__row svg { flex: none; display: block; }
.fp__label { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width 0.12s steps(3, end), margin 0.12s steps(3, end); }
/* Hovered: it slides out a little more and shows its name. */
.fp__mark:hover, .fp__mark:focus-visible { color: #EDE3E5; transform: translateX(calc(-1 * var(--p))); }
.fp__mark:hover .fp__label, .fp__mark:focus-visible .fp__label { max-width: 132px; margin-right: 10px; }
.fp__mark:focus-visible::after { content: ''; position: absolute; inset: calc(-1 * var(--p)); border: 2px solid #EE6A55; pointer-events: none; }
/* The open page's bookmark: red, further out. */
.fp__mark--on { color: #FFFFFF; transform: translateX(calc(-2 * var(--p))); }
.fp__mark--on:hover, .fp__mark--on:focus-visible { color: #FFFFFF; transform: translateX(calc(-3 * var(--p))); }
.fp__mark--on .fp__face {
  background:
    linear-gradient(90deg, transparent calc(100% - 4 * var(--p)), rgba(60, 8, 6, 0.45) calc(100% - 4 * var(--p))),
    linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p) calc(100% - var(--p)), #8E1F1A calc(100% - var(--p)));
}
.fp__mark--on .fp__face::before { background: repeating-linear-gradient(180deg, #F07060 0 var(--p), transparent var(--p) calc(2 * var(--p))); }
.fp__mark--on .fp__row { filter: drop-shadow(0 2px 0 #8E1F1A); }
/* New frames on Live: a blinking bead by its icon. */
.fp__bead {
  position: absolute;
  right: calc(11 * var(--p) - 2px);
  top: calc(1.5 * var(--p));
  width: calc(2 * var(--p));
  height: calc(2 * var(--p));
  background: #EE6A55;
  box-shadow: 0 0 0 2px #07050A, inset -2px -2px 0 #B02A22;
  animation: fp-bead 1.6s steps(1, end) infinite;
}
@keyframes fp-bead { 50% { background: #FFB0A0; } }

/* The words on the page. */
.fp__words {
  position: absolute;
  padding: 0 12px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #5E424B transparent;
  font: 400 15px 'Pixelify Sans', var(--font);
  color: #EDE3E5;
}
.fp__words--more {
  -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 24px), rgba(0, 0, 0, 0.55) calc(100% - 24px) calc(100% - 12px), rgba(0, 0, 0, 0.2) calc(100% - 12px));
  mask-image: linear-gradient(180deg, #000 calc(100% - 24px), rgba(0, 0, 0, 0.55) calc(100% - 24px) calc(100% - 12px), rgba(0, 0, 0, 0.2) calc(100% - 12px));
}
/* Every page is laid out (to measure it); only the open one shows. */
.fp__pages { position: relative; overflow-x: visible; overflow-y: clip; }
.fp__page { position: absolute; top: 0; left: 0; right: 0; display: flex; flex-direction: column; gap: 14px; padding-bottom: 2px; visibility: hidden; pointer-events: none; }
.fp__page--on { position: relative; visibility: visible; pointer-events: auto; }
.fp__h {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  font: 400 26px/1 'Jacquard 12', var(--font);
  color: #EE6A55;
}
.fp__rule { flex: 1; min-width: 24px; display: flex; align-items: center; transform: translateY(2px); }
.fp__rule i { flex: 1; height: 2px; background: #4E1D23; }
.fp__rule svg { flex: none; }

/* Close: a pewter boss on the top-right corner. */
.fp__boss {
  position: absolute;
  width: calc(11 * var(--p));
  height: calc(12 * var(--p));
  min-width: 44px;
  min-height: 44px;
  display: grid;
  place-items: start center;
  padding: 0;
  border: 0;
  color: #241A1F;
  background: transparent;
  cursor: pointer;
}
.fp__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.fp__boss:hover { color: #CF312A; }
.fp__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }

/* A phone: the sheet from the bottom, its bookmarks standing up along its top edge. */
.fp__scrim { position: absolute; inset: 0; background: rgba(7, 5, 10, 0.55); opacity: 0; transition: opacity 0.2s var(--ease); }
.fp--open .fp__scrim { opacity: 1; pointer-events: auto; }
.fp--phone .fp__mark {
  right: auto;
  top: calc(-16 * var(--p));
  width: calc(13 * var(--p));
  height: calc(25 * var(--p));
  flex-direction: column;
  justify-content: flex-start;
  padding: calc(4 * var(--p)) 0 0;
  filter: drop-shadow(var(--p) 0 0 rgba(7, 5, 10, 0.5));
}
.fp--phone .fp__mark::before {
  clip-path: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% 100%, 0 100%);
}
.fp--phone .fp__face {
  inset: var(--p) var(--p) 0 var(--p);
  background:
    linear-gradient(180deg, transparent calc(100% - 10 * var(--p)), rgba(7, 5, 10, 0.5) calc(100% - 10 * var(--p))),
    linear-gradient(90deg, #4E363F 0 var(--p), #33232A var(--p) calc(100% - var(--p)), #22161B calc(100% - var(--p)));
  clip-path: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% 100%, 0 100%);
}
.fp--phone .fp__face::before {
  left: var(--p);
  right: var(--p);
  top: calc(2 * var(--p));
  bottom: auto;
  width: auto;
  height: var(--p);
  background: repeating-linear-gradient(90deg, #5A4049 0 var(--p), transparent var(--p) calc(2 * var(--p)));
}
.fp--phone .fp__mark--on .fp__face {
  background:
    linear-gradient(180deg, transparent calc(100% - 10 * var(--p)), rgba(60, 8, 6, 0.45) calc(100% - 10 * var(--p))),
    linear-gradient(90deg, #E8564A 0 var(--p), #CF312A var(--p) calc(100% - var(--p)), #8E1F1A calc(100% - var(--p)));
}
.fp--phone .fp__mark--on .fp__face::before { background: repeating-linear-gradient(90deg, #F07060 0 var(--p), transparent var(--p) calc(2 * var(--p))); }
.fp--phone .fp__label { display: none; }
.fp--phone .fp__mark:hover, .fp--phone .fp__mark:focus-visible { transform: none; }
.fp--phone .fp__mark--on, .fp--phone .fp__mark--on:hover, .fp--phone .fp__mark--on:focus-visible { transform: translateY(calc(-3 * var(--p))); }
.fp--phone .fp__bead { right: auto; left: calc(8 * var(--p) + 1px); top: calc(3 * var(--p)); }
/* The gift: a bookmark of its own by the bottom edge, its box in gold. */
.fp--phone .fp__mark--gift {
  top: auto;
  left: calc(65 * var(--p));
  bottom: calc(-5 * var(--p) + env(safe-area-inset-bottom, 0px));
  height: calc(20 * var(--p));
  color: #FFD27A;
}
.fp--phone .fp__mark--gift:hover { color: #FFE2A0; }
/* The way in: a red cloth tab, like the book's. */
.fp__cta {
  position: absolute;
  left: calc(81 * var(--p));
  right: calc(2 * var(--p));
  bottom: calc(-5 * var(--p) + env(safe-area-inset-bottom, 0px));
  height: calc(22 * var(--p));
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  padding-top: calc(4 * var(--p));
  color: #FFFFFF;
  background: #07050A;
  font: 600 16px/20px 'Pixelify Sans', var(--font);
  text-shadow: 0 2px 0 #8E1F1A;
  text-decoration: none;
  white-space: nowrap;
  pointer-events: auto;
  isolation: isolate;
  clip-path: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% 100%, 0 100%);
}
.fp__cta::before {
  content: '';
  position: absolute;
  inset: var(--p) var(--p) 0;
  z-index: -1;
  background: linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p) calc(11 * var(--p)), #B93429 calc(11 * var(--p)));
  clip-path: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% 100%, 0 100%);
}
.fp__cta:hover::before { background: linear-gradient(180deg, #F06A5C 0 var(--p), #E0453A var(--p) calc(11 * var(--p)), #C23B30 calc(11 * var(--p))); }
.fp__cta:active { transform: translateY(var(--p)); }
.fp__cta:focus-visible { outline: 2px solid #FFFFFF; outline-offset: -6px; }
.fp__cta-heart { flex: none; filter: drop-shadow(0 2px 0 #8E1F1A); }
@media (max-width: 379px) {
  .fp__cta-heart { display: none; }
}

/* Effects off or less motion asked for: no sliding, no turning, no blinking. */
:global(.rm-calm) .fp__slide, :global(.rm-calm) .fp__mark, :global(.rm-calm) .fp__label, :global(.rm-calm) .fp__scrim { transition: none; }
:global(.rm-calm) .fp__bead { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .fp__slide, .fp--open .fp__slide, .fp__mark, .fp__label, .fp__scrim { transition: none; }
  .fp__bead { animation: none; }
}
</style>
