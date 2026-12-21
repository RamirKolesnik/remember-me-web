<script setup lang="ts">
import { BAR_SEGMENTS, segmentWidth } from '~/shared/pixelBar'

// A progress bar as a ribbon in a groove cut into the page (21.12.2026, the
// panel's leather folio): the zones' price steps in Prices, a groove a step,
// the current one framed; the leaders in Countries and Communities, one
// groove. The ribbon's colour comes from the parent, --bar-fill or `color`
// (red by default); its lit top and shaded bottom are mixed from it.
withDefaults(defineProps<{
  /** How full, 0..1. */
  share: number
  segments?: number
  /** A segment to frame: the zone's current price step. */
  now?: number | null
  /** The fill colour, when the parent doesn't set --bar-fill. */
  color?: string
}>(), { segments: BAR_SEGMENTS, now: null, color: undefined })
</script>

<template>
  <span class="pbar" :style="[{ gridTemplateColumns: `repeat(${segments}, 1fr)` }, color ? { '--bar-fill': color } : {}]">
    <span v-for="i in segments" :key="i" class="pbar__seg" :class="{ 'pbar__seg--now': i - 1 === now }">
      <i :style="{ width: segmentWidth(share, i - 1, segments) }" />
    </span>
  </span>
</template>

<style scoped>
.pbar { display: grid; gap: 4px; --rc: var(--bar-fill, #CF312A); }
/* The groove: dark, its top wall in shadow, its bottom edge catching the light. */
.pbar__seg {
  position: relative;
  display: block;
  height: 10px;
  background: #140C10;
  box-shadow: inset 0 2px 0 #07050A, inset 0 -2px 0 #3A2930, inset 2px 0 0 #07050A, inset -2px 0 0 #07050A;
}
/* The current price step. */
.pbar__seg--now { outline: 2px solid #EE6A55; outline-offset: 2px; }
/* The ribbon, its end cut in a notch. */
.pbar__seg i {
  position: absolute;
  left: 2px;
  top: 2px;
  height: 6px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--rc) 75%, #FFFFFF) 0 2px, var(--rc) 2px 4px, color-mix(in srgb, var(--rc) 65%, #000000) 4px);
  clip-path: polygon(0 0, 100% 0, calc(100% - min(4px, 50%)) 50%, 100% 100%, 0 100%);
}
</style>
