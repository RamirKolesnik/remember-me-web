<script setup lang="ts">
import { guestLink, meLink } from '~/shared/profileBook'
import type { RankLight, RankRow } from '~/shared/ranks'

// One line of the ranks' ledger: the place (wax for the first three), the
// flag or the photo, the name, dots, the number. A buyer's turns to their
// profile (the visitor's own to the Profile tab); a country lights up on the
// wall, a community is flown to.
const props = defineProps<{ row: RankRow; unit: string }>()
const emit = defineEmits<{ light: [l: RankLight] }>()

const NuxtLink = resolveComponent('NuxtLink')
const fmt = (n: number) => n.toLocaleString('en-US')
const wax = computed(() => (props.row.place <= 3 ? { kind: 'place' as const, n: props.row.place as 1 | 2 | 3 } : null))
const title = computed(() => `${props.row.name}: ${fmt(props.row.value)} ${props.unit}. ${props.row.handle ? `Open @${props.row.handle}` : 'Show on the wall'}`)
</script>

<template>
  <component
    :is="row.handle ? NuxtLink : 'button'"
    v-bind="row.handle ? { to: row.mine ? meLink() : guestLink(row.handle) } : { type: 'button' }"
    class="rl"
    :class="{ 'rl--mine': row.mine }"
    :title="title"
    @click="row.light && emit('light', row.light)"
  >
    <span class="rl__place">
      <PixelSprite v-if="wax" :sprite="wax" />
      <span :class="wax ? 'sr-only' : 'bk__num'">{{ fmt(row.place) }}</span>
    </span>
    <span v-if="row.flag" class="rl__flag"><span class="fi" :class="`fi-${row.flag.toLowerCase()}`" aria-hidden="true" /></span>
    <span v-else class="rl__pic" :style="{ background: row.color }" aria-hidden="true">
      <img v-if="row.photoUrl" :src="row.photoUrl" alt="" loading="lazy">
      <template v-else>{{ row.initials }}</template>
    </span>
    <span class="rl__name">{{ row.name }}</span>
    <i class="rl__dots" aria-hidden="true" />
    <b class="rl__value bk__num">{{ fmt(row.value) }}</b>
  </component>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.rl {
  flex: none;
  display: flex;
  align-items: center;
  gap: calc(2 * var(--p));
  width: 100%;
  min-height: max(36px, calc(13 * var(--p)));
  padding: 0 calc(1.5 * var(--p)) 0 0;
  border: 0;
  font: inherit;
  text-align: left;
  text-decoration: none;
  color: #EDE3E5;
  background: none;
  cursor: pointer;
}
.rl:hover { background: #1F1419; color: #EDE3E5; }
.rl--mine, .rl--mine:hover { background: #2C1D24; box-shadow: inset var(--p) 0 0 #CF312A; }
.rl:focus-visible { outline: 2px solid #EE6A55; outline-offset: -2px; }
.rl__place { flex: none; display: flex; justify-content: center; width: calc(15 * var(--p)); min-width: 40px; font-size: max(13px, calc(3.5 * var(--p))); color: #B3A3A7; }
.rl__flag { flex: none; display: block; padding: 2px; background: #07050A; font-size: max(14px, calc(5 * var(--p))); line-height: 1; }
.rl__flag .fi { display: block; }
.rl__pic {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: max(24px, calc(8.5 * var(--p)));
  height: max(24px, calc(8.5 * var(--p)));
  border: 2px solid #07050A;
  overflow: hidden;
  font-family: var(--font-pixel);
  font-weight: 900;
  font-size: max(11px, calc(3.25 * var(--p)));
  color: #FFFFFF;
  background: #3A2830;
}
.rl__pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
.rl__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font); font-weight: 600; font-size: max(13px, calc(3.6 * var(--p))); }
.rl__dots { flex: 1; min-width: calc(4 * var(--p)); height: 2px; margin-top: 0.5em; background: repeating-linear-gradient(90deg, rgba(238, 106, 85, 0.35) 0 2px, transparent 2px 6px); }
.rl__value { flex: none; font-size: max(13px, calc(3.75 * var(--p))); color: #EE6A55; }
/* A phone's page is narrow: a long name takes two lines; the narrowest have no dots. */
@media (max-width: 759px) {
  .rl__name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; line-height: 1.15; overflow-wrap: anywhere; }
}
@media (max-width: 374px) {
  .rl { gap: 6px; padding-right: 0; }
  .rl__place { width: calc(13 * var(--p)); min-width: 0; }
  .rl__name { flex: 1; }
  .rl__dots { display: none; }
}
</style>
