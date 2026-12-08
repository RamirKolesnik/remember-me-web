<script setup lang="ts">
import { formatUsd } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText } from '~/shared/news'

// The price that rises soonest, as one small chip in the header:
// "● $29 → $39 in 1,972". `long` adds the zone and "spots" (phones, where it
// has a row of its own). It replaces the old rotating strip under the header.
const props = withDefaults(defineProps<{ long?: boolean }>(), { long: false })
const { pricing } = usePricing()

const fmt = (n: number) => n.toLocaleString('en-US')
const zone = computed(() => {
  const p = pricing.value
  if (!p) return null
  return [...p.zones]
    .filter((z) => z.open && z.leftAtPrice > 0)
    .sort((a, b) => a.leftAtPrice / a.zone.capacity - b.leftAtPrice / b.zone.capacity)[0] ?? null
})
const tier = computed(() => (zone.value ? tierOf(zone.value.zone.id) : null))
const next = computed(() => {
  const z = zone.value
  if (!z) return ''
  if (z.nextPriceCents === null) return `last price · ${fmt(z.leftAtPrice)} left`
  return `→ ${formatUsd(z.nextPriceCents)} in ${fmt(z.leftAtPrice)}${props.long ? (z.leftAtPrice === 1 ? ' spot' : ' spots') : ''}`
})
const title = computed(() => (zone.value && tier.value ? `${tier.value.name} ${formatUsd(zone.value.priceCents)} now · ${nextStepText(zone.value)}` : ''))
</script>

<template>
  <NuxtLink v-if="zone && tier" to="/immortalize" class="price" :title="title" :aria-label="title">
    <i class="price__dot" :style="{ background: tier.accent }" aria-hidden="true" />
    <span v-if="long" class="price__zone">{{ tier.name }}</span>
    <b>{{ formatUsd(zone.priceCents) }}</b>
    <span class="price__next">{{ next }}</span>
  </NuxtLink>
</template>

<style scoped>
.price {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--heart) 35%, transparent);
  border-radius: var(--r-pill);
  background: rgba(11, 7, 9, 0.6);
  color: var(--ink);
  font-size: var(--fs-sm);
  text-decoration: none;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.price:hover { color: var(--ink); border-color: var(--heart); }
.price b { font-weight: 600; }
.price__dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.price__next { color: var(--muted); }
</style>
