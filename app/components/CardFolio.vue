<script setup lang="ts">
import type { TagId } from '~/shared/wall'
import type { Room } from '~/canvas/camera'
import { BOSS, PEWTER, paintCover, paintFolioPages, panelGeo, spritePaths } from '~/canvas/folio'
import {
  CARD, cardFit, cardLayout, cardPad, paintPewterFrame, paintSeal, photoFrameSize, sealRoom, sealSize, sealSpots, sheetTop,
  type FolioSeal, type PhotoSizes,
} from '~/canvas/frameCard'

// The charter's folio, 22.12.2026: the owner's pick of three demos
// (canvas/frameCard.ts), what a frame's card (FrameCard), a wrapped gift's
// (GiftCard), a free cell's (SpotCard: the frame still empty, smaller) and a
// community's (CommunityCard: one bigger seal of its own) are made of. A leather folio like the panel's, by the right edge
// under the header; on a phone a sheet from the bottom. A picture big in one
// pewter frame (#picture: the photo, the chest), words above it (#above) and
// under it (the default slot); buttons that must never scroll away at the foot
// of the page (#foot). The tags are wax seals on ribbons that hang
// from under the page (on a phone they stand above the sheet): hovered, a seal
// says what it is; clicked, all such frames light up on the wall. A pewter
// boss on the corner closes it. As tall as its words; on a short screen the
// picture gets smaller, then the words scroll.
const props = withDefaults(defineProps<{
  /** What the card shows (a frame's or a community's id): another one scrolls back to the top and brings its frame above the sheet again. */
  id: number
  mobile: boolean
  /** The folio's name for screen readers. */
  label: string
  /** All of one size: the tags', or a community's one. */
  seals?: FolioSeal[]
  /** Frames with each tag on the wall: a seal says how many it lights up. */
  counts?: Partial<Record<TagId, number>>
  /** The tag lit up on the wall now: its seal turns the light off. */
  activeTag?: TagId | null
  /** The picture's side, art pixels: a photo's by default (CARD.photo). */
  photo?: PhotoSizes
  /** A wide screen shorter than this (CSS px) gets smaller art pixels. */
  roomy?: number
}>(), { seals: () => [], counts: () => ({}), activeTag: null, photo: () => CARD.photo, roomy: CARD.roomyPx })
const emit = defineEmits<{
  close: []
  filter: [tag: TagId | null]
  /** A phone: the sheet, its seals counted, covers the screen from here down (CSS px). */
  sheet: [top: number]
  /** What it leaves of the screen (CSS px; the screen's own edge where not said): left of the folio, or above a phone's sheet and beside a seal that stands aside. */
  room: [room: Partial<Room>]
}>()
const fmt = (n: number) => n.toLocaleString('en-US')

// ---- the seals ----
function act(s: FolioSeal): string {
  if (!s.filter) return ''
  if (props.activeTag === s.filter) return 'Click: turn the light off'
  const n = props.counts[s.filter] ?? 0
  return n > 1 ? `Click: light up all ${fmt(n)}` : 'Click: show it on the wall'
}
function pick(s: FolioSeal) {
  if (s.filter) emit('filter', props.activeTag === s.filter ? null : s.filter)
}

// ---- the folio: whole device pixels per art pixel ----
const vp = ref({ w: 1440, h: 900, dpr: 1 })
/** The screen's safe area at the bottom (a phone's home bar), CSS px. */
const safe = ref(0)
/** The words round the picture, CSS px tall: the picture and the folio fit them. */
const rest = ref(0)
/** What stands at the foot of the page, CSS px tall (it counts in `rest`). */
const foot = ref(0)
const seal = computed(() => sealSize(props.seals[0]?.id))
const lay = computed(() => cardLayout(vp.value.w, vp.value.h, vp.value.dpr, props.mobile, props.seals.length ? seal.value.drop : 0, props.roomy))
const pad = computed(() => cardPad(lay.value, safe.value))
const fit = computed(() => cardFit(lay.value, rest.value, safe.value, props.photo))
const H = computed(() => fit.value.h)
const P = computed(() => fit.value.photo)
const geo = computed(() => panelGeo(lay.value.w, H.value))
const spots = computed(() => sealSpots(props.seals.length, lay.value.w, H.value, props.mobile,
  sealRoom(lay.value, H.value, vp.value.w, vp.value.h, vp.value.dpr, seal.value.drop), seal.value))

