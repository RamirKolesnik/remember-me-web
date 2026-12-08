<script setup lang="ts">
// What is lit up on the wall right now (a tag, a country or My), with a cross
// to clear it. Shown under the header only while a filter is on; picking one
// happens in Find (⌘K), a country also in the Countries panel.
defineProps<{ icon?: string; flag?: string | null; label: string; count: number }>()
const emit = defineEmits<{ clear: [] }>()
const fmt = (n: number) => n.toLocaleString('en-US')
</script>

<template>
  <button type="button" class="pill chip chip--lg" :style="{ '--c': 'var(--spot)' }" aria-pressed="true" :title="`${label} are lit up on the wall. Click to clear.`" @click="emit('clear')">
    <span v-if="flag" class="fi pill__flag" :class="`fi-${flag.toLowerCase()}`" aria-hidden="true" />
    <span v-else-if="icon" aria-hidden="true">{{ icon }}</span>
    {{ label }}
    <span class="num pill__n">{{ fmt(count) }}</span>
    <UiIcon icon="close" :size="12" class="pill__x" />
  </button>
</template>

<style scoped>
.pill { filter: var(--px-shadow); }
.pill__flag { width: 20px; height: 15px; }
.pill__n { font-size: 16px; }
.pill__x { margin-left: 2px; opacity: 0.8; }
</style>
