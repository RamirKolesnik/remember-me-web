<script setup lang="ts">
import { PIXEL_ICONS, pixelPath } from '~/shared/pixelIcons'

// The logo mark: a pixel heart on a dark tile with stepped corners. It beats
// at the wall's resting pace, once every 10 seconds.
const d = pixelPath(PIXEL_ICONS.heart)
</script>

<template>
  <svg class="mark" width="32" height="32" viewBox="-2 -2 16 16" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <path d="M-1 -2h14v1h1v14h-1v1h-14v-1h-1v-14h1z" fill="#1F0A10" />
    <path class="mark__heart" :d="d" fill="#E5453A" />
  </svg>
</template>

<style scoped>
.mark { flex: none; }
.mark__heart { transform-origin: 6px 6px; animation: mark-beat 10s infinite; }
@keyframes mark-beat {
  0%, 6%, 100% { transform: scale(1); }
  1.5% { transform: scale(1.14); }
  3.5% { transform: scale(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .mark__heart { animation: none; }
}
:global(.rm-calm) .mark__heart { animation: none; }
</style>
