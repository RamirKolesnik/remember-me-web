<script setup lang="ts">
// The old spot step. The purchase is a book over the wall since 21.12.2026
// (components/PurchaseBook.vue). The payment page still sends a buyer who
// cancelled here (/immortalize/spot?cancelled=1): the book opens at the spot.
useHead({ title: 'Choose your spot — The Living Wall' })
useLegacyBuy(true)
</script>

<template>
  <div class="away" />
</template>

<style scoped>
.away { min-height: 100dvh; background: #07050A; }
</style>
