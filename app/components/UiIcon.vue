<script setup lang="ts">
import { PIXEL_ICONS, SMALL_ICONS, pixelPath, pixelSize, type IconName } from '~/shared/pixelIcons'

// One set of pixel icons for the whole site (Pixelarticons, shared/pixelIcons.ts).
// The size snaps to 12, 24, 36… so every pixel stays sharp; at 12 px an icon
// uses its own 12×12 bitmap when it has one. Decorative: the button around it
// carries the label.
export type { IconName }

const props = withDefaults(defineProps<{ icon: IconName; size?: number }>(), { size: 24 })
const px = computed(() => pixelSize(props.size))
const small = computed(() => (px.value < 24 ? SMALL_ICONS[props.icon] : undefined))
const view = computed(() => (small.value ? '0 0 12 12' : '0 0 24 24'))
const d = computed(() => (small.value ? pixelPath(small.value) : PIXEL_ICONS[props.icon]))
</script>

<template>
  <svg :width="px" :height="px" :viewBox="view" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <path :d="d" fill="currentColor" />
  </svg>
</template>
