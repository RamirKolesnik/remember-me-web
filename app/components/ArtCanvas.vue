<script setup lang="ts">
// A drawing of the deed (canvas/deedArt.ts): a canvas of w × h art pixels,
// scaled up by the --p round it without smoothing. `paint` draws it, again
// whenever `of` (what it shows) changes.
const props = defineProps<{ w: number; h: number; paint: (ctx: CanvasRenderingContext2D) => void; of?: string }>()
const el = ref<HTMLCanvasElement | null>(null)
const style = computed(() => ({ width: `calc(${props.w} * var(--p))`, height: `calc(${props.h} * var(--p))` }))

function draw() {
  const ctx = el.value?.getContext('2d')
  if (ctx) props.paint(ctx)
}
onMounted(draw)
// A new size clears the canvas: painted once the attributes are in.
watch(() => [props.w, props.h, props.of], () => nextTick(draw))
</script>

<template>
  <canvas ref="el" class="art" :width="w" :height="h" :style="style" aria-hidden="true" />
</template>

<style scoped>
.art { display: block; flex: none; image-rendering: pixelated; }
</style>
