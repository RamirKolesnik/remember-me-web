<script setup lang="ts">
import { isHeart } from '~/shared/wall'
import type { WallFrame } from '~/composables/useWall'
import { BOSS, PEWTER, paintCover, paintFolioPages, panelGeo, spritePaths } from '~/canvas/folio'
import { CARD, paintPewterFrame, photoFrameSize } from '~/canvas/frameCard'
import { postcardLayout } from '~/canvas/postcard'
import { frameLink, shareText, storyFileName } from '~/shared/share'
import { hashNum, meLink } from '~/shared/profileBook'

// The share postcard, 27.12.2026: the owner's pick of three ways to offer
// sharing. When the purchase finale is over the wall dims and the frame's
// story picture slides out over it (`fresh`), ready to post, save or send as a
// link; closed, the frame's card is there. The same postcard opens from the
// profile's Frames for any frame, over the book. A leather folio with the
// picture in a pewter frame (canvas/postcard.ts); a phone: a sheet from the
// bottom. After a purchase it also says to save the key: there are no
// accounts, and nothing else on the way says it.
const props = withDefaults(defineProps<{
  frame: WallFrame
  /** Came by itself, after the finale: the frame is new. */
  fresh?: boolean
  mobile: boolean
}>(), { fresh: false })
const emit = defineEmits<{ close: [] }>()

const config = useRuntimeConfig()
const { picture } = usePostcard()
const text = computed(() => shareText({ number: props.frame.number, isHeart: isHeart(props.frame.x, props.frame.y, props.frame.size) }))
const link = computed(() => (import.meta.client ? frameLink(window.location.origin, config.app.baseURL, props.frame) : ''))
const { state: copied, copy } = useCopyLink(() => link.value)

// ---- the picture ----
// Kept as a file: the preview, the download and the share sheet all use it.
// iOS opens the share sheet only straight from a tap, so it is ready before.
const file = shallowRef<File | null>(null)
const preview = ref('')
const failed = ref(false)
const canShare = ref(false)
const note = ref('')
let gone = false
async function load() {
  failed.value = false
  try {
    const f = await picture(props.frame)
    if (gone) return
    file.value = f
    preview.value = URL.createObjectURL(f)
  } catch (err) {
    console.error('Loading the story card failed', err)
    failed.value = true
  }
}

async function share() {
  note.value = ''
  const f = file.value
  try {
    if (f && navigator.canShare?.({ files: [f] })) {
      // The picture alone: with extra text, iOS hides "Instagram Stories" from the share sheet.
      await navigator.share({ files: [f] })
    } else {
      await navigator.share({ title: 'The Living Wall', text: text.value, url: link.value })
    }
  } catch (err) {
    if ((err as DOMException).name !== 'AbortError') note.value = 'Sharing didn’t work here. Download the picture instead.'
  }
}
function download() {
  if (!preview.value) return
  const a = document.createElement('a')
  a.href = preview.value
  a.download = storyFileName(props.frame.id)
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// ---- the folio: whole device pixels per art pixel ----
const vp = ref({ w: 1440, h: 900, dpr: 1 })
const safe = ref(0)
const words = ref(0)
const lay = computed(() => postcardLayout(vp.value.w, vp.value.h, vp.value.dpr, props.mobile, words.value, safe.value))
const geo = computed(() => panelGeo(lay.value.w, lay.value.h))
const px = (art: number) => `${art * lay.value.k}px`
const folioStyle = computed(() => ({ left: `${lay.value.left}px`, top: `${lay.value.top}px`, width: px(lay.value.w), height: px(lay.value.h) }))
const artStyle = computed(() => ({ width: px(geo.value.cw), height: px(geo.value.ch) }))
const pageStyle = computed(() => ({
  left: px(lay.value.pad.side),
  top: px(lay.value.pad.top),
  width: px(lay.value.w - 2 * lay.value.pad.side),
  height: px(lay.value.h - lay.value.pad.top - lay.value.pad.bottom),
}))
const picStyle = computed(() => ({ width: px(lay.value.pic.w + 2 * CARD.rail), height: px(lay.value.pic.h + 2 * CARD.rail) }))
// The picture reaches an art pixel under the frame all round, so no gap shows.
const imageStyle = computed(() => ({ left: px(CARD.rail - 1), top: px(CARD.rail - 1), width: px(lay.value.pic.w + 2), height: px(lay.value.pic.h + 2) }))
const frameSize = computed(() => photoFrameSize(lay.value.pic.w, lay.value.pic.h))
const frameStyle = computed(() => ({ width: px(frameSize.value.w), height: px(frameSize.value.h) }))
// The boss keeps a finger-sized button on a phone, the drawing where it belongs.
const bossStyle = computed(() => {
  const { k, w } = lay.value
  return { left: `${(w - 11) * k - Math.max(0, 44 - 11 * k) / 2}px`, top: px(-4) }
})
const boss = spritePaths(BOSS, PEWTER)

const coverEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
const frameEl = ref<HTMLCanvasElement | null>(null)
function paint() {
  const c = coverEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  const f = frameEl.value?.getContext('2d')
  if (c) paintCover(c, geo.value)
  if (p) paintFolioPages(p, geo.value)
  if (f) paintPewterFrame(f, lay.value.pic.w, lay.value.pic.h)
}
// A canvas resized is cleared: painted again after.
watch(() => [lay.value.w, lay.value.h, lay.value.pic.h], () => nextTick(paint))

// ---- measuring, keys, focus ----
const probeEl = ref<HTMLElement | null>(null)
const wordsEl = ref<HTMLElement | null>(null)
const folioEl = ref<HTMLElement | null>(null)
function measure() {
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }
  safe.value = probeEl.value ? Number.parseFloat(getComputedStyle(probeEl.value).paddingBottom) || 0 : 0
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return
  e.preventDefault()
  emit('close')
}
// The tap that skipped the finale ends here, where the postcard has just come: it is not meant for it.
let since = 0
function guard(e: MouseEvent) {
  if (performance.now() - since > 400) return
  e.preventDefault()
  e.stopPropagation()
}

