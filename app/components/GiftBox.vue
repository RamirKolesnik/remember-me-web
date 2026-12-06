<!-- A wrapped gift seen from above, as it looks on the wall: a red box, a gold
     ribbon cross and a bow. -->
<script setup lang="ts">
// Each box needs its own gradient id: a copy inside a hidden element (the
// folded feed) would otherwise blank the lid of every other box on the page.
const lid = `gift-lid-${useId()}`
</script>

<template>
  <svg viewBox="0 0 80 80" role="img" aria-label="A wrapped gift">
    <defs>
      <linearGradient :id="lid" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#F0485C" />
        <stop offset="1" stop-color="#B01E33" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="76" height="76" rx="10" fill="#D8283F" />
    <rect x="2" y="2" width="76" height="76" rx="10" :fill="`url(#${lid})`" />
    <rect x="34" y="2" width="12" height="76" fill="#FFD27A" />
    <rect x="2" y="34" width="76" height="12" fill="#FFD27A" />
    <g fill="#FFE3A3" stroke="#C8902E" stroke-width="1.6">
      <ellipse cx="28" cy="38" rx="13" ry="8.5" transform="rotate(28 28 38)" />
      <ellipse cx="52" cy="38" rx="13" ry="8.5" transform="rotate(-28 52 38)" />
      <circle cx="40" cy="40" r="6" fill="#FFD27A" />
    </g>
  </svg>
</template>
