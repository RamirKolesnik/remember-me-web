<script setup lang="ts">
import { BOSS, PEWTER, spritePaths } from '~/canvas/folio'
import { GUIDE, guideLayout, strips } from '~/canvas/guide'
import { paintRod, paintSheet, rollThick, SCROLL, sheetSize } from '~/canvas/scroll'

// The guide's scroll (28.12.2026): the purchase's parchment between two rods,
// as long as its words. Here the page itself scrolls: the upper rod stays at
// the top of the screen and the sheet rolls up on it, the lower one waits at
// the bottom (a phone: at the sheet's end) and lets it off. The sheet is
// drawn in strips as they come near the screen. The pewter boss on the upper
// rod is always at hand and leads back to the wall (the page takes Esc).
// Sizes: canvas/guide.ts.
const emit = defineEmits<{ /** Laid out for this screen: the chapters are where they will stay. */ ready: [] }>()

const boss = spritePaths(BOSS, PEWTER)
const vp = ref({ w: 1280, dpr: 1 })
const lay = computed(() => guideLayout(vp.value.w, vp.value.dpr))
const wordsPx = ref(0)
/** Measured and drawn. Until then it is out of sight: the page comes built for no screen in particular. */
const shown = ref(false)
const long = computed(() => Math.ceil(wordsPx.value / lay.value.k - 1e-6))
const cut = computed(() => strips(long.value))
const paper = computed(() => sheetSize(lay.value.w, long.value))
const px = (art: number) => `${art * lay.value.k}px`
const styles = computed(() => ({
  root: { '--p': px(1), '--w': String(lay.value.w), '--pad': String(lay.value.phone ? GUIDE.phonePad : GUIDE.pad), '--fin': String(SCROLL.fin), '--hold': String(GUIDE.hold) },
  rod: { width: px(paper.value.w), height: px(SCROLL.rodH), top: px(-SCROLL.axis), left: px(-SCROLL.fin) },
}))
const stripStyle = (s: { from: number; rows: number }) => ({ left: px(-SCROLL.fin), top: px(s.from), width: px(paper.value.w), height: px(s.rows) })

const sheetEl = ref<HTMLElement | null>(null)
const wordsEl = ref<HTMLElement | null>(null)
const topEl = ref<HTMLElement | null>(null)
const footEl = ref<HTMLElement | null>(null)
const topArt = ref<HTMLCanvasElement | null>(null)
const footArt = ref<HTMLCanvasElement | null>(null)

// ---- the strips ----
let near: IntersectionObserver | null = null
function paintStrip(el: HTMLCanvasElement) {
  const s = cut.value[Number(el.dataset.i)], ctx = el.getContext('2d')
  if (s && ctx) paintSheet(ctx, lay.value.w, long.value, lay.value.phone ? 5 : 8, s.from, s.rows)
}
/** Every strip again, each when it is near the screen. */
function repaint() {
  near?.disconnect()
  near = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue
      near?.unobserve(e.target)
      paintStrip(e.target as HTMLCanvasElement)
    }
  }, { rootMargin: '900px 0px' })
  for (const el of sheetEl.value?.querySelectorAll<HTMLCanvasElement>('.gs__strip') ?? []) near.observe(el)
}

// ---- the rods ----
let raf = 0
let rods = ''
function turn() {
  raf = 0
  const { k, w } = lay.value, a = topEl.value, b = footEl.value, s = sheetEl.value
  if (!a || !b || !s || !long.value) return
  const y = s.getBoundingClientRect().top
  const run = Math.max(0, Math.round((a.getBoundingClientRect().top - y) / k)), end = Math.round((b.getBoundingClientRect().top - y) / k)
  const thick = [rollThick(run / long.value), rollThick((long.value - end) / long.value)] as const
  const key = [w, k, run, end, ...thick.map(Math.round)].join()
  if (key === rods) return
  rods = key
  const up = topArt.value?.getContext('2d'), down = footArt.value?.getContext('2d')
  if (up) paintRod(up, w, thick[0], -run, true)
  if (down) paintRod(down, w, thick[1], -end, false)
}
const wake = () => { if (!raf) raf = requestAnimationFrame(turn) }

watch([() => lay.value.k, () => lay.value.w, long], () => nextTick(() => {
  repaint()
  rods = ''
  wake()
}))

