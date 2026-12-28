<script setup lang="ts">
import { BOSS, PEWTER, spritePaths } from '~/canvas/folio'
import type { DeedSound } from '~/canvas/heartFx'
import { lerp } from '~/canvas/motion'
import { paintRod, paintSheet, poseAt, ROLL, RODS, rollThick, SCROLL, scrollLayout, sheetSize, type ScrollMove, type ScrollPose } from '~/canvas/scroll'
import { paintTools, paintWax, SEAL_ART, SEAL_CUES, SEAL_T, sealAt, waxKey, type Relief } from '~/canvas/seal'

// The scroll itself, whatever is written on it (the purchase, PurchaseScroll.vue;
// a community's charter, CommunityScroll.vue): a sheet of parchment between two
// turned rods that comes in rolled up over the wall and unrolls. A sheet longer
// than the screen runs from one rod to the other. `low` rolls it up at the
// bottom edge while the wall is used; `turn()` rolls it up, lets the words
// change and unrolls it again; `signed` puts red wax and a stamp on it
// (canvas/seal.ts), then it rolls up, goes and says `sealed`. Only the art and
// the moves are here; the numbers are canvas/scroll.ts.
const props = withDefaults(defineProps<{
  /** It is wanted. When that ends the scroll rolls up, goes and says `closed`. */
  open: boolean
  /** The id of the title on it, and what the button that puts it away says. */
  titled: string
  away: string
  low?: boolean
  /** What it is for while it lies rolled up. */
  lowLabel?: string
  signed?: boolean
  relief?: Relief
  /** The seal is on it already, cold. */
  stamped?: boolean
  /** Little is written on it: one column on any screen. */
  short?: boolean
  /** Where on the sheet the seal goes: that element's middle. */
  sealOn: () => HTMLElement | null | undefined
}>(), { low: false, lowLabel: '', signed: false, relief: 'heart', stamped: false, short: false })
const emit = defineEmits<{
  /** Rolled up and gone. */
  closed: []
  /** The visitor puts it away (the boss, Esc, beside it). */
  close: []
  /** It lies open for the first time. */
  begin: []
  /** Sealed and gone. */
  sealed: []
  sound: [kind: DeedSound]
}>()

// ---- sizes: whole device pixels per art pixel ----
const vp = ref({ w: 1440, h: 900, dpr: 1 })
const safe = ref(0)
/** How tall the words are, CSS px, and how tall they were while they were being filled in. */
const words = ref(0)
const filled = ref(0)
watch([words, () => props.signed], ([h, s]) => { if (!s) filled.value = h })
const lay = computed(() => scrollLayout(vp.value.w, vp.value.h, vp.value.dpr, props.short))
const long = computed(() => Math.max(2 * SCROLL.thick, Math.ceil(words.value / lay.value.k - 1e-6)))
/** How much of the sheet shows between the rods once it is unrolled. */
const full = computed(() => Math.min(long.value, lay.value.maxH))
const paper = computed(() => sheetSize(lay.value.w, long.value))
const snap = (v: number) => Math.round(v * vp.value.dpr) / vp.value.dpr
const px = (art: number) => `${art * lay.value.k}px`
const left = computed(() => snap((vp.value.w - lay.value.w * lay.value.k) / 2))
/** The canvas of the sealing's tools: the whole screen, on the sheet's own grid of art pixels. */
const stage = computed(() => {
  const { k } = lay.value
  return { x: Math.ceil(left.value / k) + 1, y: Math.ceil(vp.value.h / k) + 1, w: Math.ceil(vp.value.w / k) + 3, h: 2 * Math.ceil(vp.value.h / k) + 2 }
})
const styles = computed(() => ({
  box: { left: `${left.value}px`, width: px(lay.value.w) },
  window: { left: px(-SCROLL.fin), width: px(paper.value.w) },
  sheet: { width: px(paper.value.w), height: px(paper.value.h) },
  words: { left: px(SCROLL.fin), width: px(lay.value.w) },
  rod: { left: px(-SCROLL.fin), top: px(-SCROLL.axis), width: px(paper.value.w), height: px(SCROLL.rodH) },
  tools: { left: px(-stage.value.x), top: px(-stage.value.y), width: px(stage.value.w), height: px(stage.value.h) },
  label: { bottom: px(-SCROLL.shut - SCROLL.thick / 2 - 0.5), minHeight: px(SCROLL.thick + 1) },
}))

