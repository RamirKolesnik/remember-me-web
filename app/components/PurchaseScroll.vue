<script setup lang="ts">
import type { DeedSound } from '~/canvas/heartFx'
import type { BuyMode } from '~/shared/buy'
import { tierOf } from '~/shared/tiers'
import { formatUsd } from '~/shared/wall'
import type { Purchase } from '~/composables/usePurchase'

// The purchase, an old contract over the wall (the owner's idea, 27.12.2026):
// a sheet of parchment between two turned rods (ParchmentScroll.vue) with the
// whole purchase on it (PurchaseDeed.vue). "Choose a cell on the wall" rolls it
// up at the bottom edge while the wall picks the cell; the other ribbon rolls
// it up and unrolls the other deed. Paid for (useDeed), red wax drips on it, a
// stamp leaves the wall's heart in it, it rolls up and goes, and the finale
// takes over.
const props = defineProps<{
  buy: Purchase
  /** The address asks for it, or a deed waits for its seal. When that ends the scroll rolls up, goes and says `closed`. */
  open: boolean
}>()
const emit = defineEmits<{ closed: []; sound: [kind: DeedSound] }>()
const { mode, placing, spot, zone, price, problem } = props.buy
const deed = useDeed()
const { signed } = deed
const sheet = ref<{ turn: (change: () => Promise<void>) => Promise<void> } | null>(null)
const words = ref<{ place: () => HTMLElement | null; begin: () => void } | null>(null)

/** The other ribbon: the sheet rolls up to it and unrolls again with the other deed. */
const turning = ref<BuyMode | null>(null)
async function turnTo(m: BuyMode) {
  if (turning.value || m === mode.value) return
  turning.value = m
  await sheet.value?.turn(() => props.buy.setMode(m))
  turning.value = null
}
/** Esc, the boss: from the edge of the screen back to the deed, from the deed away. */
function away() {
  if (placing.value) props.buy.unfold()
  else props.buy.close()
}

/** Rolled up at the edge: what the wall has picked. */
const picked = computed(() => {
  const s = spot.value
  if (problem.value) return [problem.value]
  if (!s || !zone.value) return ['Choose a free cell on the wall.']
  return [`Cell (${s.x}, ${s.y})`, [tierOf(zone.value.id).name, price.value === null ? '' : formatUsd(price.value)].filter(Boolean).join(' · ')]
})
</script>

<template>
  <ParchmentScroll
    ref="sheet"
    :open="open"
    titled="deed-title"
    away="Put the deed away"
    :low="placing"
    low-label="Choose a cell on the wall"
    :signed="!!signed"
    :seal-on="() => words?.place()"
    @begin="words?.begin()"
    @close="away"
    @sealed="deed.sealed()"
    @closed="emit('closed')"
    @sound="emit('sound', $event)"
  >
    <template #default="{ lay, tall, sealed }">
      <PurchaseDeed ref="words" :buy="buy" :signed="signed" :sealed="sealed" :kind="lay.kind" :w="lay.w" :k="lay.k" :turning="turning" :tall="tall" @side="turnTo" @pen="emit('sound', 'pen')" />
    </template>
    <template #low>
      <p class="low__picked" role="status"><span v-for="line in picked" :key="line"><NumText :text="line" /></span></p>
      <button v-if="picked.length > 1" type="button" class="low__use" @click="buy.unfold()">Use this cell</button>
      <button type="button" class="low__back" aria-label="Back to the deed" @click="buy.unfold()">Back<span class="low__more"> to the deed</span></button>
    </template>
  </ParchmentScroll>
</template>

<style scoped>
.low__picked { min-width: 0; margin: 0; text-wrap: balance; }
.low__picked span + span::before { content: ' · '; }
.low__use {
  flex: none;
  min-height: 40px;
  padding: 0 14px;
  border: 2px solid #07050A;
  font: inherit;
  font-weight: 600;
  color: #FFFFFF;
  text-shadow: 0 2px 0 #8E1F1A;
  white-space: nowrap;
  background: linear-gradient(180deg, #E8564A 0 2px, #CF312A 2px calc(100% - 4px), #8E1F1A calc(100% - 4px));
  cursor: pointer;
}
.low__use:hover { background: linear-gradient(180deg, #F06A5C 0 2px, #E0453A 2px calc(100% - 4px), #9E261E calc(100% - 4px)); }
.low__back { flex: none; min-height: 40px; padding: 0; border: 0; font: inherit; color: #7A1A16; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; background: none; cursor: pointer; }
.low__use:focus-visible, .low__back:focus-visible { outline: 2px solid #8E1F1A; outline-offset: 2px; }
/* The scroll says it is on a phone (ParchmentScroll.vue). */
@media (max-width: 759px) {
  .low__picked { flex: 1; }
  .low__picked > span { display: block; }
  .low__picked span + span::before { content: none; }
  .low__more { display: none; }
  .low__use { min-height: 38px; padding: 0 10px; }
}
</style>
