<script setup lang="ts">
import { spriteSize } from '~/canvas/profileArt'

// The pewter frame with nobody in it yet: the ground with its dim heart, which
// beats now and then. For a profile with no frame, and one still on its way.
const props = defineProps<{
  /** The picture's side, art pixels. */
  photo: number
}>()
const box = computed(() => {
  const s = spriteSize({ kind: 'frame', photo: props.photo })
  return { width: `calc(${s.w} * var(--p))`, height: `calc(${s.h} * var(--p))` }
})
</script>

<template>
  <span class="ep" :style="box" aria-hidden="true">
    <PixelSprite class="ep__ground" :sprite="{ kind: 'ground', photo }" />
    <PixelSprite class="ep__frame" :sprite="{ kind: 'frame', photo }" />
  </span>
</template>

<style scoped>
.ep { position: relative; flex: none; display: block; }
.ep__ground { position: absolute; left: calc(5 * var(--p)); top: calc(5 * var(--p)); animation: ep-beat 10s linear infinite; }
.ep__frame { position: absolute; left: 0; top: 0; }
@keyframes ep-beat { 0%, 7%, 100% { filter: none; } 1.5% { filter: brightness(1.9); } 3.5% { filter: brightness(1.35); } }
:global(.rm-calm) .ep__ground { animation: none; }
@media (prefers-reduced-motion: reduce) { .ep__ground { animation: none; } }
</style>
