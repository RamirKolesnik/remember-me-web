<!-- A wrapped gift as it looks on the wall: a chest sealed with wax that
     fills its square (canvas/chest.ts), crisp at any size. -->
<script setup lang="ts">
import { chestPixels, gridPaths } from '~/canvas/chest'

const props = withDefaults(defineProps<{
  /** Art pixels across: 20 as on the wall; from 24 it shows more (rivets, the ribbon's ends). */
  art?: number
}>(), { art: 20 })
const paths = computed(() => chestPaths(props.art))
</script>

<script lang="ts">
// The same chest is drawn again and again (the Live feed, Find): its paths once per size.
const cache = new Map<number, { fill: string; d: string }[]>()
function chestPaths(n: number) {
  let p = cache.get(n)
  if (!p) {
    p = gridPaths(chestPixels(n))
    cache.set(n, p)
  }
  return p
}
</script>

<template>
  <svg :viewBox="`0 0 ${art} ${art}`" shape-rendering="crispEdges" role="img" aria-label="A gift, still sealed">
    <path v-for="p in paths" :key="p.fill" :d="p.d" :fill="p.fill" />
  </svg>
</template>
