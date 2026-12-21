<script setup lang="ts">
import { formatShare, wallFill } from '~/shared/stats'
import { formatUsd } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText, unlockText } from '~/shared/news'
import { buyLink } from '~/shared/buy'
import { HEART_PLAIN, LOCK, spritePaths } from '~/canvas/folio'

// The Prices tab of the wall panel: how full the wall is, each zone's price
// and its five price steps (ribbons in grooves, PixelBar), what opens next,
// and the way in. Since 21.12.2026 on the leather folio's page: the folio's
// words in Pixelify Sans, numbers in Inter (NumText; the pixel font's 5 looks
// like an S). Hovering a zone lights it on the wall; a click (or tap) zooms to it.
const emit = defineEmits<{ highlight: [zoneId: number | null]; fit: [zoneId: number] }>()

const { frames } = useWall()
const { pricing } = usePricing()

const fill = computed(() => wallFill(frames.value))
// The heart's pace (bpm) moved to the top of the Live tab on 09.12.2026.
const fmt = (n: number) => n.toLocaleString('en-US')
/** Under a tenth of a step left at this price: say it louder. */
const isHot = (left: number, capacity: number) => left > 0 && left <= capacity / 50
/** Every cell of the zone is taken: a grey veil and a SOLD OUT stamp. */
const isSoldOut = (sold: number, capacity: number) => sold >= capacity
const sprites = {
  lock: spritePaths(LOCK, { '#': '#8F7D84' }),
  heart: spritePaths(HEART_PLAIN, { '#': '#FFFFFF' }),
}
</script>

<template>
  <section class="stats" aria-label="How full the wall is">
    <div class="stats__total">
      <div class="stats__row">
        <span class="stats__title">Wall filled</span>
        <b class="stats__share">{{ formatShare(fill.taken, fill.total) }}</b>
      </div>
      <PixelBar
        :share="fill.taken / fill.total"
        :segments="1"
        role="progressbar"
        aria-label="Whole wall"
        :aria-valuenow="fill.taken"
        aria-valuemin="0"
        :aria-valuemax="fill.total"
        :aria-valuetext="`${fmt(fill.taken)} of ${fmt(fill.total)} cells taken`"
      />
      <p class="stats__note">
        <span><b class="stats__n">{{ fmt(frames.length) }}</b> frames</span>
        <span><b class="stats__n">{{ fmt(fill.total - fill.taken) }}</b> left</span>
      </p>
    </div>

    <hr class="stats__rule">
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
            <svg width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path v-for="p in sprites.lock" :key="p.fill" :d="p.d" :fill="p.fill" /></svg>
            Wave <NumText :text="String(z.zone.wave)" />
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
          <NumText :text="z.open ? nextStepText(z) : unlockText(pricing, z.zone.wave)" />
        </span>
        <span v-if="isSoldOut(z.sold, z.zone.capacity)" class="stats__stamp" aria-hidden="true">Sold out</span>
      </li>
    </ul>

    <hr class="stats__rule">
    <NuxtLink :to="buyLink()" class="stats__cta">
      <svg class="stats__heart" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path v-for="p in sprites.heart" :key="p.fill" :d="p.d" :fill="p.fill" /></svg>
      Immortalize yourself
    </NuxtLink>
  </section>
</template>

<style scoped>
.stats { display: flex; flex-direction: column; gap: 14px; }
.stats__total { display: flex; flex-direction: column; gap: 6px; }
.stats__row { display: flex; align-items: center; gap: 8px; }
.stats__title { font-size: 15px; }
.stats__share { margin-left: auto; font: 600 18px var(--font); color: #EE6A55; }
.stats__note { margin: 0; display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #B3A3A7; white-space: nowrap; }
.stats__n { font: 600 12px var(--font); color: #EDE3E5; }
.stats__rule { width: 100%; margin: 0; border: 0; border-top: 2px solid #4E1D23; }
/* The zones: a row each, lit on the wall while the pointer is on it. */
.stats__zones { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.stats__item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: calc(100% + 16px);
  margin: 0 -8px;
  padding: 4px 8px 6px;
  border: 2px solid transparent;
  cursor: pointer;
}
.stats__item:hover { background: #2C1D24; border-color: #CF312A; }
.stats__item:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
.stats__zone { display: flex; align-items: center; gap: 8px; font-size: 15px; }
.stats__zone i { flex: none; width: 14px; height: 14px; border: 2px solid #07050A; }
.stats__price { margin-left: auto; font: 600 16px var(--font); color: #EDE3E5; }
.stats__lock { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #B3A3A7; }
.stats__lock svg { flex: none; display: block; }
.stats__next { font-size: 13px; line-height: 1.4; color: #B3A3A7; }
.stats__next :deep(.num) { color: #EDE3E5; }
.stats__next--hot, .stats__next--hot :deep(.num) { color: #FFD27A; }
.stats__closed .stats__zone { color: #B3A3A7; }
/* Sold out: a grey veil over the row and a SOLD OUT stamp across it. */
.stats__item--sold > :not(.stats__stamp) { filter: grayscale(1); opacity: 0.45; }
.stats__stamp {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 1;
  transform: translate(-50%, -50%) rotate(-8deg);
  padding: 3px 8px 2px;
  border: 2px solid #EE6A55;
  font: 400 24px/1 'Jacquard 12', var(--font);
  letter-spacing: 0.04em;
  white-space: nowrap;
  color: #EE6A55;
  background: rgba(23, 14, 18, 0.8);
  pointer-events: none;
}
/* The way in: the book's red pixel button. */
.stats__cta {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 50px;
  color: #FFFFFF;
  background: #07050A;
  font-size: 17px;
  font-weight: 600;
  text-shadow: 0 2px 0 #8E1F1A;
  text-decoration: none;
  clip-path: polygon(4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px), 0 4px, 4px 4px);
}
.stats__cta::before {
  content: '';
  position: absolute;
  inset: 4px;
  z-index: -1;
  background: linear-gradient(180deg, #E8564A 0 4px, #CF312A 4px calc(100% - 8px), #8E1F1A calc(100% - 8px));
}
.stats__cta:hover::before { background: linear-gradient(180deg, #F06A5C 0 4px, #E0453A 4px calc(100% - 8px), #9E261E calc(100% - 8px)); }
.stats__cta:active { transform: translateY(2px); }
.stats__cta:focus-visible { outline: 2px solid #FFFFFF; outline-offset: -8px; }
.stats__heart { flex: none; display: block; filter: drop-shadow(0 2px 0 #8E1F1A); }
@media (max-width: 720px) {
  .stats__item { padding: 8px; }
}
</style>