const probeEl = ref<HTMLElement | null>(null)
const scrimEl = ref<HTMLElement | null>(null)
const boxEl = ref<HTMLElement | null>(null)
const windowEl = ref<HTMLElement | null>(null)
const wordsEl = ref<HTMLElement | null>(null)
const paperEl = ref<HTMLCanvasElement | null>(null)
const topEl = ref<HTMLCanvasElement | null>(null)
const footEl = ref<HTMLCanvasElement | null>(null)
const waxEl = ref<HTMLCanvasElement | null>(null)
const toolsEl = ref<HTMLCanvasElement | null>(null)
const boss = spritePaths(BOSS, PEWTER)

function measure() {
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }
  safe.value = probeEl.value ? Number.parseFloat(getComputedStyle(probeEl.value).paddingBottom) || 0 : 0
}
function paintPaper() {
  const ctx = paperEl.value?.getContext('2d')
  if (ctx) paintSheet(ctx, lay.value.w, long.value, lay.value.kind === 'phone' ? 5 : 8)
}
// A canvas resized is cleared: everything is drawn again after.
watch([() => lay.value.k, () => lay.value.w, long, vp], () => nextTick(() => {
  paintPaper()
  rods = ''
  wake()
}))

// ---- the moves ----
const pose: ScrollPose = { open: 0, come: 0, low: 0 }
/** `full`, a little behind when the deed gets longer or shorter while it lies open. */
let shown = 0
/** How far the sheet has run up over the upper rod, art px. */
let run = 0
let shake = { x: 0, y: 0 }
let move: { kind: ScrollMove; t0: number; from: ScrollPose; done: (arrived: boolean) => void } | null = null
let raf = 0
let last = 0
/** It lies open and still: it can be read, written on and sealed. */
const unrolled = ref(false)

/** Starts a move; true once it is over, false when another one took its place. */
function go(kind: ScrollMove): Promise<boolean> {
  move?.done(false)
  unrolled.value = false
  return new Promise((done) => {
    // Nothing moves: it is simply there, or gone.
    move = { kind, t0: isCalm() ? -Infinity : performance.now(), from: { ...pose }, done }
    if (isCalm()) tick(performance.now())
    else wake()
  })
}
function wake() {
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(tick)
}
function tick(now: number) {
  cancelAnimationFrame(raf)
  raf = 0
  let more = false
  if (move) {
    const m = move, all = ROLL[m.kind].all, t = Math.min(now - m.t0, all)
    Object.assign(pose, poseAt(m.kind, t, m.from))
    if (t < all) more = true
    else {
      move = null
      m.done(true)
    }
  }
  const gap = full.value - shown
  if (gap) {
    shown = Math.abs(gap) < 0.6 || pose.open < 0.2 || isCalm() ? full.value : shown + gap * (1 - Math.exp(-Math.min(50, now - last) / 70))
    more = true
  }
  if (seal) more = stepSeal(now) || more
  last = now
  place()
  if (more && !raf) raf = requestAnimationFrame(tick)
}

let rods = ''
/** Puts the scroll where its pose says, and turns the rods. */
function place() {
  const { k, w } = lay.value, { h } = vp.value
  const cut = Math.round(lerp(SCROLL.shut, shown, pose.open))
  const mid = (h - (RODS.above + cut + RODS.below) * k) / 2 + RODS.above * k
  const low = h - safe.value - (SCROLL.shut + RODS.low) * k
  const y = lerp(h + (RODS.above + 2) * k, lerp(mid, low, pose.low), pose.come)
  if (boxEl.value) boxEl.value.style.transform = `translate(${shake.x * k}px, ${snap(y) + shake.y * k}px)`
  if (windowEl.value) windowEl.value.style.height = `${cut * k}px`
  if (footEl.value) footEl.value.style.transform = `translateY(${cut * k}px)`
  if (scrimEl.value) scrimEl.value.style.opacity = String(Math.min(1, pose.come * 1.2) * (1 - pose.low))
  // The sheet lies on the wall behind the rods: rolling off one, it turns it downwards.
  const thick = [rollThick(run / long.value), rollThick((long.value - run - cut) / long.value)] as const
  const key = [w, run, cut, ...thick.map(Math.round)].join()
  if (key === rods) return
  rods = key
  const top = topEl.value?.getContext('2d'), foot = footEl.value?.getContext('2d')
  if (top) paintRod(top, w, thick[0], -run, true)
  if (foot) paintRod(foot, w, thick[1], -run - cut, false)
}
function onScroll() {
  run = Math.round((windowEl.value?.scrollTop ?? 0) / lay.value.k)
  wake()
}

