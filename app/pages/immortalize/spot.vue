<script setup lang="ts">
// The old spot step. The purchase is over the wall since 21.12.2026, a deed on
// a scroll (components/PurchaseScroll.vue). The payment page still sends a buyer
// who cancelled here (/immortalize/spot?cancelled=1): the deed is there again,
// filled in as it was.
useHead({ title: 'Choose your spot — The Living Wall' })
useLegacyBuy(true)
</script>

<template>
  <div class="away" />
</template>

<style scoped>
.away { min-height: 100dvh; background: #07050A; }
</style>