function measure() {
  vp.value = { w: document.documentElement.clientWidth, dpr: window.devicePixelRatio || 1 }
}
let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  ro = new ResizeObserver(() => { wordsPx.value = wordsEl.value?.offsetHeight ?? 0 })
  if (wordsEl.value) ro.observe(wordsEl.value)
  window.addEventListener('resize', measure)
  window.addEventListener('scroll', wake, { passive: true })
  void nextTick(async () => {
    wordsPx.value = wordsEl.value?.offsetHeight ?? 0
    await nextTick()
    emit('ready')
    // The strips are drawn in the frame after this one.
    requestAnimationFrame(() => requestAnimationFrame(() => { shown.value = true }))
  })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  near?.disconnect()
  ro?.disconnect()
  window.removeEventListener('resize', measure)
  window.removeEventListener('scroll', wake)
})
</script>

<template>
  <div class="gs" :class="{ 'gs--phone': lay.phone, 'gs--marks': lay.marks, 'gs--wait': !shown }" :style="styles.root">
    <!-- What stands beside the sheet: under it, so its ribbons come out from behind. -->
    <div class="gs__side"><slot name="side" :lay="lay" /></div>
    <div class="gs__body">
      <div ref="topEl" class="gs__rod gs__rod--top">
        <canvas ref="topArt" :width="paper.w" :height="SCROLL.rodH" :style="styles.rod" aria-hidden="true" />
        <NuxtLink to="/" class="gs__boss" aria-label="Close the guide, back to the wall" title="Close (Esc)">
          <svg class="gs__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
            <path v-for="p in boss" :key="p.fill" :d="p.d" :fill="p.fill" />
          </svg>
        </NuxtLink>
      </div>
      <div ref="sheetEl" class="gs__sheet" :style="long ? { height: px(long) } : {}">
        <canvas
          v-for="(s, i) in cut"
          :key="i"
          class="gs__strip"
          :data-i="i"
          :width="paper.w"
          :height="s.rows"
          :style="stripStyle(s)"
          aria-hidden="true"
        />
        <div ref="wordsEl" class="gs__words"><slot :lay="lay" /></div>
      </div>
      <div ref="footEl" class="gs__rod gs__rod--foot" aria-hidden="true">
        <canvas ref="footArt" :width="paper.w" :height="SCROLL.rodH" :style="styles.rod" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Measured in art pixels: --p is one of them in CSS px (canvas/guide.ts). */
.gs {
  --ground: #07050A;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  padding: calc(13 * var(--p)) 0 calc(24 * var(--p));
}
/* The bookmarks need their room: on a narrower screen the sheet moves over. */
.gs--marks { grid-template-columns: minmax(172px, 1fr) auto minmax(calc(var(--fin) * var(--p)), 1fr); }
.gs--wait { visibility: hidden; }
.gs__side { grid-column: 1; min-width: 0; }
.gs__body { grid-column: 2; position: relative; width: calc(var(--w) * var(--p)); }
.gs__sheet { position: relative; }
.gs__strip { position: absolute; image-rendering: pixelated; pointer-events: none; }
.gs__words { position: relative; padding: calc(17 * var(--p)) calc(var(--pad) * var(--p)) calc(20 * var(--p)); }

/* A rod: its axis is where the sheet begins or ends. Held at the edge of the
   screen, the ground hides what of the sheet is already past it. */
.gs__rod { position: relative; z-index: 2; height: 0; pointer-events: none; }
.gs__rod canvas { position: absolute; image-rendering: pixelated; }
.gs__rod--top { position: sticky; top: calc(var(--hold) * var(--p)); }
.gs__rod--top::before {
  content: '';
  position: absolute;
  inset: calc(-1 * var(--hold) * var(--p)) calc(-1 * var(--fin) * var(--p)) 0;
  background: var(--ground);
}
.gs:not(.gs--phone) .gs__rod--foot { position: sticky; bottom: calc(15 * var(--p)); }
.gs:not(.gs--phone) .gs__rod--foot::before {
  content: '';
  position: absolute;
  inset: 0 calc(-1 * var(--fin) * var(--p)) calc(-15 * var(--p));
  background: var(--ground);
}
/* Close: the pewter boss of the purchase's scroll, where the rod's end begins. */
.gs__boss {
  position: absolute;
  right: calc(-3 * var(--p) - max(0px, 44px - 11 * var(--p)) / 2);
  top: calc(-6 * var(--p) - max(0px, 44px - 12 * var(--p)) / 2);
  min-width: 44px;
  min-height: 44px;
  width: calc(11 * var(--p));
  height: calc(12 * var(--p));
  display: grid;
  place-items: center;
  color: #241A1F;
  pointer-events: auto;
}
.gs__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.gs__boss:hover { color: #CF312A; }
.gs__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }
/* A low window: the words need all of it. */
@media (max-height: 620px) {
  .gs:not(.gs--phone) .gs__rod--foot { position: relative; bottom: auto; }
}
</style>
