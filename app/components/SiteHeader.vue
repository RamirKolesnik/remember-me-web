<script setup lang="ts">
import { buyLink } from '~/shared/buy'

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
      <NuxtLink :to="buyLink({ gift: true })" class="btn btn--ghost head__gift" aria-label="Gift a spot">
        <UiIcon icon="gift" />
        <span>Gift a spot</span>
      </NuxtLink>
      <NuxtLink :to="buyLink()" class="btn head__cta">Immortalize<span class="head__more">&nbsp;yourself</span></NuxtLink>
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
.head__gift { gap: 6px; color: #FFD27A; }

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
.head--wall .head__gift { width: var(--tap); padding: 0; background: transparent; box-shadow: none; }
.head--wall .head__gift span { display: none; }
.head--wall .head__link { min-height: var(--tap); padding: 0 var(--s-3); }
/* "yourself" is a flex item of the button: no gap before it. */
.head__cta { gap: 0; }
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
  .head__right .btn { min-height: 38px; padding: 0 14px; font-size: 14px; }
  .head__more { display: none; }
  .head__right { gap: 6px; }
  .head__gift { padding: 0 10px; }
  .head__gift span, .head__link span { display: none; }
}
</style>
