<script setup lang="ts">
import type { GuestPage } from '~/shared/profileBook'
import GuestOverview from './GuestOverview.vue'
import ProfileFrames from './ProfileFrames.vue'
import ProfileSeals from './ProfileSeals.vue'

// One page of somebody's profile in the book (PurchaseBook.vue), to read only:
// an Overview of its own, and the same Seals and Frames as the visitor's
// profile has, showing the guest's instead (useShownProfile).
defineProps<{ page: GuestPage; side: 'left' | 'right' | 'phone' }>()
const PAGES = { overview: GuestOverview, medals: ProfileSeals, frames: ProfileFrames } as const
provideGuest()
</script>

<template>
  <component :is="PAGES[page]" :side="side" />
</template>
