<script setup lang="ts">
import { paintInk, quillCursor } from '~/canvas/deedArt'
import { addPoint, HEART_MARK, inkTo, isMark, pointsOf, SIGN, type Stroke } from '~/shared/signature'

// Where the deed is signed: the pen follows the mouse or a finger over a slip
// of paper; "Sign with a heart" writes one instead (a key press does too). The
// signature is the buyer's gesture before paying, it goes nowhere from this
// browser (shared/signature.ts). `w`: the pad's width in art pixels; its ink is
// twice as fine as they are. The slot: the label over it.
const props = defineProps<{
  modelValue: readonly Stroke[]
  w: number
  /** The sealed deed: only shows it. */
  fixed?: boolean
  /** It was just asked for: it blinks. */
  led?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [s: Stroke[]]; pen: [] }>()

const h = computed(() => Math.round((props.w * SIGN.h) / SIGN.w))
const el = ref<HTMLCanvasElement | null>(null)
const cursor = ref('crosshair')
let ink: Stroke[] = []
let stroke: Stroke | null = null
let raf = 0

function paint(strokes: readonly Stroke[] = ink) {
  const ctx = el.value?.getContext('2d')
  if (ctx) paintInk(ctx, strokes)
}
function take() {
  ink = props.modelValue.map((s) => [...s])
  paint()
}
// Written here or not (the draft wiped, another deed): the pad shows what the deed has.
watch(() => props.modelValue, () => { if (!stroke && !raf) take() })
watch(() => props.w, () => nextTick(() => paint()))
onMounted(() => {
  cursor.value = quillCursor()
  take()
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

const save = () => emit('update:modelValue', ink.map((s) => [...s]))

// ---- the pen ----
let heardAt = 0
function hear() {
  const now = performance.now()
  if (now - heardAt < 90) return
  heardAt = now
  emit('pen')
}
function put(e: PointerEvent) {
  const r = el.value!.getBoundingClientRect()
  return !!stroke && pointsOf(ink) < SIGN.points
    && addPoint(stroke, ((e.clientX - r.left) / r.width) * SIGN.w, ((e.clientY - r.top) / r.height) * SIGN.h)
}
function down(e: PointerEvent) {
  if (props.fixed || e.button !== 0 || stroke) return
  e.preventDefault()
  stopMark()
  try { el.value!.setPointerCapture(e.pointerId) } catch { /* not a live pointer: carry on */ }
  if (isMark(ink)) ink = []
  stroke = []
  ink.push(stroke)
  put(e)
  hear()
  paint()
}
function move(e: PointerEvent) {
  if (!stroke) return
  // Every point of the hand, not one a frame: curves stay curves.
  const all = e.getCoalescedEvents?.() ?? []
  let moved = false
  for (const p of all.length ? all : [e]) moved = put(p) || moved
  if (!moved) return
  hear()
  paint()
}
function up() {
  if (!stroke) return
  stroke = null
  save()
}

// ---- the mark, and a clean pad ----
function stopMark() {
  cancelAnimationFrame(raf)
  raf = 0
}
function mark() {
  stopMark()
  ink = HEART_MARK.map((s) => [...s])
  save()
  if (isCalm()) {
    paint()
    return
  }
  const t0 = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / 560)
    paint(inkTo(HEART_MARK, k))
    if (k < 0.9) hear()
    raf = k < 1 ? requestAnimationFrame(step) : 0
  }
  raf = requestAnimationFrame(step)
}
function clear() {
  stopMark()
  ink = []
  paint()
  save()
}
const markEl = ref<HTMLButtonElement | null>(null)
defineExpose({ focus: () => markEl.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div class="sign" :class="{ 'sign--led': led, 'sign--fixed': fixed }" :style="{ width: `calc(${w} * var(--p))` }">
    <div class="sign__row">
      <slot />
      <template v-if="!fixed">
        <button v-if="modelValue.length" ref="markEl" type="button" class="sign__link" @click="clear">Clear</button>
        <button v-else ref="markEl" type="button" class="sign__link" @click="mark">Sign with a heart</button>
      </template>
    </div>
    <div class="sign__pad" :style="{ height: `calc(${h} * var(--p))` }">
      <span class="sign__x" aria-hidden="true">x</span>
      <span v-if="!modelValue.length && !fixed" class="sign__hint" aria-hidden="true">Sign here</span>
      <canvas
        ref="el"
        class="sign__ink"
        :width="2 * w"
        :height="2 * h"
        :style="{ cursor: fixed ? undefined : cursor }"
        role="img"
        :aria-label="modelValue.length ? 'Your signature' : 'Sign here with the mouse or a finger'"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
      />
    </div>
  </div>
</template>

<style scoped>
.sign { max-width: 100%; }
/* A slip of lighter paper like the deed's fields; signed, only the line is left. */
.sign__pad { position: relative; background: linear-gradient(180deg, #D9C096 0 2px, #F4E6CA 2px); outline: 2px solid #6B4328; outline-offset: -2px; }
.sign__pad:hover { outline-color: #2B1510; }
.sign--fixed .sign__pad { background: none; outline: 0; }
/* The line the name goes on. */
.sign__pad::before {
  content: '';
  position: absolute;
  left: calc(7 * var(--p));
  right: calc(4 * var(--p));
  bottom: calc(5 * var(--p));
  height: 2px;
  background: #B58B60;
}
.sign__x { position: absolute; left: calc(3 * var(--p)); bottom: calc(4 * var(--p)); font-family: 'Pixelify Sans', var(--font); font-size: max(15px, calc(4.5 * var(--p))); line-height: 1; color: #8E1F1A; }
.sign__hint { position: absolute; inset: 0; display: grid; place-items: center; padding-bottom: calc(2 * var(--p)); color: #8A6340; pointer-events: none; }
.sign__ink { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; touch-action: none; }
.sign__pad:hover .sign__hint { color: #55331F; }
.sign--fixed .sign__ink { cursor: default; }
/* Just asked for: like the deed's fields. */
.sign--led .sign__pad { animation: sign-led 0.9s steps(1, end); }
@keyframes sign-led {
  0%, 50% { outline: 4px solid #CF312A; outline-offset: -2px; }
  25%, 75%, 100% { outline: 2px solid #6B4328; }
}
:global(.rm-calm .sign--led .sign__pad) { animation: none; outline: 4px solid #CF312A; }
@media (prefers-reduced-motion: reduce) { .sign--led .sign__pad { animation: none; outline: 4px solid #CF312A; } }
.sign__row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; min-height: 1.4em; margin-bottom: var(--p); }
.sign__link {
  padding: 0;
  border: 0;
  font: inherit;
  font-size: max(13px, calc(3.5 * var(--p)));
  color: #7A1A16;
  text-decoration: underline;
  text-underline-offset: 3px;
  background: none;
  cursor: pointer;
}
/* A finger needs more room than the word takes; the pad lies over what reaches into it. */
.sign__link { position: relative; }
.sign__link::after { content: ''; position: absolute; inset: -12px -6px; }
.sign__link:hover { color: #B3261E; }
.sign__link:focus-visible { outline: 2px solid #8E1F1A; outline-offset: 2px; }
</style>
