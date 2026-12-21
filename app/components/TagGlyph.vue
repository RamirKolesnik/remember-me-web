<script setup lang="ts">
import { GLYPHS, type GlyphId } from '~/shared/glyphs'
import { pixelPath } from '~/shared/pixelIcons'

// A tag's pixel glyph (shared/glyphs.ts), 2 px per pixel, with a dark copy one
// pixel lower so it sits on any face: the leather Find, the lit ribbon.
// Decorative: the chip or row around it says what it is.
const props = withDefaults(defineProps<{ glyph: GlyphId; color: string; shade?: string }>(), { shade: '#07050A' })
const d = computed(() => pixelPath(GLYPHS[props.glyph]))
</script>

<template>
  <svg class="glyph" width="14" height="16" viewBox="0 0 7 8" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <path :d="d" :style="{ fill: shade }" transform="translate(0 1)" />
    <path :d="d" :style="{ fill: color }" />
  </svg>
</template>

<style scoped>
.glyph { flex: none; display: block; }
</style>
