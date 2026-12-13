<script setup lang="ts">
import { formatShare, wallFill } from '~/shared/stats'
import { formatUsd } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText, unlockText } from '~/shared/news'

// Hovering a zone lights it on the wall; a click (or tap) zooms to it.
const emit = defineEmits<{ highlight: [zoneId: number | null]; fit: [zoneId: number] }>()

const { frames } = useWall()
const { pricing } = usePricing()

const fill = computed(() => wallFill(frames.value))
// The heart's pace (bpm) moved to the top of the Live tab on 09.12.2026.
const fmt = (n: number) => n.toLocaleString('en-US')
// A started bar never looks empty: anything taken gets at least a sliver.
const width = (taken: number, total: number) => (taken > 0 ? `max(3px, ${(taken / total) * 100}%)` : '0')
/** Under a tenth of a step left at this price: say it louder. */
const isHot = (left: number, capacity: number) => left > 0 && left <= capacity / 50
/** Every cell of the zone is taken: a grey veil and a SOLD OUT stamp. */
const isSoldOut = (sold: number, capacity: number) => sold >= capacity
</script>

<template>
  <section class="stats" aria-label="How full the wall is">
    <div class="stats__total">
      <div class="stats__row">
        <span class="stats__title">Wall filled</span>
        <b class="stats__share">{{ formatShare(fill.taken, fill.total) }}</b>
      </div>
      <div
        class="stats__bar stats__bar--total"
        role="progressbar"
        aria-label="Whole wall"
        :aria-valuenow="fill.taken"
        aria-valuemin="0"
        :aria-valuemax="fill.total"
        :aria-valuetext="`${fmt(fill.taken)} of ${fmt(fill.total)} cells taken`"
      >
        <i :style="{ width: width(fill.taken, fill.total) }" />
      </div>
      <p class="stats__note">
        <span>{{ fmt(frames.length) }} frames</span>
        <span>{{ fmt(fill.total - fill.taken) }} left</span>
      </p>
    </div>

    <ul v-if="pricing" class="stats__zones" aria-label="Prices by zone">
      <li
        v-for="z in pricing.zones"
        :key="z.zone.id"
        class="stats__item"
        :class="{ 'stats__closed': !z.open, 'stats__item--sold': isSoldOut(z.sold, z.zone.capacity) }"
        tabindex="0"
        :aria-label="`${tierOf(z.zone.id).name}${isSoldOut(z.sold, z.zone.capacity) ? ', sold out' : ''}: show on the wall`"
        @mouseenter="emit('highlight', z.zone.id)"
        @mouseleave="emit('highlight', null)"
        @focus="emit('highlight', z.zone.id)"
        @blur="emit('highlight', null)"
        @click="emit('fit', z.zone.id)"
        @keydown.enter.prevent="emit('fit', z.zone.id)"
      >
        <div class="stats__row">
          <span class="stats__zone"><i :style="{ background: tierOf(z.zone.id).accent }" />{{ tierOf(z.zone.id).name }}</span>
          <b v-if="z.open" class="stats__price">{{ formatUsd(z.priceCents) }}</b>
          <span v-else class="stats__lock">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            Wave {{ z.zone.wave }}
          </span>
        </div>
        <!-- Five price steps; the filled part is how much of the zone is sold. -->
        <PixelBar
          v-if="z.open"
          :share="z.sold / z.zone.capacity"
          :segments="z.zone.stepsCents.length"
          :now="z.step"
          :color="tierOf(z.zone.id).accent"
          role="progressbar"
          :aria-label="`${tierOf(z.zone.id).name} sold`"
          :aria-valuenow="z.sold"
          aria-valuemin="0"
          :aria-valuemax="z.zone.capacity"
          :aria-valuetext="`${formatShare(z.sold, z.zone.capacity)} sold, price step ${z.step + 1} of ${z.zone.stepsCents.length}`"
        />
        <span class="stats__next" :class="{ 'stats__next--hot': z.open && isHot(z.leftAtPrice, z.zone.capacity) }">
          {{ z.open ? nextStepText(z) : unlockText(pricing, z.zone.wave) }}
        </span>
        <span v-if="isSoldOut(z.sold, z.zone.capacity)" class="stats__stamp" aria-hidden="true">Sold out</span>
      </li>
    </ul>

    <hr class="stats__rule">
    <NuxtLink to="/immortalize" class="btn stats__cta">Immortalize yourself</NuxtLink>
  </section>
</template>

<style scoped>
.stats {
  width: 200px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.stats__total { display: flex; flex-direction: column; gap: 6px; }
.stats__row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.stats__title { font-size: 13px; font-weight: 600; color: var(--ink); }
.stats__share { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.02em; font-size: 22px; color: var(--ink); font-variant-numeric: tabular-nums; }
.stats__note {
  margin: 0;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.stats__bar {
  height: 4px;
  border-radius: 0; clip-path: var(--px-round);
  background: var(--line-soft);
  overflow: hidden;
}
.stats__bar i { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
.stats__bar--total { height: 8px; }
.stats__bar--total i { background: var(--heart); box-shadow: 0 0 8px var(--heart); }
/* Like the Countries / Communities rows: 2px out to the panel's edge, 7px 8px inside. */
.stats__zones {
  margin: 0 -2px;
  padding: 12px 0 0;
  border-top: 1px solid var(--line-soft);
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.stats__zones li { display: flex; flex-direction: column; gap: 5px; }
.stats__item { position: relative; padding: 7px 8px; border-radius: 0; clip-path: var(--px-soft); cursor: pointer; transition: background 0.15s; }
.stats__item:hover, .stats__item:focus-visible { background: var(--line-soft); outline: none; }
.stats__price { font-family: var(--font-pixel); font-size: 16px; font-weight: 800; letter-spacing: 0.02em; color: var(--ink); font-variant-numeric: tabular-nums; }
.stats__lock { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 600; color: var(--muted); }
.stats__next { font-size: 12px; line-height: 1.4; color: var(--muted); }
.stats__next--hot { color: var(--heart); font-weight: 600; }
.stats__closed .stats__zone { opacity: 0.6; }
.stats__zone { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--ink-2); }
.stats__zone i { width: 8px; height: 8px; border-radius: 0; border: 0; box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.12); }
.stats__pct { font-size: 11px; font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
/* Sold out: a grey veil over the row and a SOLD OUT stamp across it. */
.stats__item--sold > :not(.stats__stamp) { filter: grayscale(1); opacity: 0.45; }
.stats__item--sold::after { content: ''; position: absolute; inset: 0; background: rgba(120, 110, 115, 0.18); pointer-events: none; }
.stats__stamp {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 1;
  transform: translate(-50%, -50%) rotate(-8deg);
  padding: 3px 8px 2px;
  border: 2px solid var(--accent-ink);
  clip-path: var(--px-round-in);
  font-family: var(--font-pixel);
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.08em;
  line-height: 1;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--accent-ink);
  background: rgba(22, 13, 17, 0.55);
  pointer-events: none;
}
.stats__rule { width: 100%; margin: 0; border: 0; border-top: 1px solid var(--line-soft); }
.stats__cta { width: 100%; }
@media (max-width: 720px) {
  .stats { width: auto; }
  .stats__item { padding: 10px 8px; }
}
</style>