let ro: ResizeObserver | null = null
let before: HTMLElement | null = null
onMounted(() => {
  since = performance.now()
  canShare.value = typeof navigator.share === 'function'
  measure()
  ro = new ResizeObserver(() => { words.value = wordsEl.value?.offsetHeight ?? 0 })
  if (wordsEl.value) {
    words.value = wordsEl.value.offsetHeight
    ro.observe(wordsEl.value)
  }
  nextTick(paint)
  before = document.activeElement as HTMLElement | null
  folioEl.value?.focus({ preventScroll: true })
  window.addEventListener('resize', measure)
  window.addEventListener('keydown', onKey, true)
  void load()
})
onBeforeUnmount(() => {
  gone = true
  ro?.disconnect()
  window.removeEventListener('resize', measure)
  window.removeEventListener('keydown', onKey, true)
  if (preview.value) URL.revokeObjectURL(preview.value)
  if (before?.isConnected) before.focus({ preventScroll: true })
})
</script>

<template>
  <div class="pc" :class="{ 'pc--phone': mobile }" :style="{ '--p': `${lay.k}px` }" @click.capture="guard">
    <span ref="probeEl" class="pc__probe" aria-hidden="true" />
    <div class="pc__scrim" aria-hidden="true" @click="emit('close')" />
    <section ref="folioEl" class="pc__folio" role="dialog" aria-modal="true" aria-labelledby="pc-title" tabindex="-1" :style="folioStyle">
      <canvas ref="coverEl" class="pc__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />
      <canvas ref="pagesEl" class="pc__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

      <div class="pc__page" :style="pageStyle">
        <figure class="pc__pic" :style="picStyle">
          <img v-if="preview" class="pc__image" :src="preview" :alt="`Story card of ${frame.name}. ${text}`" :style="imageStyle">
          <div v-else class="pc__image pc__blank" :style="imageStyle" role="status">
            <template v-if="failed">
              <p class="bk__small">The card didn’t load.</p>
              <button type="button" class="bk__chip" @click="load">Try again</button>
            </template>
            <template v-else>
              <HeartArt class="pc__heart" :height="70" />
              <p class="bk__small">Drawing your card…</p>
            </template>
          </div>
          <canvas ref="frameEl" class="pc__frame" :width="frameSize.w" :height="frameSize.h" :style="frameStyle" aria-hidden="true" />
        </figure>

        <div class="pc__side">
          <div ref="wordsEl" class="pc__words">
            <template v-if="fresh">
              <h2 id="pc-title" class="bk__h">You’re on the wall. Forever.</h2>
              <p class="bk__lead">Post your card to your story and let friends find you here.</p>
            </template>
            <template v-else>
              <h2 id="pc-title" class="bk__h">Share your frame</h2>
              <p class="bk__lead"><b class="pc__name">{{ frame.name }}</b><template v-if="frame.number"> · Heartbeat <span class="bk__num">{{ hashNum(frame.number) }}</span></template></p>
            </template>

            <button v-if="canShare" type="button" class="bk__cta pc__go" :aria-disabled="!preview && !failed" @click="(preview || failed) && share()"><BookIcon icon="share" /> Share</button>
            <button v-else type="button" class="bk__cta pc__go" :aria-disabled="!preview" @click="download"><BookIcon icon="down" /> Download</button>
            <div class="pc__chips">
              <button v-if="canShare" type="button" class="bk__chip" :aria-disabled="!preview" @click="download"><BookIcon icon="down" /> Download</button>
              <button type="button" class="bk__chip" @click="copy"><BookIcon icon="copy" /> {{ copied === 'copied' ? 'Link copied' : 'Copy link' }}</button>
            </div>
            <input v-if="copied === 'shown'" class="bk__ink pc__link" :value="link" readonly aria-label="The link to your frame" @focus="($event.target as HTMLInputElement).select()">
            <p v-if="note" class="bk__small bk__small--bad" role="status">{{ note }}</p>
            <p v-else-if="!mobile" class="bk__small">The link opens the wall right at {{ fresh ? 'your' : 'this' }} frame.</p>

            <p v-if="fresh" class="bk__notice pc__key">
              There are no accounts: your key is what keeps this frame yours.
              <NuxtLink :to="meLink('key')" class="bk__link">Save your key</NuxtLink>
            </p>
          </div>
        </div>
      </div>

      <button type="button" class="pc__boss" :style="bossStyle" aria-label="Close" title="Close (Esc)" @click="emit('close')">
        <svg class="pc__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in boss" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
      </button>
    </section>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
