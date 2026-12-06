<script setup lang="ts">
// Old gift links, /gift/<token>: reached through the SPA fallback (404.html)
// and sent on to the gift page, /gift/?t=<token>.
const route = useRoute()
await navigateTo({ path: '/gift', query: { t: String(route.params.token ?? '') } }, { replace: true })
</script>

<template>
  <div />
</template>
