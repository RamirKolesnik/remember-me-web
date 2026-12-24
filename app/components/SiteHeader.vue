<script setup lang="ts">
import { HEART_PLAIN, spritePaths } from '~/canvas/folio'
import { buyLink } from '~/shared/buy'

const heart = spritePaths(HEART_PLAIN, { '#': '#FFFFFF' })

// The purchase steps it used to show went with the purchase pages: the
// purchase is a book over the wall since 21.12.2026 (PurchaseBook.vue).
withDefaults(defineProps<{
  /**
   * The wall's own header: it floats over the wall, holds the search (slot
   * `center`). On phones the gift and the main button move to the dock at
   * the bottom. (The price chip was removed on 09.12.2026.)
   */
  wall?: boolean
}>(), { wall: false })
// On the wall the logo takes you back to the heart (there is no separate
// button for it since 09.12.2026); elsewhere it is a link home.
const emit = defineEmits<{ heart: [] }>()
</script>

<template>
  <header class="head" :class="{ 'head--wall': wall }">
    <button v-if="wall" type="button" class="head__logo" aria-label="The Living Wall, back to the heart" title="Back to the heart" @click="emit('heart')">
      <PixelMark class="head__mark" />
      <span class="head__name">The <b>Living</b> Wall</span>
    </button>
    <NuxtLink v-else to="/" class="head__logo" aria-label="The Living Wall, home">
      <!-- A pixel heart, like the one in the middle of the wall. -->
      <PixelMark class="head__mark" />
      <span class="head__name">The <b>Living</b> Wall</span>
    </NuxtLink>
    <div v-if="$slots.center" class="head__center"><slot name="center" /></div>
    <div class="head__right">
      <NuxtLink to="/me" class="head__link" aria-label="My frames">
        <UiIcon icon="user" />
        <span>My frames</span>
      </NuxtLink>
      <!-- The gift and the way in: the dock's leather bookmark and the book's red cloth tab. -->
      <NuxtLink :to="buyLink({ gift: true })" class="head__gift" aria-label="Gift a spot">
        <span class="head__face" aria-hidden="true" />
        <UiIcon icon="gift" />
        <span class="head__label">Gift a spot</span>
      </NuxtLink>
      <NuxtLink :to="buyLink()" class="head__cta">
        <span class="head__face head__face--red" aria-hidden="true" />
        <svg class="head__heart" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in heart" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
        <span>Immortalize<span class="head__more">&nbsp;yourself</span></span>
      </NuxtLink>
    </div>
  </header>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding: 10px 24px;
  background: #0E080A;
  border-bottom: 1px solid var(--line);
  position: relative;
  z-index: 2;
}
.head__logo {
  display: flex;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
  align-items: center;
  gap: 10px;
  color: var(--ink);
  text-decoration: none;
}
.head__logo:hover { color: var(--ink); }
.head__mark { flex: none; }
.head__name {
  font-family: var(--font-pixel);
  font-size: 21px;
  font-weight: 800;
  letter-spacing: 0.01em;
}
.head__name b { font-weight: 900; color: var(--heart); }
.head__right { display: flex; align-items: center; gap: 10px; }
.head__link { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; color: var(--ink-2); text-decoration: none; padding: 0 6px; }
.head__link:hover { color: var(--ink); }