/* Measured in art pixels: --p is one of them in CSS px (canvas/postcard.ts). Over the wall, its cards and the book. */
.pc { position: fixed; inset: 0; z-index: calc(var(--z-sheet) + 2); }
.pc__probe { position: absolute; padding-bottom: env(safe-area-inset-bottom, 0px); visibility: hidden; }
.pc__scrim { position: absolute; inset: 0; background: rgba(7, 5, 10, 0.64); }
.pc__folio { position: absolute; outline: none; font-family: 'Pixelify Sans', var(--font); font-variant-ligatures: none; font-size: max(13px, calc(3.75 * var(--p))); color: #EDE3E5; }
.pc__art { position: absolute; left: calc(-1 * var(--p)); top: calc(-1 * var(--p)); image-rendering: pixelated; pointer-events: none; }

/* The picture beside the words; a phone: over them. */
.pc__page { position: absolute; display: flex; gap: calc(9 * var(--p)); }
.pc__pic { position: relative; flex: none; margin: 0; }
.pc__image { position: absolute; display: block; object-fit: cover; }
.pc__blank { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(3 * var(--p)); padding: calc(3 * var(--p)); text-align: center; background: #120A0E; }
.pc__heart { opacity: 0.55; animation: pc-beat 1.6s steps(6, end) infinite; }
@keyframes pc-beat {
  0%, 40%, 100% { transform: scale(1); }
  15% { transform: scale(1.12); }
}
.pc__frame { position: absolute; left: 0; top: 0; image-rendering: pixelated; pointer-events: none; }
.pc__side { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #5E424B transparent; }
.pc__words { margin-block: auto; display: flex; flex-direction: column; gap: calc(3 * var(--p)); padding: 4px; }
.pc__name { font-family: var(--font); font-weight: 600; color: #EDE3E5; overflow-wrap: anywhere; }
.pc__go { margin-top: calc(2 * var(--p)); }
.pc__chips { display: flex; gap: calc(2 * var(--p)); }
.pc__chips .bk__chip { flex: 1; padding-inline: calc(2 * var(--p)); }
.pc__chips [aria-disabled='true'] { opacity: 0.5; cursor: default; }
.pc__link { font-size: 13px; }
.pc__key { margin-top: calc(3 * var(--p)); }

.pc--phone .pc__page { flex-direction: column; align-items: center; gap: 0; overflow-y: auto; scrollbar-width: none; }
.pc--phone .pc__side { flex: none; width: 100%; overflow: visible; }
.pc--phone .pc__words { margin: 0; padding: 12px 4px 0; gap: 10px; text-align: center; }
.pc--phone .pc__go { margin-top: 2px; min-height: 48px; }
.pc--phone .pc__chips .bk__chip { min-height: 44px; }
.pc--phone .pc__key { margin-top: 0; text-align: left; }

/* Close: a pewter boss on the top-right corner, as on the cards. */
.pc__boss {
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
.pc__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.pc__boss:hover { color: #CF312A; }
.pc__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }

/* Sliding out and away (the Transition in pages/index.vue). */
.pc-enter-active .pc__scrim { transition: opacity 0.4s var(--ease); }
.pc-enter-active .pc__folio { transition: transform 0.6s cubic-bezier(0.22, 1.12, 0.36, 1); }
.pc-leave-active .pc__scrim { transition: opacity 0.24s var(--ease); }
.pc-leave-active .pc__folio { transition: transform 0.26s cubic-bezier(0.5, 0, 0.8, 0.4); }
.pc-enter-from .pc__scrim, .pc-leave-to .pc__scrim { opacity: 0; }
.pc-enter-from .pc__folio, .pc-leave-to .pc__folio { transform: translateY(105vh); }

/* Effects off or less motion asked for: it is simply there. */
:global(.rm-calm .pc__folio), :global(.rm-calm .pc__scrim) { transition: none !important; transform: none !important; }
:global(.rm-calm .pc__heart) { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .pc__folio, .pc__scrim { transition: none !important; transform: none !important; }
  .pc__heart { animation: none; }
}
</style>
