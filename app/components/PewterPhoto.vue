<script setup lang="ts">
import { photoInset, spriteSize } from '~/canvas/profileArt'

// A picture in a pewter frame, in the book's art pixels (--p): a portrait's
// frame (the cards') or a thumbnail's. Without a photo: the initials on the
// frame's colour, as on the wall. Or a country's flag (the ranks).
const props = withDefaults(defineProps<{
  /** The photo's side, art pixels. */
  photo: number
  src: string | null
  initials?: string
  color?: string
  ink?: string
  mini?: boolean
  /** ISO country code: its flag, square, in the photo's place. */
  flag?: string
}>(), { flag: '', initials: '', color: '#3A2830', ink: '#FFFFFF', mini: false })

const kind = computed(() => (props.mini ? 'mini' as const : 'frame' as const))
const sprite = computed(() => ({ kind: kind.value, photo: props.photo }))
const box = computed(() => {
  const s = spriteSize(sprite.value)
  return { width: `calc(${s.w} * var(--p))`, height: `calc(${s.h} * var(--p))` }
})
const pic = computed(() => {
  const at = photoInset(kind.value)
  return {
    left: `calc(${at} * var(--p))`,
    top: `calc(${at} * var(--p))`,
    width: `calc(${props.photo} * var(--p))`,
    height: `calc(${props.photo} * var(--p))`,
    fontSize: `calc(${Math.max(3, Math.round(props.photo * 0.38))} * var(--p))`,
  }
})
</script>

<template>
  <span class="pp" :style="box">
    <span v-if="flag" class="pp__pic fi fis" :class="`fi-${flag.toLowerCase()}`" :style="pic" aria-hidden="true" />
    <img v-else-if="src" class="pp__pic" :src="src" alt="" :style="pic">
    <span v-else class="pp__pic pp__initials" :style="[pic, { background: color, color: ink }]" aria-hidden="true">{{ initials }}</span>
    <PixelSprite class="pp__frame" :sprite="sprite" />
  </span>
</template>

<style scoped>
.pp { position: relative; display: block; flex: none; }
.pp__pic { position: absolute; display: block; object-fit: cover; }
.pp__initials { display: flex; align-items: center; justify-content: center; font-family: var(--font-pixel); font-weight: 900; line-height: 1; }
.pp__frame { position: absolute; left: 0; top: 0; }
</style>
