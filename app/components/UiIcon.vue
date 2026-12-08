<script setup lang="ts">
import { PIXEL_ICONS, pixelPath, pixelSize, type IconName } from '~/shared/pixelIcons'

// One set of pixel icons for the whole site, drawn on a 12×12 grid like the
// wall (shared/pixelIcons.ts). The size snaps to 12, 24, 36… so every pixel
// stays sharp. Decorative: the button around it carries the label.
export type { IconName }

const props = withDefaults(defineProps<{ icon: IconName; size?: number }>(), { size: 24 })
const px = computed(() => pixelSize(props.size))
const d = computed(() => pixelPath(PIXEL_ICONS[props.icon]))
</script>

<template>
  <svg :width="px" :height="px" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <path :d="d" fill="currentColor" />
  </svg>
</template>