async function enter() {
  emit('sound', 'roll')
  if (!(await go('open'))) return
  unrolled.value = true
  emit('begin')
  showStamped()
}
async function leave() {
  putDown()
  if (pose.come) {
    emit('sound', 'roll')
    if (!(await go('shut'))) return
  }
  emit('closed')
}
watch(() => props.open, (o) => { void (o ? enter() : leave()) })
watch(() => props.low, async (p) => {
  if (!props.open) return
  emit('sound', 'roll')
  if (!(await go(p ? 'low' : 'back')) || p) return
  unrolled.value = true
  boxEl.value?.focus({ preventScroll: true })
})

/** Rolls it up to its ribbons, waits while the words change, and unrolls it again. */
let turning = false
async function turn(change: () => Promise<void>) {
  if (turning) return
  if (!unrolled.value) return change()
  turning = true
  emit('sound', 'roll')
  if (await go('turn')) {
    if (windowEl.value) windowEl.value.scrollTop = 0
    await change()
    await nextTick()
    if (props.open && await go('again')) unrolled.value = true
  }
  turning = false
}
defineExpose({ turn })

// ---- the seal ----
let seal: { t0: number; still: boolean; cue: number; x: number; y: number; wax: string } | null = null
/** Where the wax goes on the sheet, art px. */
const waxAt = ref<{ x: number; y: number } | null>(null)
const waxStyle = computed(() => (waxAt.value
  ? { left: px(SCROLL.fin + waxAt.value.x - SEAL_ART.span / 2), top: px(waxAt.value.y - SEAL_ART.span / 2), width: px(SEAL_ART.span), height: px(SEAL_ART.span) }
  : { display: 'none' }))
/** The heart in the seal has beaten: the sheet says so. */
const sealedNow = ref(false)
watch([() => props.signed, unrolled], ([s, u]) => { if (s && u && !seal) void stamp() }, { immediate: true, flush: 'post' })

/** Puts the wax's canvas over the seal's place; returns how far down the box the sheet begins, art px. */
function spot(at: HTMLElement, sheet: HTMLElement): number {
  const { k } = lay.value, a = at.getBoundingClientRect(), b = sheet.getBoundingClientRect(), c = boxEl.value!.getBoundingClientRect()
  // The seal's own middle is a pixel further down and to the right than its canvas's.
  waxAt.value = { x: Math.round((a.left + a.width / 2 - b.left) / k) - 1, y: Math.round((a.top + a.height / 2 - b.top) / k) - 1 }
  return Math.round((b.top - c.top) / k)
}
/** A sheet sealed long ago: its wax is simply there. */
async function showStamped() {
  const at = props.sealOn(), sheet = wordsEl.value
  if (!props.stamped || !at || !sheet) return
  spot(at, sheet)
  await nextTick()
  const wax = waxEl.value?.getContext('2d')
  if (wax) paintWax(wax, SEAL_ART.span / 2, SEAL_ART.span / 2, sealAt(SEAL_T.end), props.relief)
}
// Longer or shorter words move the place of the seal: the old one goes with it.
watch([words, () => lay.value.k], () => { if (!seal && unrolled.value) void showStamped() }, { flush: 'post' })

