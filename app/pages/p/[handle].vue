<script setup lang="ts">
import { guestLink } from '~/shared/profileBook'

// /p/<handle>: reached through the SPA fallback (404.html) and sent on to the
// book over the wall, open at that profile.
const route = useRoute()
await navigateTo(guestLink(String(route.params.handle ?? '')), { replace: true })
</script>

<template>
  <div />
</template>
