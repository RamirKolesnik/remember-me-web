<template>
  <!-- The logo mark: the wall's own heart (HeartArt), no tile behind it. It
       beats at the wall's resting pace, once every 10 seconds. -->
  <HeartArt class="mark" :height="32" />
</template>

<style scoped>
.mark { flex: none; animation: mark-beat 10s infinite; }
@keyframes mark-beat {
  0%, 6%, 100% { transform: scale(1); }
  1.5% { transform: scale(1.14); }
  3.5% { transform: scale(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .mark { animation: none; }
}
:global(.rm-calm) .mark { animation: none; }
</style>
