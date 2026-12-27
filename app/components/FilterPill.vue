<script setup lang="ts">
import type { LitGlyph } from '~/shared/lit'

// What is lit up on the wall right now (a tag, a country, a community or My),
// with a cross to clear it. Shown under the header only while a filter is on;
// picking one happens in Find (⌘K), a country also in the Countries panel.
// Since 21.12.2026 it is a red ribbon like the book's cloth, notched at both ends.
defineProps<{ glyph?: LitGlyph | null; flag?: string | null; label: string; count: number }>()
const emit = defineEmits<{ clear: [] }>()
const fmt = (n: number) => n.toLocaleString('en-US')
</script>

<template>
  <button type="button" class="rib" aria-pressed="true" :title="`${label} are lit up on the wall. Click to clear.`" @click="emit('clear')">
    <span v-if="flag" class="rib__flag"><span class="fi" :class="`fi-${flag.toLowerCase()}`" aria-hidden="true" /></span>
    <UiIcon v-else-if="glyph === 'community'" icon="people" :size="24" class="rib__people" />
    <TagGlyph v-else-if="glyph" :glyph="glyph" color="#FFFFFF" shade="#8E1F1A" />
    <span class="rib__label" :class="{ 'rib__label--people': glyph === 'community' }">{{ label }}</span>
    <b class="rib__n">{{ fmt(count) }}</b>
    <UiIcon icon="close" :size="12" class="rib__x" />
  </button>
</template>

<style scoped>
/* Placed by the page (.lit in pages/index.vue), which also makes it the pseudo-elements' box. */
.rib {
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 24px);
  height: 44px;
  padding: 0 34px 2px 36px;
  border: 0;
  font-family: 'Pixelify Sans', var(--font);
  font-size: 15px;
  color: #FFFFFF;
  text-shadow: 0 2px 0 #8E1F1A;
  white-space: nowrap;
  background: none;
  cursor: pointer;
}
/* The ribbon: a black edge, then the red face, both with notched ends. */
.rib::before, .rib::after { content: ''; position: absolute; inset: 0; pointer-events: none; }
.rib::before { z-index: -2; background: #07050A; clip-path: polygon(0 0, 100% 0, calc(100% - 16px) 50%, 100% 100%, 0 100%, 16px 50%); }
.rib::after {
  z-index: -1;
  background: linear-gradient(180deg, #E8564A 0 7px, #CF312A 7px calc(100% - 9px), #8E1F1A calc(100% - 9px));
  clip-path: polygon(4px 4px, calc(100% - 4px) 4px, calc(100% - 19px) 50%, calc(100% - 4px) calc(100% - 4px), 4px calc(100% - 4px), 19px 50%);
}
.rib:hover::after { filter: brightness(1.1); }
.rib:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.rib__flag { flex: none; display: flex; padding: 2px; background: #07050A; }
.rib__flag .fi { width: 24px; height: 18px; display: block; }
.rib__people { flex: none; filter: drop-shadow(0 2px 0 #8E1F1A); }
.rib__label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
/* A community's name is written by people: Inter, like every name people give. */
.rib__label--people { font: 600 15px var(--font); }
.rib__n { font: 600 14px var(--font); }
.rib__x { flex: none; margin-left: 4px; filter: drop-shadow(0 2px 0 #8E1F1A); }
</style>
