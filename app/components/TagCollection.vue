<script setup lang="ts">
// Every tag a frame can have: the ones this profile holds light up with the
// frames that earned them; the rest are empty slots saying how to get them.
import { collectionOf } from '~/shared/pulse'
import { TAG_STYLE } from '~/shared/tags'
import type { TagId } from '~/shared/wall'

const props = defineProps<{ frames: { id: number; number: number | null; x: number; y: number; size: number }[] }>()
const { milestones } = usePricing()

const HINTS: Record<TagId, string> = {
  'founder': 'One of the first 1,000 frames',
  'lucky': 'A number like #777, #2000 or #1234',
  'heart-neighbour': 'One of 52 spots touching the heart',
  'first-wave': 'Bought before the second wave opens',
  'first-in-zone': 'The first frame when a zone opens',
  'last-spot': 'The spot that sells out a zone',
}

const slots = computed(() => collectionOf(props.frames, milestones.value))
const have = computed(() => slots.value.filter((s) => s.numbers.length).length)
const list = (ns: number[]) => {
  const shown = ns.slice(0, 3).map((n) => `#${n.toLocaleString('en-US')}`).join(', ')
  return ns.length > 3 ? `${shown} +${ns.length - 3}` : shown
}
</script>

<template>
  <section class="coll" aria-labelledby="coll-title">
    <div>
      <h2 id="coll-title">Collection</h2>
      <span class="coll__sub">{{ have }} of {{ slots.length }} tags</span>
    </div>
    <ul>
      <li
        v-for="s in slots"
        :key="s.id"
        class="slot"
        :class="{ 'slot--on': s.numbers.length }"
        :style="{ '--tag': TAG_STYLE[s.id].color }"
      >
        <span class="slot__icon" aria-hidden="true">{{ TAG_STYLE[s.id].icon }}</span>
        <b>{{ s.label }}</b>
        <span class="slot__what">{{ s.numbers.length ? list(s.numbers) : HINTS[s.id] }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.coll {
  padding: 20px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background: var(--paper);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
h2 { margin: 0 0 2px; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 19px; }
.coll__sub { font-size: 13px; color: var(--muted); }
ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.slot {
  padding: 14px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line-strong);
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.slot__icon { font-size: 22px; line-height: 1; color: #6E5F66; }
.slot b { font-size: 15px; font-weight: 600; color: var(--muted); }
.slot__what { font-size: 12px; line-height: 1.4; color: var(--muted); overflow-wrap: anywhere; }
.slot--on {
  border: 0; --ring: color-mix(in srgb, var(--tag) 45%, transparent);
  background: color-mix(in srgb, var(--tag) 12%, transparent);
}
.slot--on .slot__icon, .slot--on b { color: var(--tag); }
.slot--on .slot__what { color: var(--ink-2); }
@media (max-width: 400px) {
  ul { grid-template-columns: minmax(0, 1fr); }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.coll) { position: relative; }
.coll { isolation: isolate; }
.coll::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.slot) { position: relative; }
.slot { isolation: isolate; }
.slot::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
