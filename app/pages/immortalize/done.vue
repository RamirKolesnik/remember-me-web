<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
import { fromApi, type WallFrame } from '~/composables/useWall'
import { ApiError } from '~/composables/useApi'
import { rememberMine } from '~/shared/mine'
import { giftLink, readGifts } from '~/shared/gifts'
import { emptyDraft } from '~/shared/draft'
import { buyLink } from '~/shared/buy'
import { meLink } from '~/shared/profileBook'

useHead({ title: 'You are on the wall — The Living Wall' })

const route = useRoute()
const api = useApi()
const { load, byId, isDemo, status: wallStatus } = useWall()
const draft = useDraft()
const frame = ref<WallFrame | null>(null)
const storyUrl = ref('')
const state = ref<'loading' | 'ok' | 'missing'>('loading')
const paid = ref(route.query.status !== 'expired')
const config = useRuntimeConfig()
// A gift: the link to send, from this browser or the owner key.
const giftUrl = ref<string | null>(null)
const copied = ref(false)
async function copyGift() {
  if (!giftUrl.value) return
  if (await copyText(giftUrl.value)) {
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } else {
    // Refused: the link is in the box above, selected for copying by hand.
    document.querySelector<HTMLInputElement>('input[aria-label="Gift link"]')?.select()
  }
}
async function shareGift() {
  if (!giftUrl.value) return
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'A gift for you', text: "You've got a spot on The Living Wall. Forever. Open your gift:", url: giftUrl.value })
    } catch { /* closed the sheet */ }
    return
  }
  copyGift()
}
async function findGiftLink(id: number) {
  let token = readGifts()[id] ?? null
  if (!token) {
    try {
      const res = await api.me.frames()
      token = res.gifts.find((g) => g.id === id)?.giftToken ?? null
    } catch { /* no key in this browser */ }
  }
  giftUrl.value = token ? giftLink(window.location.origin, config.app.baseURL, token) : null
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// On a direct load the prerendered page hydrates with the build-time route
// (no query) and only then moves to the real address, so wait for the id to
// show up instead of reading it once.
let started = false
onMounted(() => {
  watch(() => route.query.id, (qid) => {
    if (started || !qid) return
    started = true
    openFrame(Number(qid), route.query.status)
  }, { immediate: true })
  setTimeout(() => {
    if (started) return
    started = true
    openFrame(NaN, route.query.status)
  }, 4000)
})

async function openFrame(id: number, status: unknown) {
  paid.value = status !== 'expired'
  if (!paid.value || !Number.isInteger(id) || id <= 0) {
    state.value = 'missing'
    return
  }
  if (!api.live) {
    // Demo purchase (shared/demoBuys.ts): the frame is already on the demo wall.
    await load()
    for (let i = 0; i < 50 && wallStatus.value !== 'ready'; i++) await sleep(100)
    frame.value = byId(id)
    state.value = frame.value ? 'ok' : 'missing'
    if (frame.value) draft.value = emptyDraft()
    return
  }
  // The payment provider may confirm a few seconds after it sends the buyer
  // back, and a sleeping test server can drop the first requests: keep trying.
  for (let attempt = 0; attempt < 8 && !frame.value; attempt++) {
    try {
      const f = await api.frames.byId(id)
      // Older API versions do not send storyUrl.
      storyUrl.value = f.storyUrl || api.storyUrl(f.id)
      frame.value = fromApi(f)
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) console.error('Loading the frame failed', err)
      await sleep(2500)
    }
  }
  state.value = frame.value ? 'ok' : 'missing'
  if (frame.value) {
    draft.value = emptyDraft()
    // A gift is not yours: it's the recipient's once they open it.
    if (frame.value.gift === 'wrapped') await findGiftLink(frame.value.id)
    // Remember it in this browser, so the wall can mark it "You".
    else rememberMine(frame.value.id)
    // Refresh the wall so "See it on the wall" shows the new frame.
    load(true)
  }
}
</script>