const px = (art: number) => `${art * lay.value.k}px`
const rootStyle = computed(() => ({ '--p': `${lay.value.k}px` }))
const folioStyle = computed(() => {
  const { w, left, top } = lay.value
  const y = props.mobile ? sheetTop(lay.value, H.value, vp.value.h, vp.value.dpr) : top
  return { left: `${left}px`, top: `${y}px`, width: px(w), height: px(H.value) }
})
const artStyle = computed(() => ({ width: px(geo.value.cw), height: px(geo.value.ch) }))
// The words: 12 px wider on each side than the page's column, for focus rings to show.
const wordsStyle = computed(() => {
  const { k, w } = lay.value
  return {
    left: `${CARD.side * k - 12}px`,
    top: px(pad.value.top),
    width: `${(w - 2 * CARD.side) * k + 24}px`,
    height: `${(H.value - pad.value.top - pad.value.bottom) * k - foot.value}px`,
  }
})
const footStyle = computed(() => ({ left: px(CARD.side), right: px(CARD.side), bottom: px(pad.value.bottom) }))
const portraitStyle = computed(() => ({ width: px(P.value + 2 * CARD.rail), height: px(P.value + 2 * CARD.rail) }))
// The picture reaches an art pixel under the frame all round, so no gap shows: P + 2 across.
const pictureStyle = computed(() => ({ left: px(CARD.rail - 1), top: px(CARD.rail - 1), width: px(P.value + 2), height: px(P.value + 2) }))
const frameSize = computed(() => photoFrameSize(P.value))
const frameStyle = computed(() => ({ width: px(frameSize.value.w), height: px(frameSize.value.h) }))
// The boss keeps a finger-sized button on a phone, the drawing where it belongs.
const bossStyle = computed(() => {
  const { k, w } = lay.value
  return { left: `${(w - 11) * k - Math.max(0, 44 - 11 * k) / 2}px`, top: px(-4) }
})
const sealViews = computed(() => props.seals.map((s, i) => {
  const sp = spots.value[i]!
  const { k } = lay.value, { w } = seal.value
  const on = !!s.filter && props.activeTag === s.filter
  return {
    ...s,
    on,
    act: act(s),
    h: sp.h,
    style: { left: `${sp.x * k}px`, top: `${sp.y * k}px`, width: `${w * k}px`, height: `${sp.h * k}px` },
    canvasStyle: { width: `${w * k}px`, height: `${sp.h * k}px` },
  }
}))
const sealKey = computed(() => `${props.mobile}|${props.seals.map((s, i) => `${s.id}:${spots.value[i]!.h}:${spots.value[i]!.edge}`).join(',')}`)

const sprites = { boss: spritePaths(BOSS, PEWTER) }

// ---- painting: a canvas resized is cleared, so each is painted again after ----
const coverEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
const frameEl = ref<HTMLCanvasElement | null>(null)
const sealEls: (HTMLCanvasElement | null)[] = []
function paintFolio() {
  const g = geo.value
  const c = coverEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  if (c) paintCover(c, g)
  if (p) paintFolioPages(p, g)
}
function paintFrame() {
  const c = frameEl.value?.getContext('2d')
  if (c) paintPewterFrame(c, P.value)
}
function paintSeals() {
  props.seals.forEach((s, i) => {
    const c = sealEls[i]?.getContext('2d')
    const sp = spots.value[i]
    if (c && sp) paintSeal(c, s.id, sp, props.mobile)
  })
}
let sealsDue = false
function queueSeals() {
  if (sealsDue) return
  sealsDue = true
  nextTick(() => {
    sealsDue = false
    paintSeals()
  })
}
function setSeal(i: number, el: unknown) {
  const c = (el as HTMLCanvasElement | null) ?? null
  if (sealEls[i] === c) return
  sealEls[i] = c
  if (c) queueSeals()
}
watch(geo, () => nextTick(paintFolio))
watch(P, () => nextTick(paintFrame))
watch(sealKey, queueSeals)

