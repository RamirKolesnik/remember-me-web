<script setup lang="ts">
// /p/<handle>: reached through the SPA fallback (404.html) and sent on to the
// profile page, /p/?u=<handle>, which answers 200 for link previews.
const route = useRoute()
await navigateTo({ path: '/p', query: { u: String(route.params.handle ?? '') } }, { replace: true })
</script>

<template>
  <div />
</template>