<template>
  <div class="page">
    <SiteHeader />
    <main :class="['main', { 'main--wide': state === 'ok' }]">
      <template v-if="!paid">
        <h1>Your hold ran out</h1>
        <p class="muted">The payment came after the 15-minute hold ended, so the spot was released. In the test environment no money moved.</p>
        <NuxtLink :to="{ path: '/', query: { buy: '1' } }" class="btn btn--lg">Pick a spot again</NuxtLink>
      </template>
      <template v-else-if="state === 'loading'">
        <h1>Putting you on the wall…</h1>
      </template>
      <template v-else-if="state === 'ok' && frame && frame.gift === 'wrapped'">
        <span class="pill pill--ok">Payment received</span>
        <div class="gifthead">
          <GiftBox class="gifthead__box" />
          <div>
            <h1>Your gift is on the wall.</h1>
            <p class="muted">
              Heartbeat #{{ frame.number?.toLocaleString('en-US') }}, wrapped, at cell ({{ frame.x }}, {{ frame.y }}).
              Send the link below: whoever opens it adds their photo, name and note, and the spot is theirs forever.
            </p>
          </div>
        </div>
        <div v-if="giftUrl" class="giftlink">
          <input class="input" :value="giftUrl" readonly aria-label="Gift link" @focus="($event.target as HTMLInputElement).select()">
          <div class="giftlink__actions">
            <button type="button" class="btn btn--lg" @click="shareGift">Send the gift</button>
            <button type="button" class="btn btn--ghost btn--lg" @click="copyGift">{{ copied ? 'Copied' : 'Copy link' }}</button>
          </div>
          <p class="muted small">Keep it private until you send it: anyone with the link can open the gift. You can find it again in your profile, under Gifts.</p>
        </div>
        <p v-else-if="isDemo" class="muted">Demo: no gift link — the gift is on the demo wall in this tab.</p>
        <p v-else class="muted">We couldn't find the gift link in this browser. Open your profile on the device you paid with, under Gifts.</p>
        <div class="actions">
          <NuxtLink :to="frame.number ? `/?n=${frame.number}` : `/?frame=${frame.id}`" class="btn btn--ghost btn--lg">See it on the wall</NuxtLink>
          <NuxtLink :to="meLink('gifts')" class="btn btn--ghost btn--lg">Your gifts</NuxtLink>
        </div>
        <SaveKey />
      </template>
      <template v-else-if="state === 'ok' && frame">
        <span class="pill pill--ok">Payment received</span>
        <h1>You're on the wall. Forever.</h1>
        <ShareStory v-if="!isDemo" :frame="frame" :story-url="storyUrl" />
        <p v-else class="muted">Demo: no money moved. Heartbeat #{{ frame.number?.toLocaleString('en-US') }} at cell ({{ frame.x }}, {{ frame.y }}); the story card is drawn by the API, so it's skipped here.</p>
        <div class="actions">
          <NuxtLink :to="frame.number ? `/?n=${frame.number}&mine=1` : `/?frame=${frame.id}&mine=1`" class="btn btn--ghost btn--lg">See it on the wall</NuxtLink>
          <NuxtLink :to="buyLink()" class="btn btn--ghost btn--lg">Add another frame</NuxtLink>
          <NuxtLink :to="meLink()" class="btn btn--ghost btn--lg">Your profile</NuxtLink>
        </div>
        <SaveKey />
      </template>
      <template v-else>
        <h1>We couldn't find that frame</h1>
        <p class="muted">If you just paid, it may take a moment to appear.</p>
        <NuxtLink to="/" class="btn btn--lg">Back to the wall</NuxtLink>
      </template>
    </main>
  </div>
</template>

<style scoped>
.main {
  max-width: 560px;
  margin: 0 auto;
  padding: 56px 24px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}
.main--wide { max-width: 760px; }
h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 34px); }
.muted { margin: 0; color: var(--muted); line-height: 1.5; }
.gifthead { display: flex; gap: 18px; align-items: flex-start; }
.gifthead__box { width: 88px; height: 88px; flex: none; }
.gifthead > div { display: flex; flex-direction: column; gap: 8px; }
.giftlink { display: flex; flex-direction: column; gap: 12px; width: 100%; }
.giftlink .input { width: 100%; font-size: 14px; }
.giftlink__actions { display: flex; flex-wrap: wrap; gap: 12px; }
.small { font-size: 13px; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; padding-top: 8px; border-top: 1px solid var(--line-soft); width: 100%; }
@media (max-width: 640px) {
  .main { padding: 32px 16px; }
  h1 { font-size: 28px; }
}
</style>