async function stamp() {
  const win = windowEl.value, at = props.sealOn(), sheet = wordsEl.value
  if (!win || !at || !sheet) return emit('sealed')
  const still = isCalm()
  // A phone's sheet is longer than the screen: its foot, where the seal goes, comes up first.
  const end = win.scrollHeight - win.clientHeight
  if (Math.abs(end - win.scrollTop) > 2) {
    win.scrollTo({ top: end, behavior: still ? 'auto' : 'smooth' })
    for (let i = 0; i < 20 && Math.abs(end - win.scrollTop) > 2; i++) await new Promise((r) => setTimeout(r, 50))
  }
  if (!props.signed || !unrolled.value) return
  const y = spot(at, sheet)
  await nextTick()
  seal = {
    // A moment to see the deed signed; with nothing moving, the seal is there at once and stays as long as it takes to look at it.
    t0: performance.now() + (still ? 1600 - SEAL_T.end : 450),
    still,
    cue: still ? SEAL_CUES.findIndex(([, kind]) => kind === 'stamp') : 0,
    x: waxAt.value!.x + stage.value.x,
    y: y + waxAt.value!.y + stage.value.y,
    wax: '',
  }
  wake()
}
function stepSeal(now: number): boolean {
  const s = seal!, t = now - s.t0, look = sealAt(s.still ? SEAL_T.end : t)
  const wax = waxEl.value?.getContext('2d'), tools = toolsEl.value?.getContext('2d')
  const key = waxKey(look)
  if (wax && key !== s.wax) {
    s.wax = key
    paintWax(wax, SEAL_ART.span / 2, SEAL_ART.span / 2, look, props.relief)
  }
  if (tools) paintTools(tools, s.x, s.y, look)
  shake = { x: Math.round(look.shake * Math.sin(t / 11)), y: Math.round(look.shake * Math.cos(t / 14)) }
  while (s.cue < SEAL_CUES.length && t >= SEAL_CUES[s.cue]![0]) emit('sound', SEAL_CUES[s.cue++]![1])
  if (s.still || t >= SEAL_T.beat) sealedNow.value = true
  if (t < SEAL_T.end) return true
  void finish()
  return false
}
/** The stick and the stamp are gone, whatever they were doing. */
function putDown() {
  seal = null
  shake = { x: 0, y: 0 }
  toolsEl.value?.getContext('2d')?.clearRect(0, 0, stage.value.w, stage.value.h)
}
/** Sealed: it rolls up and goes, and the finale may begin. */
async function finish() {
  putDown()
  emit('sound', 'roll')
  if (await go('shut')) emit('sealed')
}
/** A tap or a key while it is being sealed: the seal is there at once, and the scroll goes. */
function skip() {
  const s = seal
  if (!s || performance.now() - s.t0 < 300) return
  const wax = waxEl.value?.getContext('2d')
  if (wax) paintWax(wax, SEAL_ART.span / 2, SEAL_ART.span / 2, sealAt(SEAL_T.end), props.relief)
  sealedNow.value = true
  void finish()
}
function onTap(e: MouseEvent) {
  if (!props.signed) return
  e.preventDefault()
  e.stopPropagation()
  skip()
}

// ---- keys, focus ----
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || !props.open) return
  if (props.signed) {
    if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (!e.repeat) skip()
  } else if (e.key === 'Escape' && !e.repeat) {
    e.preventDefault()
    emit('close')
  }
}
let ro: ResizeObserver | null = null
let before: HTMLElement | null = null
onMounted(() => {
  measure()
  ro = new ResizeObserver(() => { words.value = wordsEl.value?.offsetHeight ?? 0 })
  if (wordsEl.value) ro.observe(wordsEl.value)
  before = document.activeElement as HTMLElement | null
  window.addEventListener('resize', measure)
  window.addEventListener('keydown', onKey, true)
  // The words are measured as this screen lays them out, the sheet cut to them, and then it unrolls.
  void nextTick(async () => {
    words.value = wordsEl.value?.offsetHeight ?? 0
    await nextTick()
    paintPaper()
    boxEl.value?.focus({ preventScroll: true })
    if (props.open) void enter()
    else void leave()
  })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  move?.done(false)
  ro?.disconnect()
  window.removeEventListener('resize', measure)
  window.removeEventListener('keydown', onKey, true)
  if (before?.isConnected) before.focus({ preventScroll: true })
})
</script>

