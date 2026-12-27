<script setup lang="ts">
import { numberRuns } from '~/shared/buy'

// A line in the book or on the scroll with its numbers in Inter: their pixel
// font (Pixelify Sans) has a 5 like an S, and prices must read right.
const props = defineProps<{ text: string }>()
const runs = computed(() => numberRuns(props.text))
</script>

<template>
  <template v-for="(r, i) in runs" :key="i"><span v-if="r.num" class="num">{{ r.text }}</span><template v-else>{{ r.text }}</template></template>
</template>

<style scoped>
.num { font-family: var(--font); font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: 0; white-space: nowrap; }
</style>