/* The gift and the way in, in art pixels (--p): as tall as the Find strap (15). */
.head__gift, .head__cta {
  --p: 3px;
  --corners: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) 100%, calc(2 * var(--p)) 100%, calc(2 * var(--p)) calc(100% - var(--p)), var(--p) calc(100% - var(--p)), var(--p) calc(100% - 2 * var(--p)), 0 calc(100% - 2 * var(--p)));
  --corners-in: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% calc(100% - var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - var(--p)) 100%, var(--p) 100%, var(--p) calc(100% - var(--p)), 0 calc(100% - var(--p)));
  position: relative;
  height: calc(15 * var(--p));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: calc(2 * var(--p));
  padding: 0 calc(5 * var(--p));
  font: 600 16px/20px 'Pixelify Sans', var(--font);
  text-decoration: none;
  white-space: nowrap;
  isolation: isolate;
  filter: drop-shadow(0 var(--p) 0 rgba(7, 5, 10, 0.5));
  transition: transform 0.12s steps(2, end);
}
/* The dark outline, its corners stepped. */
.head__gift::before, .head__cta::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background: #07050A;
  clip-path: var(--corners);
}
.head__gift:hover, .head__cta:hover, .head__gift:focus-visible, .head__cta:focus-visible { transform: translateY(calc(-1 * var(--p))); outline: none; }
.head__gift:active, .head__cta:active { transform: translateY(var(--p)); }
.head__gift:focus-visible::after, .head__cta:focus-visible::after { content: ''; position: absolute; inset: calc(-1 * var(--p)); border: 2px solid #EE6A55; pointer-events: none; }
.head__gift svg, .head__heart { flex: none; display: block; }

/* The gift: the dock's leather bookmark, lit along the top, stitched, its box in gold. */
.head__gift { color: #FFD27A; }
.head__gift:hover, .head__gift:focus-visible { color: #FFE2A0; }
.head__label { color: #C9BABE; }
.head__gift:hover .head__label, .head__gift:focus-visible .head__label { color: #EDE3E5; }
.head__face {
  position: absolute;
  inset: var(--p);
  z-index: -1;
  background: linear-gradient(180deg, #4E363F 0 var(--p), #33232A var(--p) calc(100% - var(--p)), #22161B calc(100% - var(--p)));
  clip-path: var(--corners-in);
}
.head__face::before {
  content: '';
  position: absolute;
  left: calc(2 * var(--p));
  right: calc(2 * var(--p));
  top: calc(2 * var(--p));
  height: var(--p);
  background: repeating-linear-gradient(90deg, #5A4049 0 var(--p), transparent var(--p) calc(2 * var(--p)));
}

/* The way in: the book's red cloth tab, with its white heart. */
.head__cta, .head__cta:hover { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; }
.head__cta > span:last-child { display: inline-flex; }
.head__heart { filter: drop-shadow(0 2px 0 #8E1F1A); }
.head__face--red { background: linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p) calc(100% - 2 * var(--p)), #8E1F1A calc(100% - 2 * var(--p))); }
.head__face--red::before { content: none; }
.head__cta:hover .head__face--red { background: linear-gradient(180deg, #F06A5C 0 var(--p), #E0453A var(--p) calc(100% - 2 * var(--p)), #9E261E calc(100% - 2 * var(--p))); }

/* Over the wall: no bar, a fade from the ground so the wall shows through.
   Only the controls take clicks; the rest lets the wall be dragged. */
.head--wall {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: var(--z-ui);
  display: grid;
  /* The sides never squeeze; the search takes what is left, up to 400px. */
  grid-template-columns: minmax(max-content, 1fr) minmax(200px, 400px) minmax(max-content, 1fr);
  align-items: center;
  gap: var(--s-4);
  padding: var(--s-3) var(--s-5) var(--s-6);
  background: linear-gradient(#0B0709 35%, rgba(11, 7, 9, 0));
  border-bottom: 0;
  pointer-events: none;
}
.head--wall > * { pointer-events: auto; }
.head--wall .head__logo { justify-self: start; }
.head--wall .head__right { justify-self: end; gap: var(--s-1); }
.head__center { min-width: 0; }
/* On the wall the gift is its box alone, a square bookmark. */
.head--wall .head__gift { width: calc(15 * var(--p)); padding: 0; }
.head--wall .head__label { display: none; }
.head--wall .head__link { min-height: var(--tap); padding: 0 var(--s-3); }
/* Narrow desktops: the name and the chip go first, then "My frames" text. */
@media (max-width: 1520px) {
  .head--wall .head__link span { display: none; }
  .head--wall .head__link { width: var(--tap); padding: 0; justify-content: center; }
}
@media (max-width: 1180px) {
  .head--wall .head__name { display: none; }
}
/* Narrow phones: the mark alone, so the buttons fit. */
@media (max-width: 480px) {
  .head__name { display: none; }
}
@media (max-width: 720px) {
  .head--wall { grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--s-2); padding: var(--s-3) var(--s-3) var(--s-4); }
  .head--wall .head__gift, .head--wall .head__cta { display: none; }
  .head--wall .head__logo { width: var(--tap); height: var(--tap); justify-content: center; }
  .head { padding: 8px 12px; flex-wrap: nowrap; }
  .head__name { font-size: 16px; white-space: nowrap; }
  .head__cta { padding: 0 calc(4 * var(--p)); }
  .head__more { display: none; }
  .head__right { gap: 6px; }
  .head__gift { width: calc(15 * var(--p)); padding: 0; }
  .head__label, .head__link span { display: none; }
}
</style>
