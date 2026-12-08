<template>
  <!-- The logo mark: the wall's own heart (HeartArt) on a dark tile with
       stepped corners. It beats at the wall's resting pace, once every 10 seconds. -->
  <span class="mark" aria-hidden="true">
    <svg class="mark__tile" width="32" height="32" viewBox="-2 -2 16 16" shape-rendering="crispEdges" focusable="false">
      <path d="M-1 -2h14v1h1v14h-1v1h-14v-1h-1v-14h1z" fill="#1F0A10" />
    </svg>
    <HeartArt class="mark__heart" :height="26" />
  </span>
</template>

<style scoped>
.mark { position: relative; flex: none; display: inline-grid; place-items: center; width: 32px; height: 32px; }
.mark > * { grid-area: 1 / 1; }
.mark__heart { animation: mark-beat 10s infinite; }
@keyframes mark-beat {
  0%, 6%, 100% { transform: scale(1); }
  1.5% { transform: scale(1.14); }
  3.5% { transform: scale(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .mark__heart { animation: none; }
}
:global(.rm-calm) .mark__heart { animation: none; }
</style>
