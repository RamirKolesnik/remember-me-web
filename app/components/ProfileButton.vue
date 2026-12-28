<script setup lang="ts">
import { meLink } from '~/shared/profileBook'

// The header's way into the profile, where "My frames" was (25.12.2026): the
// profile's photo in a small pewter frame on leather, a bust before the
// first frame, and a red dot when a new seal came that the owner has not
// seen on the Seals page yet, or a group round a frame of theirs waits for its
// name (useFounding). It opens the book at the Profile tab.
const me = useMe()
onMounted(() => { void me.load() })
const photo = computed(() => me.profile.value?.photoUrl ?? null)
const word = computed(() => (me.toName.value.length ? 'a community waits for its name' : me.newSeal.value ? 'a new seal' : ''))
</script>

<template>
  <NuxtLink :to="meLink()" class="pb" :aria-label="word ? `Your profile: ${word}` : 'Your profile'" title="Your profile">
    <span class="pb__face" aria-hidden="true" />
    <span v-if="photo" class="pb__pic" aria-hidden="true"><img :src="photo" alt=""></span>
    <svg v-else class="pb__bust" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 0h3v1h1v3H6v1H3V4H2V1h1zM1 6h7v1h1v2H0V7h1z" fill="currentColor" /></svg>
    <span v-if="word" class="pb__dot" aria-hidden="true" />
  </NuxtLink>
</template>

<style scoped>
/* In art pixels (--p), as tall as the header's other leather buttons (15). */
.pb {
  --p: 3px;
  position: relative;
  flex: none;
  display: block;
  width: calc(15 * var(--p));
  height: calc(15 * var(--p));
  isolation: isolate;
  filter: drop-shadow(0 var(--p) 0 rgba(7, 5, 10, 0.5));
  transition: transform 0.12s steps(2, end);
}
.pb:hover, .pb:focus-visible { transform: translateY(calc(-1 * var(--p))); outline: none; }
.pb:active { transform: translateY(var(--p)); }
.pb:focus-visible::after { content: ''; position: absolute; inset: calc(-1 * var(--p)); border: 2px solid #EE6A55; pointer-events: none; }
/* The dark outline, its corners stepped. */
.pb::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background: #07050A;
  clip-path: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) 100%, calc(2 * var(--p)) 100%, calc(2 * var(--p)) calc(100% - var(--p)), var(--p) calc(100% - var(--p)), var(--p) calc(100% - 2 * var(--p)), 0 calc(100% - 2 * var(--p)));
}
.pb__face {
  position: absolute;
  inset: var(--p);
  z-index: -1;
  background: linear-gradient(180deg, #4E363F 0 var(--p), #33232A var(--p) calc(100% - var(--p)), #22161B calc(100% - var(--p)));
  clip-path: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% calc(100% - var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - var(--p)) 100%, var(--p) 100%, var(--p) calc(100% - var(--p)), 0 calc(100% - var(--p)));
}
/* The photo in a pewter rim, lit from the top left. */
.pb__pic {
  position: absolute;
  left: calc(3 * var(--p));
  top: calc(3 * var(--p));
  width: calc(9 * var(--p));
  height: calc(9 * var(--p));
  border: var(--p) solid;
  border-color: #86707B #3A2830 #3A2830 #86707B;
  outline: var(--p) solid #07050A;
  overflow: hidden;
  background: #07050A;
}
.pb__pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pb__bust { position: absolute; left: calc(3 * var(--p)); top: calc(3 * var(--p)); width: calc(9 * var(--p)); height: calc(9 * var(--p)); color: #C9BABE; }
.pb:hover .pb__bust { color: #EDE3E5; }
.pb__dot { position: absolute; right: var(--p); top: var(--p); width: calc(3 * var(--p)); height: calc(3 * var(--p)); background: #FF3B52; outline: var(--p) solid #07050A; }
:global(.rm-calm) .pb { transition: none; }
@media (prefers-reduced-motion: reduce) { .pb { transition: none; } }
</style>
