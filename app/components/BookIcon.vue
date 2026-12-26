<script setup lang="ts">
// The book's own 12×12 pixel icons (bookmarks, chips, the header's profile
// button): on the art-pixel grid like the book, sized by the CSS round them.
export type BookIconName = 'heart' | 'bust' | 'medal' | 'frame' | 'gift' | 'key' | 'lock' | 'pencil' | 'share' | 'plane' | 'copy' | 'down' | 'people' | 'globe' | 'crown' | 'eye'

interface Part { d: string; fill?: string; opacity?: number; evenodd?: true }
const ICONS: Record<BookIconName, Part[]> = {
  heart: [{ d: 'M2 2h3v1h2V2h3v1h1v4h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1V3h1z' }],
  bust: [{ d: 'M4 1h4v1h1v4H8v1H4V6H3V2h1zM2 8h8v1h1v2H1V9h1z' }],
  medal: [{ d: 'M3 0h2v3h2V0h2v4H8v1H4V4H3z', opacity: 0.7 }, { d: 'M4 5h4v1h1v1h1v3H9v1H8v1H4v-1H3v-1H2V7h1V6h1zM5 7v3h2V7z', evenodd: true }],
  frame: [{ d: 'M1 1h10v10H1zM3 3v6h6V3z', evenodd: true }, { d: 'M4 7h1V6h1v1h1V5h1v3H4z' }],
  gift: [{ d: 'M1 4h10v3H1zM2 7h8v4H2z' }, { d: 'M5 4h2v7H5z', fill: 'rgba(0,0,0,.35)' }, { d: 'M3 1h2v1h1v2H5V3H3zM7 1h2v2H7v1H6V2h1z' }],
  key: [{ d: 'M1 3h4v1h1v1h5v2h-1v2H9V7H8v1H7V7H6v1H5v1H1V8H0V4h1zM2 5v2h2V5z', evenodd: true }],
  lock: [{ d: 'M4 1h4v1h1v3H8V2H4v3H3V2h1z' }, { d: 'M2 5h8v6H2zM5 7v2h2V7z', evenodd: true }],
  pencil: [{ d: 'M8 1h2v1h1v2h-1v1H9V4H8V3H7V2h1zM6 3h1v1h1v1h1v1H8v1H7v1H6v1H5v1H4v1H1V8h1V7h1V6h1V5h1V4h1z' }],
  share: [{ d: 'M5 1h2v1h1v1h1v1H7v4H5V4H3V3h1V2h1zM1 6h3v1H3v3h6V7H8V6h3v5H1z' }],
  plane: [{ d: 'M10 1h1v1h-1zM8 2h3v1H8zM6 3h4v1H6zM4 4h6v1H4zM2 5h8v1H2zM0 6h9v1H0zM4 7h5v1H4zM5 8h3v1H5zM5 9h2v1H5zM6 10h1v1H6z' }],
  copy: [{ d: 'M4 1h7v7H9V3H4zM1 4h7v7H1zM2 5v5h5V5z', evenodd: true }],
  down: [{ d: 'M5 1h2v5h2v1H8v1H7v1H5V8H4V7H3V6h2zM1 9h1v1h8V9h1v2H1z' }],
  people: [{ d: 'M2 1h3v1h1v3H5v1H2V5H1V2h1zM7 1h3v1h1v3h-1v1H7zM0 8h1V7h6v1h1v3H0zM8 7h3v1h1v3H9V8H8z' }],
  globe: [{ d: 'M4 0h4v1H4zM2 1h3v1H2zM7 1h3v1H7zM1 2h2v1H1zM4 2h1v2H4zM7 2h1v2H7zM9 2h2v1H9zM1 3h1v1H1zM10 3h1v1H10zM0 4h12v1H0zM0 5h1v2H0zM4 5h1v2H4zM7 5h1v2H7zM11 5h1v2H11zM0 7h12v1H0zM1 8h1v1H1zM4 8h1v2H4zM7 8h1v2H7zM10 8h1v1H10zM1 9h2v1H1zM9 9h2v1H9zM2 10h3v1H2zM7 10h3v1H7zM4 11h4v1H4z' }],
  crown: [{ d: 'M5 1h2v2H5zM0 2h1v2H0zM11 2h1v2H11zM4 3h4v3H4zM0 4h2v1H0zM10 4h2v1H10zM0 5h3v1H0zM9 5h3v1H9zM0 6h12v2H0zM1 8h10v1H1zM1 10h10v1H1z' }],
  eye: [{ d: 'M3 3h6v1H3zM1 4h2v1H1zM9 4h2v1H9zM0 5h1v2H0zM11 5h1v2h-1zM1 7h2v1H1zM9 7h2v1H9zM3 8h6v1H3zM5 5h2v2H5z' }],
}
defineProps<{ icon: BookIconName }>()
</script>

<template>
  <svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <path v-for="(p, i) in ICONS[icon]" :key="i" :d="p.d" :fill="p.fill ?? 'currentColor'" :opacity="p.opacity" :fill-rule="p.evenodd ? 'evenodd' : undefined" />
  </svg>
</template>
