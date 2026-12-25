<script setup lang="ts">
import { meLegacyPage, meLink } from '~/shared/profileBook'

// "My frames" moved into the book's Profile tab (25.12.2026): old links, and
// links to its sections (#profile, #community-<id>), land on the profile.
// The prerendered page wakes up at /me with no hash (the router drops it
// while it hydrates), so a script in the page's head notes it first.
useHead({
  title: 'Your profile — The Living Wall',
  script: [{ key: 'rm-me-hash', innerHTML: 'window.__rmMeHash = location.hash' }],
})
const route = useRoute()
const { ui } = useProfileBook()
onMounted(() => {
  const hash = (window as { __rmMeHash?: string }).__rmMeHash || route.hash || window.location.hash
  const community = /^#community-(\d+)$/.exec(hash)
  if (community) {
    ui.frame = Number(community[1])
    ui.community = true
  }
  navigateTo(meLink(meLegacyPage(hash)), { replace: true })
})
</script>

<template>
  <div class="page">
    <SiteHeader />
    <p class="moving">Opening your profile…</p>
  </div>
</template>

<style scoped>
.moving { margin: 0; padding: 40px 24px; text-align: center; color: var(--muted); }
</style>
