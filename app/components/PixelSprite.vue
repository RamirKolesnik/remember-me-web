<script setup lang="ts">
import { paintSprite, spriteSize, type Sprite } from '~/canvas/profileArt'

// One of the profile's pixel sprites (canvas/profileArt.ts): a canvas with
// one pixel per art pixel, scaled up by the book's --p without smoothing.
// `scale`: how many art pixels of the page one of the sprite's covers.
const props = withDefaults(defineProps<{ sprite: Sprite; scale?: number }>(), { scale: 1 })
const el = ref<HTMLCanvasElement | null>(null)
const size = computed(() => spriteSize(props.sprite))
const style = computed(() => ({
  width: `calc(${size.value.w * props.scale} * var(--p))`,
  height: `calc(${size.value.h * props.scale} * var(--p))`,
}))

function paint() {
  const ctx = el.value?.getContext('2d')
  if (ctx) paintSprite(ctx, props.sprite)
}
onMounted(paint)
// A new size clears the canvas: paint once the attributes are in.
watch(() => JSON.stringify(props.sprite), () => nextTick(paint))
</script>

<template>
  <canvas ref="el" class="spr" :width="size.w" :height="size.h" :style="style" aria-hidden="true" />
</template>

<style scoped>
.spr { display: block; flex: none; image-rendering: pixelated; }
</style>
