<script setup lang="ts">
import type { ProfilePage } from '~/shared/profileBook'
import ProfileEdit from './ProfileEdit.vue'
import ProfileFrames from './ProfileFrames.vue'
import ProfileGifts from './ProfileGifts.vue'
import ProfileKey from './ProfileKey.vue'
import ProfileOverview from './ProfileOverview.vue'
import ProfileSeals from './ProfileSeals.vue'

// One page of the profile in the book (PurchaseBook.vue): its left page, its
// right page, or a phone's one page that holds both.
defineProps<{ page: ProfilePage; side: 'left' | 'right' | 'phone' }>()
const PAGES = { overview: ProfileOverview, edit: ProfileEdit, medals: ProfileSeals, frames: ProfileFrames, gifts: ProfileGifts, key: ProfileKey } as const
</script>

<template>
  <component :is="PAGES[page]" :side="side" />
</template>
