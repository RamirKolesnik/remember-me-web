<script setup lang="ts">
// One set of line icons for the whole site (24×24, stroke = currentColor),
// so every button draws the same weight. Decorative: the button around it
// carries the label.
export type IconName =
  | 'search' | 'feed' | 'globe' | 'stats' | 'map' | 'people'
  | 'plus' | 'minus' | 'heart' | 'layers' | 'gift' | 'user'
  | 'share' | 'close' | 'chevron' | 'more'

withDefaults(defineProps<{ icon: IconName; size?: number; stroke?: number }>(), { size: 20, stroke: 2 })
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="stroke" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <template v-if="icon === 'search'"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></template>
    <template v-else-if="icon === 'feed'"><path d="M3 12h4l2-5 4 10 2-5h6" /></template>
    <template v-else-if="icon === 'globe'"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></template>
    <template v-else-if="icon === 'stats'"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></template>
    <template v-else-if="icon === 'map'"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></template>
    <template v-else-if="icon === 'people'"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><circle cx="17" cy="9" r="2.6" /><path d="M16.5 14.2c2.5.2 4 1.8 4.5 4.8" /></template>
    <template v-else-if="icon === 'plus'"><path d="M12 5v14M5 12h14" /></template>
    <template v-else-if="icon === 'minus'"><path d="M5 12h14" /></template>
    <template v-else-if="icon === 'heart'"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></template>
    <template v-else-if="icon === 'layers'"><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></template>
    <template v-else-if="icon === 'gift'"><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zm0 0c1.5-3 5-4 5-1.5S14 8 12 8z" /></template>
    <template v-else-if="icon === 'user'"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></template>
    <template v-else-if="icon === 'share'"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" /></template>
    <template v-else-if="icon === 'close'"><path d="M6 6l12 12M18 6L6 18" /></template>
    <template v-else-if="icon === 'chevron'"><path d="M9 6l6 6-6 6" /></template>
    <template v-else><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></template>
  </svg>
</template>
