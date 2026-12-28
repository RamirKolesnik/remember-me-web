<script setup lang="ts">
import type { ProfilePage } from '~/shared/profileBook'
import type { RankLight } from '~/shared/ranks'
import ProfileCommunities from './ProfileCommunities.vue'
import ProfileEdit from './ProfileEdit.vue'
import ProfileFrames from './ProfileFrames.vue'
import ProfileGifts from './ProfileGifts.vue'
import ProfileKey from './ProfileKey.vue'
import ProfileOverview from './ProfileOverview.vue'
import ProfileSeals from './ProfileSeals.vue'

// One page of the profile in the book (WallBook.vue): its left page, its
// right page, or a phone's one page that holds both.
defineProps<{ page: ProfilePage; side: 'left' | 'right' | 'phone' }>()
/** `light`: a community of theirs to show on the wall. */
const emit = defineEmits<{ light: [l: RankLight] }>()
const PAGES = { overview: ProfileOverview, edit: ProfileEdit, medals: ProfileSeals, frames: ProfileFrames, gifts: ProfileGifts, key: ProfileKey } as const
</script>

<template>
  <ProfileCommunities v-if="page === 'communities'" :side="side" @light="emit('light', $event)" />
  <component :is="PAGES[page]" v-else :side="side" />
</template>
