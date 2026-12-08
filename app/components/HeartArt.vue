<script setup lang="ts">
import { HEART, HEART_ART, HEART_COLORS } from '~/shared/wall'

// The heart from the centre of the wall (HEART_ART), as a small SVG: one path
// per colour. Used for the logo, the "Back to the heart" button and the
// heart's card, so the heart looks the same everywhere. Decorative.
const props = withDefaults(defineProps<{ height?: number }>(), { height: 24 })
// Below one screen pixel per heart pixel, crisp edges would drop pixels at
// random; let the browser smooth it instead.
const crisp = computed(() => props.height >= HEART.h)
const width = computed(() => Math.round(props.height * HEART.w / HEART.h * 100) / 100)

const paths = Object.entries(HEART_COLORS).map(([ch, fill]) => {
  let d = ''
  HEART_ART.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === ch) d += `M${x} ${y}h1v1h-1z`
  })
  return { fill, d }
})
</script>

<template>
  <svg :width="width" :height="props.height" :viewBox="`0 0 ${HEART.w} ${HEART.h}`" :shape-rendering="crisp ? 'crispEdges' : 'auto'" aria-hidden="true" focusable="false">
    <path v-for="p in paths" :key="p.fill" :d="p.d" :fill="p.fill" />
  </svg>
</template>