// ---- measuring: the screen, its safe area, the words ----
const probeEl = ref<HTMLElement | null>(null)
const wordsEl = ref<HTMLElement | null>(null)
const contentEl = ref<HTMLElement | null>(null)
const portraitEl = ref<HTMLElement | null>(null)
const footEl = ref<HTMLElement | null>(null)
function measure() {
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }
  safe.value = probeEl.value ? Number.parseFloat(getComputedStyle(probeEl.value).paddingBottom) || 0 : 0
}
function measureWords() {
  const c = contentEl.value, p = portraitEl.value
  foot.value = footEl.value?.offsetHeight ?? 0
  if (c && p) rest.value = Math.max(0, c.offsetHeight - p.offsetHeight + foot.value)
  nextTick(onScroll)
}
/** More below: the foot of the words fades out. */
const more = ref(false)
function onScroll() {
  const el = wordsEl.value
  more.value = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 2
}
// A phone's sheet covers the bottom of the screen: the page brings the frame up above it.
const coverTop = computed(() => {
  if (!props.mobile) return null
  const up = Math.max(0, ...spots.value.map((s) => -s.y))
  return sheetTop(lay.value, H.value, vp.value.h, vp.value.dpr) - up * lay.value.k
})
// Once per frame, and again only if the sheet grows (its note or community
// arrived): a wall the visitor has moved since is left where it is.
let shown: { id: number; top: number } | null = null
watch([coverTop, () => props.id], ([top, id]) => {
  if (top === null || rest.value <= 0) return
  if (shown && shown.id === id && top >= shown.top) return
  shown = { id, top }
  emit('sheet', top)
  const { k, left } = lay.value
  if (seal.value.aside) emit('room', { left: left + (seal.value.aside + seal.value.w) * k, bottom: sheetTop(lay.value, H.value, vp.value.h, vp.value.dpr) })
})

const beside = () => { if (!props.mobile) emit('room', { right: lay.value.left }) }
// Another frame: back to the top of its words.
watch(() => props.id, () => {
  if (wordsEl.value) wordsEl.value.scrollTop = 0
  beside()
})
watch(() => props.mobile, measure)

let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  beside()
  ro = new ResizeObserver(measureWords)
  if (contentEl.value) ro.observe(contentEl.value)
  if (wordsEl.value) ro.observe(wordsEl.value)
  // The foot may come with the words, a moment later.
  watch(footEl, (el, old) => {
    if (old) ro?.unobserve(old)
    if (el) ro?.observe(el)
    measureWords()
  }, { immediate: true, flush: 'post' })
  measureWords()
  nextTick(() => {
    paintFolio()
    paintFrame()
    paintSeals()
  })
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('resize', measure)
})
</script>

<template>
  <div class="fc" :class="{ 'fc--phone': mobile }" :style="rootStyle">
    <span ref="probeEl" class="fc__probe" aria-hidden="true" />
    <section class="fc__folio" :style="folioStyle" :aria-label="label">
      <canvas ref="coverEl" class="fc__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

      <!-- The seals: between the cover and the pages, so their ribbons slip under the page. -->
      <component
        :is="s.filter ? 'button' : 'span'"
        v-for="(s, i) in sealViews"
        :key="s.id"
        :type="s.filter ? 'button' : undefined"
        class="fc__seal"
        :class="{ 'fc__seal--on': s.on }"
        :style="s.style"
        :tabindex="s.filter ? undefined : 0"
        :role="s.filter ? undefined : 'img'"
        :aria-label="[s.label, s.title, s.act].filter(Boolean).join('. ')"
        :aria-pressed="s.filter ? s.on : undefined"
        @click="pick(s)"
      >
        <canvas :ref="(el) => setSeal(i, el)" :width="seal.w" :height="s.h" :style="s.canvasStyle" aria-hidden="true" />
        <span class="fc__tip" aria-hidden="true">
          <b>{{ s.label }}</b>
          <span><NumText :text="s.title" /></span>
          <em v-if="s.act"><NumText :text="s.act" /></em>
        </span>
      </component>

      <canvas ref="pagesEl" class="fc__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

      <div ref="wordsEl" class="fc__words" :class="{ 'fc__words--more': more }" :style="wordsStyle" @scroll.passive="onScroll">
        <div ref="contentEl" class="fc__content">
          <slot name="above" />
          <div ref="portraitEl" class="fc__portrait" :style="portraitStyle">
            <!-- The picture, `art` art pixels across, placed by `style` under the frame's rails. -->
            <slot name="picture" :art="P + 2" :style="pictureStyle" />
            <canvas ref="frameEl" class="fc__frame" :width="frameSize.w" :height="frameSize.h" :style="frameStyle" aria-hidden="true" />
          </div>
          <slot />
        </div>
      </div>
      <div v-if="$slots.foot" ref="footEl" class="fc__foot" :style="footStyle"><slot name="foot" /></div>

      <button type="button" class="fc__boss" :style="bossStyle" aria-label="Close" title="Close (Esc)" @click="emit('close')">
        <svg class="fc__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in sprites.boss" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
      </button>
    </section>
  </div>
