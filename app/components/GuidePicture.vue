<script setup lang="ts">
import { paintPicture, PICTURES, type PictureId } from '~/canvas/guideArt'

// A picture of the guide (canvas/guideArt.ts), w art pixels wide, scaled up by
// the scroll's --p. It moves only while it is on the screen, twelve pictures a
// second like old pixel games; with Effects off or less motion asked for it
// stands still. What it shows is said in `alt`.
const props = defineProps<{ id: PictureId; w: number; alt: string }>()
const FRAME_MS = 80

const el = ref<HTMLCanvasElement | null>(null)
const h = computed(() => PICTURES[props.id].h)
const style = computed(() => ({ width: `calc(${props.w} * var(--p))`, height: `calc(${h.value} * var(--p))` }))

let seen = false
let from = 0
let timer: ReturnType<typeof setTimeout> | null = null
function draw() {
  timer = null
  const ctx = el.value?.getContext('2d')
  if (!ctx) return
  const { loop, still } = PICTURES[props.id]
  const moves = loop > 0 && !isCalm()
  paintPicture(ctx, props.id, props.w, moves ? (performance.now() - from) % loop : still)
  if (moves && seen && !document.hidden) timer = setTimeout(draw, FRAME_MS)
}
function wake() {
  if (!timer) draw()
}
let io: IntersectionObserver | null = null
onMounted(() => {
  io = new IntersectionObserver(([e]) => {
    const was = seen
    seen = !!e?.isIntersecting
    // It begins when it is first looked at.
    if (seen && !was) from = performance.now()
    if (seen) wake()
  }, { threshold: 0.15 })
  if (el.value) io.observe(el.value)
  document.addEventListener('visibilitychange', wake)
  // The first picture waits for nobody: it is there before it is scrolled to.
  from = performance.now()
  draw()
})
onBeforeUnmount(() => {
  io?.disconnect()
  if (timer) clearTimeout(timer)
  document.removeEventListener('visibilitychange', wake)
})
// A new width clears the canvas.
watch(() => props.w, () => nextTick(draw))
</script>

<template>
  <canvas ref="el" class="gp" :width="w" :height="h" :style="style" role="img" :aria-label="alt" />
</template>

<style scoped>
.gp { display: block; flex: none; max-width: 100%; image-rendering: pixelated; }
</style>
