<script setup lang="ts">
// The old purchase page. The purchase is over the wall since 21.12.2026, a
// deed on a scroll (components/PurchaseScroll.vue): old links land there.
useHead({ title: 'Immortalize yourself — The Living Wall' })
useLegacyBuy(false)
</script>

<template>
  <div class="away" />
</template>

<style scoped>
.away { min-height: 100dvh; background: #07050A; }
</style>
