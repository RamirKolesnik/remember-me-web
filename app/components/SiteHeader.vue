<script setup lang="ts">
withDefaults(defineProps<{
  step?: 1 | 2 | 3
  /** The purchase steps in order: a spot picked on the wall first comes first. */
  steps?: readonly string[]
}>(), { steps: () => ['Details', 'Spot', 'Pay'] })
</script>

<template>
  <header class="head">
    <NuxtLink to="/" class="head__logo" aria-label="The Living Wall, home">
      <!-- A heart with a heartbeat line through it: the wall is alive. -->
      <svg class="head__mark" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#1F0A10" />
        <path class="head__heart" d="M16 26C8 20.3 4.5 16.2 4.5 12.2 4.5 9 7 6.5 10.1 6.5c2.5 0 4.6 1.5 5.9 3.6 1.3-2.1 3.4-3.6 5.9-3.6 3.1 0 5.6 2.5 5.6 5.7 0 4-3.5 8.1-11.5 13.8z" fill="#FF3B52" />
        <path d="M3.5 15.5h6l2-4 3.2 8.5 3-11 2.3 6.5h8.5" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="head__name">The <b>Living</b> Wall</span>
    </NuxtLink>
    <ol v-if="step" class="head__steps" aria-label="Purchase steps">
      <li v-for="(label, i) in steps" :key="label" :class="step > i + 1 ? 'done' : step === i + 1 ? 'now' : ''">{{ i + 1 }} · {{ label }}</li>
    </ol>
    <div v-else class="head__right">
      <NuxtLink to="/me" class="head__link" aria-label="My frames">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="12" cy="10" r="3" /><path d="M6.5 19c1-2.6 3-4 5.5-4s4.5 1.4 5.5 4" /></svg>
        <span>My frames</span>
      </NuxtLink>
      <NuxtLink :to="{ path: '/immortalize', query: { gift: '1' } }" class="btn btn--ghost head__gift" aria-label="Gift a spot">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zm0 0c1.5-3 5-4 5-1.5S14 8 12 8z" /></svg>
        <span>Gift a spot</span>
      </NuxtLink>
      <NuxtLink to="/immortalize" class="btn">Immortalize yourself</NuxtLink>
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
  align-items: center;
  gap: 10px;
  color: var(--ink);
  text-decoration: none;
}
.head__logo:hover { color: var(--ink); }
.head__mark { flex: none; }
.head__heart { transform-origin: 16px 16px; animation: logo-beat 10s infinite; }
.head__name {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.head__name b { font-weight: 600; color: var(--heart); }
.head__right { display: flex; align-items: center; gap: 10px; }
.head__link { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; color: var(--ink-2); text-decoration: none; padding: 0 6px; }
.head__link:hover { color: var(--ink); }
.head__gift { gap: 6px; color: #FFD27A; }
.head__steps { display: flex; gap: 8px; margin: 0; padding: 0; list-style: none; font-size: 13px; }
.head__steps li { padding: 6px 12px; border-radius: 999px; background: var(--line-soft); color: var(--muted); }
.head__steps li.now { background: var(--accent); color: #fff; font-weight: 500; }
.head__steps li.done { background: var(--ok-soft); color: var(--ok); font-weight: 500; }
/* The same resting pace as the wall: one beat every 10 seconds. */
@keyframes logo-beat {
  0%, 6%, 100% { transform: scale(1); }
  1.5% { transform: scale(1.14); }
  3.5% { transform: scale(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .head__heart { animation: none; }
}
@media (max-width: 720px) {
  .head { padding: 8px 12px; flex-wrap: nowrap; }
  .head__name { font-size: 16px; white-space: nowrap; }
  .head__right .btn { min-height: 38px; padding: 0 14px; font-size: 14px; }
  .head__right { gap: 6px; }
  .head__gift { padding: 0 10px; }
  .head__gift span, .head__link span { display: none; }
  .head__steps { font-size: 12px; }
}
</style>
