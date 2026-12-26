<script setup lang="ts">
import { fromApi, type WallFrame } from '~/composables/useWall'
import { ApiError } from '~/composables/useApi'
import { rememberMine } from '~/shared/mine'
import { emptyDraft } from '~/shared/draft'
import { finaleLink } from '~/shared/wallPage'

// Where the payment page sends the buyer back (?id=…&status=paid). There is
// nothing to do here since 27.12.2026: as soon as the frame is live the wall
// opens and the purchase finale plays on it, then the postcard to share slides
// out (a gift: its card, with the link to send). Only a hold that ran out, or
// a frame that never came, stops here.
useHead({ title: 'Putting you on the wall — The Living Wall' })

const route = useRoute()
const api = useApi()
const { load, byId, status: wallStatus } = useWall()
const draft = useDraft()
const me = useMe()
const state = ref<'loading' | 'expired' | 'missing'>('loading')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// On a direct load the prerendered page hydrates with the build-time route
// (no query) and only then moves to the real address, so wait for the id to
// show up instead of reading it once.
let started = false
let gone = false
onMounted(() => {
  watch(() => route.query.id, (qid) => {
    if (started || !qid) return
    started = true
    void openFrame(Number(qid), route.query.status)
  }, { immediate: true })
  setTimeout(() => {
    if (started) return
    started = true
    void openFrame(NaN, route.query.status)
  }, 4000)
})
onBeforeUnmount(() => { gone = true })

async function openFrame(id: number, status: unknown) {
  if (status === 'expired') {
    state.value = 'expired'
    return
  }
  const frame = Number.isInteger(id) && id > 0 ? await findFrame(id) : null
  if (gone) return
  if (!frame) {
    state.value = 'missing'
    return
  }
  draft.value = emptyDraft()
  // A gift is not the buyer's: it belongs to whoever opens it. Their own frame is
  // remembered in this browser, so the wall marks it "You".
  if (frame.gift !== 'wrapped') rememberMine(frame.id)
  void me.load(true)
  // The wall with the new frame first, so the finale starts the moment it opens.
  if (api.live) await load(true)
  if (!gone) await navigateTo(finaleLink(frame), { replace: true })
}

async function findFrame(id: number): Promise<WallFrame | null> {
  if (!api.live) {
    // Demo purchase (shared/demoBuys.ts): the frame is already on the demo wall.
    await load()
    for (let i = 0; i < 50 && wallStatus.value !== 'ready'; i++) await sleep(100)
    return byId(id)
  }
  // The payment provider may confirm a few seconds after it sends the buyer
  // back, and a sleeping test server can drop the first requests: keep trying.
  for (let attempt = 0; attempt < 8 && !gone; attempt++) {
    try {
      return fromApi(await api.frames.byId(id))
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) console.error('Loading the frame failed', err)
      await sleep(2500)
    }
  }
  return null
}
</script>

<template>
  <!-- As dark as the wall that is about to open, the heart where it will be. -->
  <main v-if="state === 'loading'" class="wait" role="status">
    <HeartArt class="wait__heart" :height="140" />
    <p>Putting you on the wall…</p>
  </main>
  <div v-else class="page">
    <SiteHeader />
    <main class="main">
      <template v-if="state === 'expired'">
        <h1>Your hold ran out</h1>
        <p class="muted">The payment came after the 15-minute hold ended, so the spot was released. In the test environment no money moved.</p>
        <NuxtLink :to="{ path: '/', query: { buy: '1' } }" class="btn btn--lg">Pick a spot again</NuxtLink>
      </template>
      <template v-else>
        <h1>We couldn't find that frame</h1>
        <p class="muted">If you just paid, it may take a moment to appear: it will be in your profile.</p>
        <NuxtLink to="/" class="btn btn--lg">Back to the wall</NuxtLink>
      </template>
    </main>
  </div>
</template>

<style scoped>
.wait {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  background: #07050A;
  font: 400 17px 'Pixelify Sans', var(--font);
  color: #B3A3A7;
}
.wait p { margin: 0; }
.wait__heart { animation: wait-beat 1.6s steps(6, end) infinite; }
@keyframes wait-beat {
  0%, 40%, 100% { transform: scale(1); }
  15% { transform: scale(1.08); }
}
@media (prefers-reduced-motion: reduce) { .wait__heart { animation: none; } }

.main {
  max-width: 560px;
  margin: 0 auto;
  padding: 56px 24px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}
h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 34px); }
.muted { margin: 0; color: var(--muted); line-height: 1.5; }
@media (max-width: 640px) {
  .main { padding: 32px 16px; }
  h1 { font-size: 28px; }
}
</style>
