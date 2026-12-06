<script setup lang="ts">
// The card of a free cell, opened by a tap on it: its zone and price, and two
// ways to buy it — for yourself or as a gift.
import { formatUsd, zoneOfCell, zonePrice } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText, unlockText } from '~/shared/news'

const props = defineProps<{ cell: { x: number; y: number } }>()
const emit = defineEmits<{ close: [] }>()

const { pricing } = usePricing()
const { isFree } = useWall()

const zone = computed(() => zoneOfCell(props.cell.x, props.cell.y))
const tier = computed(() => tierOf(zone.value.id))
const now = computed(() => (pricing.value ? zonePrice(pricing.value, zone.value.id) : null))
const open = computed(() => now.value?.open ?? zone.value.wave === 1)
// Free on the wall, but someone may be paying for it right now.
const held = computed(() => !isFree(props.cell.x, props.cell.y, 1))
const at = computed(() => `${props.cell.x},${props.cell.y}`)
</script>

<template>
  <section class="spot" :style="{ '--accent': tier.accent }" aria-label="A free spot">
    <button type="button" class="spot__close btn btn--ghost btn--icon" aria-label="Close" @click="emit('close')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
    <div class="spot__top">
      <div class="spot__cell" aria-hidden="true" />
      <div class="spot__who">
        <span class="spot__tag">{{ held ? 'On hold right now' : 'Free spot' }}</span>
        <span class="spot__name">Cell ({{ cell.x }}, {{ cell.y }})</span>
        <span class="spot__zone"><i :style="{ background: tier.accent }" />{{ tier.name }}</span>
      </div>
    </div>

    <template v-if="!open">
      <p class="spot__note">This ring isn't on sale yet. <template v-if="pricing">{{ unlockText(pricing, zone.wave) }}.</template></p>
    </template>
    <template v-else-if="held">
      <p class="spot__note">Someone is paying for this spot. If they don't finish in 15 minutes, it's free again.</p>
    </template>
    <template v-else>
      <div v-if="now" class="spot__price">
        <b>{{ formatUsd(now.priceCents) }}</b>
        <span>{{ nextStepText(now) }}</span>
      </div>
      <div class="spot__actions">
        <NuxtLink :to="{ path: '/immortalize', query: { at } }" class="btn">Claim this spot</NuxtLink>
        <NuxtLink :to="{ path: '/immortalize', query: { at, gift: '1' } }" class="btn btn--ghost">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zm0 0c1.5-3 5-4 5-1.5S14 8 12 8z" /></svg>
          Gift this spot
        </NuxtLink>
      </div>
    </template>
  </section>
</template>

<style scoped>
.spot {
  position: relative;
  width: 320px;
  max-width: 100%;
  background: var(--panel);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
}
.spot__close { position: absolute; top: 8px; right: 8px; border: 0; }
.spot__top { display: flex; gap: 14px; align-items: center; padding-right: 40px; }
.spot__cell {
  width: 64px;
  height: 64px;
  flex-shrink: 0;
  border-radius: 10px;
  border: 2px dashed color-mix(in srgb, var(--accent) 70%, transparent);
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.spot__who { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.spot__tag { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
.spot__name { font-size: 17px; font-weight: 600; }
.spot__zone { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-2); }
.spot__zone i { width: 10px; height: 10px; border-radius: 3px; }
.spot__price { display: flex; flex-direction: column; gap: 2px; }
.spot__price b { font-family: var(--font-display); font-size: 24px; font-weight: 600; }
.spot__price span { font-size: 12px; color: var(--muted); }
.spot__note { margin: 0; font-size: 14px; line-height: 1.5; color: var(--ink-2); }
.spot__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.spot__actions .btn { flex: 1 1 120px; gap: 6px; }
</style>
