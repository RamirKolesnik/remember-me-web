<script setup lang="ts">
// The old purchase page. The purchase is a book over the wall since
// 21.12.2026 (components/PurchaseBook.vue): old links land there.
useHead({ title: 'Immortalize yourself — The Living Wall' })
useLegacyBuy(false)
</script>

<template>
  <div class="away" />
</template>

<style scoped>
.away { min-height: 100dvh; background: #07050A; }
</style>
