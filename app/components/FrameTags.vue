<script setup lang="ts">
// The zone of a frame, in the zone's colour, then its tags: Founder, first
// wave, first in zone, last spot, lucky number, heart neighbour.
// clickable: tags the filter bar has (not the zone, not First wave) filter the wall.
// compact: tags shrink to their icon (feed and search rows).
import { framePills, type FramePill } from '~/shared/tags'
import type { TagId } from '~/shared/wall'

const props = withDefaults(defineProps<{
  frame: { number: number | null; x: number; y: number; size: number }
  clickable?: boolean
  compact?: boolean
}>(), { clickable: false, compact: false })
const emit = defineEmits<{ filter: [tag: TagId] }>()

const { milestones } = usePricing()

const pills = computed(() => framePills(props.frame, milestones.value))

function onClick(e: MouseEvent, p: FramePill) {
  if (!props.clickable || !p.filter) return
  e.stopPropagation()
  emit('filter', p.filter)
}

const hint = (p: FramePill) => props.clickable && p.filter ? `${p.title} · show all on the wall` : p.title
</script>

<template>
  <span class="tags" :class="{ 'tags--compact': compact }">
    <component
      :is="clickable && p.filter ? 'button' : 'span'"
      v-for="(p, i) in pills"
      :key="p.key"
      :type="clickable && p.filter ? 'button' : undefined"
      class="tag"
      :class="{ 'tag--icon': compact && i > 0 }"
      :style="{ '--tag': p.color }"
      :title="hint(p)"
      :aria-label="compact && i > 0 ? p.label : undefined"
      @click="onClick($event, p)"
    >
      <span class="tag__icon" aria-hidden="true">{{ p.icon }}</span>
      <span v-if="!(compact && i > 0)">{{ p.label }}</span>
    </component>
  </span>
</template>

<style scoped>
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tags--compact { gap: 4px; flex-wrap: nowrap; }
.tag {
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border: 0;
  background: none;
  color: var(--tag);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.tag__icon { font-size: 10px; }
/* A pixel chip: border and fill clipped to rounder steps (like .chip). */
.tag::before, .tag::after { content: ''; position: absolute; z-index: -1; pointer-events: none; clip-path: var(--px-round); }
.tag::before { inset: 0; z-index: -2; background: color-mix(in srgb, var(--tag) 45%, #160D11); }
.tag::after { inset: 2px; background: color-mix(in srgb, var(--tag) 14%, #160D11); clip-path: var(--px-round-in); }
.tag--icon { padding: 2px 5px; }
.tags--compact .tag { font-size: 10px; padding-top: 0; padding-bottom: 0; }
button.tag { cursor: pointer; transition: background 0.15s; }
button.tag:hover::after { background: color-mix(in srgb, var(--tag) 26%, #160D11); }
button.tag:focus-visible { outline: none; }
button.tag:focus-visible::before { background: var(--tag); }
</style>
