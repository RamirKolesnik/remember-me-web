<script setup lang="ts">
import { BAR_SEGMENTS, segmentWidth } from '~/shared/pixelBar'

// A progress bar in segments with pixel corners at both ends (13.12.2026):
// the zones' price steps in Prices, the leaders in Countries and Communities.
// The fill colour comes from the parent: --bar-fill (default --accent-ink).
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
.pbar { display: grid; gap: 2px; }
/* 6px tall so the outer ends can take a 2px pixel corner (a 4px bar can't). */
.pbar__seg { position: relative; height: 6px; background: var(--line-soft); overflow: hidden; }
.pbar__seg:first-child { clip-path: polygon(0 2px, 2px 2px, 2px 0, 100% 0, 100% 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px)); }
.pbar__seg:last-child { clip-path: polygon(0 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 0 100%); }
/* One segment, no dividers (Countries, Communities): both ends rounded. */
.pbar__seg:only-child { clip-path: var(--px-round-in); }
/* The current step: a 1px frame drawn inside (an outline would be cut off by the ends' clip-path). */
.pbar__seg--now::after { content: ''; position: absolute; inset: 0; border: 1px solid rgba(255, 255, 255, 0.35); pointer-events: none; }
.pbar__seg i { display: block; height: 100%; background: var(--bar-fill, var(--accent-ink)); }
</style>
