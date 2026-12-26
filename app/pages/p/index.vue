<script setup lang="ts">
import { guestLink } from '~/shared/profileBook'

// A profile's link, /p/?u=<handle>: a prerendered page, so the link answers
// 200, that opens the book over the wall at that profile (26.12.2026; until
// then profiles had this page to themselves). On a direct load the query shows
// up only after hydration, so it is read from the address the page was opened
// with too.
useHead({ title: 'Profile — The Living Wall' })
const route = useRoute()
onMounted(() => {
  const nav = performance.getEntriesByType?.('navigation')[0]
  const url = new URL(nav ? nav.name : location.href)
  const opened = /\/p\/?$/.test(url.pathname) ? url.searchParams.get('u') : null
  const handle = String(route.query.u ?? opened ?? '')
  navigateTo(handle ? guestLink(handle) : '/', { replace: true })
})
</script>

<template>
  <div class="page">
    <SiteHeader />
    <p class="moving">Opening the profile…</p>
  </div>
</template>

<style scoped>
.moving { margin: 0; padding: 40px 24px; text-align: center; color: var(--muted); }
</style>
