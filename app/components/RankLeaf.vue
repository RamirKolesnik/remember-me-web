<script setup lang="ts">
import type { RankLight, RankPage } from '~/shared/ranks'

// One page of the ranks in the book (PurchaseBook.vue): the visitor's own
// place on the left, the ledger on the right; a phone's one page holds both.
// `light`: a country or a community to show on the wall (the book closes).
defineProps<{ page: RankPage; side: 'left' | 'right' | 'phone' }>()
const emit = defineEmits<{ light: [l: RankLight] }>()
</script>

<template>
  <RankOwn v-if="side === 'left'" :page="page" @light="emit('light', $event)" />
  <RankList v-else :page="page" :phone="side === 'phone'" @light="emit('light', $event)" />
</template>