</template>

<style scoped>
/* Measured in art pixels: --p is one of them in CSS px (canvas/frameCard.ts cardLayout). */
.fc { position: absolute; inset: 0; z-index: var(--z-ui); pointer-events: none; }
.fc--phone { z-index: var(--z-sheet); }
.fc__probe { position: absolute; padding-bottom: env(safe-area-inset-bottom, 0px); visibility: hidden; }
.fc__folio { position: absolute; pointer-events: auto; }
.fc__art { position: absolute; left: calc(-1 * var(--p)); top: calc(-1 * var(--p)); image-rendering: pixelated; pointer-events: none; }

/* The words on the page. */
.fc__words {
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
.fc__words--more {
  -webkit-mask-image: linear-gradient(180deg, #000 calc(100% - 24px), rgba(0, 0, 0, 0.55) calc(100% - 24px) calc(100% - 12px), rgba(0, 0, 0, 0.2) calc(100% - 12px));
  mask-image: linear-gradient(180deg, #000 calc(100% - 24px), rgba(0, 0, 0, 0.55) calc(100% - 24px) calc(100% - 12px), rgba(0, 0, 0, 0.2) calc(100% - 12px));
}
/* What never scrolls away: under the words, on the page's last lines. */
.fc__foot { position: absolute; display: flow-root; font: 400 15px 'Pixelify Sans', var(--font); color: #EDE3E5; text-align: center; }
.fc__content { display: flex; flex-direction: column; align-items: center; text-align: center; }

/* The picture in its pewter frame. */
.fc__portrait { position: relative; flex: none; }
.fc__frame { position: absolute; left: 0; top: 0; image-rendering: pixelated; pointer-events: none; }

/* The seals: a little lift when hovered, a name plate beside them (a phone: above). */
.fc__seal {
  position: absolute;
  display: block;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  transition: transform 0.12s steps(2, end);
}
span.fc__seal { cursor: default; }
.fc__seal canvas { display: block; image-rendering: pixelated; }
.fc__seal:hover, .fc__seal:focus-visible, .fc__seal--on { transform: translateY(calc(-1 * var(--p))); }
.fc--phone .fc__seal:hover, .fc--phone .fc__seal:focus-visible, .fc--phone .fc__seal--on { transform: translateY(calc(-2 * var(--p))); }
.fc__seal:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.fc__tip {
  position: absolute;
  z-index: 2;
  right: calc(100% + 6px);
  bottom: 0;
  display: none;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  width: max-content;
  max-width: 250px;
  padding: 8px 11px 9px;
  border: 2px solid #07050A;
  background: linear-gradient(180deg, #4A333B 0 2px, #22161B 2px calc(100% - 3px), #120A0E calc(100% - 3px));
  font: 400 13px/16px 'Pixelify Sans', var(--font);
  text-align: left;
  white-space: normal;
  pointer-events: none;
}
.fc--phone .fc__tip { right: auto; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%); }
.fc__tip b { font-weight: 500; font-size: 15px; line-height: 18px; color: #FFFFFF; }
.fc__tip span { color: #C9B9BE; }
.fc__tip em { font-style: normal; color: #EE6A55; }
.fc__tip :deep(.num) { font-weight: 500; font-size: 12px; }
.fc__seal:hover .fc__tip, .fc__seal:focus-visible .fc__tip { display: flex; }

/* Close: a pewter boss on the top-right corner. */
.fc__boss {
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
.fc__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.fc__boss:hover { color: #CF312A; }
.fc__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }

/* Effects off or less motion asked for: the seals do not move. */
:global(.rm-calm) .fc__seal { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .fc__seal { transition: none; }
}
</style>