<template>
  <div class="ps" :class="[`ps--${lay.kind}`, { 'ps--low': low }]" :style="{ '--p': `${lay.k}px` }" @click.capture="onTap">
    <span ref="probeEl" class="ps__probe" aria-hidden="true" />
    <div ref="scrimEl" class="ps__scrim" aria-hidden="true" @click="emit('close')" />
    <section
      ref="boxEl"
      class="ps__box"
      :role="low ? 'region' : 'dialog'"
      :aria-modal="low ? undefined : true"
      :aria-labelledby="low ? undefined : titled"
      :aria-label="low ? lowLabel : undefined"
      tabindex="-1"
      :style="styles.box"
    >
      <div ref="windowEl" class="ps__window" :style="styles.window" :inert="low || undefined" @scroll.passive="onScroll">
        <div class="ps__sheet" :style="styles.sheet">
          <canvas ref="paperEl" class="ps__art" :width="paper.w" :height="paper.h" aria-hidden="true" />
          <div ref="wordsEl" class="ps__words" :style="styles.words">
            <slot :lay="lay" :tall="filled" :sealed="sealedNow" />
          </div>
          <canvas ref="waxEl" class="ps__wax" :width="SEAL_ART.span" :height="SEAL_ART.span" :style="waxStyle" aria-hidden="true" />
        </div>
      </div>
      <canvas ref="topEl" class="ps__rod" :width="paper.w" :height="SCROLL.rodH" :style="styles.rod" aria-hidden="true" />
      <canvas ref="footEl" class="ps__rod" :width="paper.w" :height="SCROLL.rodH" :style="styles.rod" aria-hidden="true" />

      <button v-if="!signed && !low" type="button" class="ps__boss" :aria-label="away" title="Close (Esc)" @click="emit('close')">
        <svg class="ps__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in boss" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
      </button>

      <!-- Rolled up at the edge of the screen: what is said there. -->
      <div v-if="low" class="ps__label" :style="styles.label"><slot name="low" /></div>

      <canvas v-if="signed" ref="toolsEl" class="ps__tools" :width="stage.w" :height="stage.h" :style="styles.tools" aria-hidden="true" />
    </section>
  </div>
</template>

<style scoped>
/* Everything on the scroll is measured in art pixels: --p is one of them in
   CSS px (canvas/scroll.ts). Where it is and how far unrolled is written
   straight into the styles by place(). */
.ps { position: fixed; inset: 0; z-index: calc(var(--z-sheet) + 1); overflow: hidden; pointer-events: none; }
.ps__probe { position: absolute; padding-bottom: env(safe-area-inset-bottom, 0px); visibility: hidden; }
.ps__scrim { position: absolute; inset: 0; opacity: 0; background: rgba(7, 5, 10, 0.64); pointer-events: auto; }
.ps--low .ps__scrim { pointer-events: none; }
.ps__box { position: absolute; top: 0; outline: none; pointer-events: auto; transform: translateY(100vh); will-change: transform; font-family: 'Pixelify Sans', var(--font); font-variant-ligatures: none; }
.ps__window {
  position: absolute;
  top: 0;
  height: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}
.ps__sheet { position: relative; overflow: hidden; }
.ps__art { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; pointer-events: none; }
.ps__words { position: absolute; top: 0; }
.ps__wax { position: absolute; image-rendering: pixelated; pointer-events: none; }
.ps__rod { position: absolute; image-rendering: pixelated; pointer-events: none; }
.ps__tools { position: absolute; image-rendering: pixelated; pointer-events: none; }

/* Close: a pewter boss where the upper rod's end begins. */
.ps__boss {
  position: absolute;
  right: calc(-3 * var(--p) - max(0px, 44px - 11 * var(--p)) / 2);
  top: calc(-6 * var(--p) - max(0px, 44px - 12 * var(--p)) / 2);
  min-width: 44px;
  min-height: 44px;
  width: calc(11 * var(--p));
  height: calc(12 * var(--p));
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: #241A1F;
  background: transparent;
  cursor: pointer;
}
.ps__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.ps__boss:hover { color: #CF312A; }
.ps__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }

/* A slip of parchment on the roll while the wall picks. */
.ps__label {
  position: absolute;
  inset-inline: 0;
  margin-inline: auto;
  display: flex;
  align-items: center;
  gap: 16px;
  width: max-content;
  max-width: 100%;
  padding: 0 calc(4 * var(--p)) var(--p);
  border: var(--p) solid #07050A;
  box-sizing: border-box;
  font-size: 16px;
  line-height: 1.2;
  color: #2B1510;
  background: linear-gradient(180deg, #FFF1D0 0 var(--p), #EBD5AF var(--p) calc(100% - var(--p)), #B58B60 calc(100% - var(--p)));
  background-clip: padding-box;
}
.ps--phone .ps__label { width: calc(100% - 4 * var(--p)); gap: 10px; padding-inline: 10px 8px; font-size: 14px; }
</style>
