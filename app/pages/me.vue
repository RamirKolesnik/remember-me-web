<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
// My frames: the frames and gifts of this browser's owner key, the key itself
// (to save), and a way to use a key from another device.
import { fromApi, type ApiFrame, type WallFrame } from '~/composables/useWall'
import { readOwnerKey, setOwnerKey } from '~/shared/owner'
import { giftLink } from '~/shared/gifts'
import { tierOf } from '~/shared/tiers'
import { zoneOfCell } from '~/shared/wall'
import type { OwnCommunity } from '~/components/CommunityEditor.vue'

useHead({ title: 'My frames — The Living Wall' })

const api = useApi()
const config = useRuntimeConfig()
const hasKey = ref(false)
const state = ref<'idle' | 'loading' | 'ok' | 'error'>('idle')
const frames = ref<WallFrame[]>([])
// Gifts given and not opened yet: once opened, a gift is the recipient's.
const gifts = ref<(WallFrame & { link: string | null })[]>([])
// Groups round your frames: how many settled round each, and the communities you named.
const groupOf = ref(new Map<number, { members: number; inGroup: boolean }>())
const communities = ref<OwnCommunity[]>([])
const { remember: rememberGroups } = useMyGroups()
/** Your frames with people round them, or that head a community: most people first. */
const growing = computed(() => frames.value
  .map((f) => ({ f, members: groupOf.value.get(f.id)?.members ?? 0, community: communities.value.find((c) => c.headFrameId === f.id) ?? null }))
  .filter((g) => g.community || (g.members > 0 && !groupOf.value.get(g.f.id)?.inGroup))
  .sort((a, b) => b.members - a.members))
function onSaved(c: OwnCommunity) {
  communities.value = [...communities.value.filter((x) => x.id !== c.id), c]
}

async function load() {
  hasKey.value = !!readOwnerKey()
  if (!api.live || !hasKey.value) return
  state.value = 'loading'
  try {
    const res = await api.get<{
      frames: (ApiFrame & { members?: number; inGroup?: boolean })[]
      gifts: (ApiFrame & { giftToken: string | null })[]
      communities?: OwnCommunity[]
    }>('/me/frames', api.ownerIfAny())
    frames.value = res.frames.map(fromApi)
    groupOf.value = new Map(res.frames.map((f) => [f.id, { members: f.members ?? 0, inGroup: !!f.inGroup }]))
    communities.value = res.communities ?? []
    rememberGroups(res.frames)
    // Back from a frame card's "Name your community": scroll to that frame's form.
    if (window.location.hash.startsWith('#community-')) {
      nextTick(() => document.querySelector(window.location.hash)?.scrollIntoView({ block: 'start' }))
    }
    gifts.value = res.gifts.filter((g) => g.gift === 'wrapped').map((g) => ({
      ...fromApi(g),
      link: g.giftToken ? giftLink(window.location.origin, config.app.baseURL, g.giftToken) : null,
    }))
    state.value = 'ok'
  } catch {
    state.value = 'error'
  }
}
onMounted(load)

// A key from another device.
const typed = ref('')
const keyError = ref('')
const switched = ref(false)
// Re-reads the key in Save your key after a switch.
const keyVersion = ref(0)
async function useKey() {
  keyError.value = ''
  if (!setOwnerKey(typed.value)) {
    keyError.value = "That doesn't look like a key. It's 36 characters, like 0f8e4c2a-9b1d-4e3f-a6c7-1234567890ab."
    return
  }
  typed.value = ''
  switched.value = true
  keyVersion.value++
  await load()
}

const copiedId = ref<number | null>(null)
// Shown under the list when copying is refused, to copy by hand.
const shownLink = ref<string | null>(null)
async function copy(id: number, link: string) {
  if (await copyText(link)) {
    copiedId.value = id
    setTimeout(() => { if (copiedId.value === id) copiedId.value = null }, 2500)
  } else {
    shownLink.value = link
  }
}

const num = (f: WallFrame) => f.number ? `#${f.number.toLocaleString('en-US')}` : ''
const zoneName = (f: WallFrame) => tierOf(zoneOfCell(f.x, f.y).id).name
const wallLink = (f: WallFrame) => f.number ? `/?n=${f.number}` : `/?frame=${f.id}`
</script>

<template>
  <div class="page">
    <SiteHeader />
    <main class="main">
      <h1>My frames</h1>

      <p v-if="!api.live" class="muted">This is the demo wall: nothing is bought here, so there's nothing to show.</p>
      <p v-else-if="!hasKey" class="muted">
        Nothing yet. Frames and gifts you buy in this browser show up here. Bought them on another device? Use your key below.
      </p>
      <p v-else-if="state === 'loading'" class="muted">Loading…</p>
      <p v-else-if="state === 'error'" class="muted">Couldn't load your frames. Try again in a minute.</p>

      <template v-if="state === 'ok'">
        <p v-if="switched" class="pill pill--ok">Key saved in this browser.</p>
        <section class="list" aria-labelledby="own">
          <h2 id="own">On the wall</h2>
          <p v-if="!frames.length" class="muted">No frames of yours yet.</p>
          <ul v-else>
            <li v-for="f in frames" :key="f.id" class="row">
              <div class="row__pic">
                <img v-if="f.photoUrl" :src="f.photoUrl" alt="">
                <span v-else>{{ f.initials }}</span>
              </div>
              <div class="row__main">
                <b>{{ f.name }}</b>
                <span>Heartbeat {{ num(f) }} · {{ zoneName(f) }}<template v-if="f.gift"> · a gift to you</template></span>
              </div>
              <NuxtLink :to="wallLink(f)" class="btn btn--ghost">On the wall</NuxtLink>
            </li>
          </ul>
        </section>

        <section v-if="growing.length" class="list" aria-labelledby="comms">
          <h2 id="comms">Communities</h2>
          <CommunityEditor v-for="g in growing" :key="`${keyVersion}-${g.f.id}`" :frame="g.f" :members="g.members" :community="g.community" @saved="onSaved" />
        </section>

        <ProfileEditor v-if="frames.length" :key="keyVersion" :frames="frames" />

        <p v-if="shownLink" class="muted">Couldn't copy. Select the gift link and copy it: <input class="input shown" :value="shownLink" readonly @focus="($event.target as HTMLInputElement).select()"></p>
        <section class="list" aria-labelledby="given">
          <h2 id="given">Gifts waiting to be opened</h2>
          <p v-if="!gifts.length" class="muted">
            None right now. <NuxtLink :to="{ path: '/immortalize', query: { gift: '1' } }">Gift a spot</NuxtLink> — it waits on the wall, wrapped, until they open it.
            Once opened, a gift is theirs and leaves this list.
          </p>
          <ul v-else>
            <li v-for="g in gifts" :key="g.id" class="row">
              <div class="row__pic row__pic--gift">
                <GiftBox />
              </div>
              <div class="row__main">
                <b>Not opened yet</b>
                <span>Heartbeat {{ num(g) }} · {{ zoneName(g) }} · cell ({{ g.x }}, {{ g.y }})</span>
              </div>
              <button v-if="g.link" type="button" class="btn" @click="copy(g.id, g.link)">{{ copiedId === g.id ? 'Copied' : 'Copy gift link' }}</button>
            </li>
          </ul>
        </section>
      </template>

      <SaveKey v-if="api.live" :key="keyVersion" />

      <form v-if="api.live" class="other" @submit.prevent="useKey">
        <label class="field__label" for="otherkey">Use a key from another device</label>
        <div class="other__row">
          <input id="otherkey" v-model="typed" class="input" placeholder="0f8e4c2a-9b1d-4e3f-a6c7-1234567890ab" autocomplete="off" spellcheck="false">
          <button type="submit" class="btn btn--ghost" :aria-disabled="!typed.trim()">Use this key</button>
        </div>
        <span v-if="keyError" class="field__error">{{ keyError }}</span>
        <span v-else class="field__hint">
          This browser will then show that key's frames and gifts.<template v-if="hasKey"> Save the current key first if you bought anything with it.</template>
        </span>
      </form>
    </main>
  </div>
</template>

<style scoped>
.main {
  max-width: 720px;
  margin: 0 auto;
  padding: 40px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 34px); }
h2 { margin: 0; font-size: 17px; font-weight: 600; }
.muted { margin: 0; color: var(--muted); line-height: 1.5; }
.pill { align-self: flex-start; margin: 0; }
.list { display: flex; flex-direction: column; gap: 12px; }
.list ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--paper);
}
.row__pic {
  width: 48px;
  height: 48px;
  flex: none;
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-weight: 600;
}
.row__pic img, .row__pic svg { width: 100%; height: 100%; object-fit: cover; }
.row__pic--gift { background: none; }
.row__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.row__main b { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row__main span { font-size: 13px; color: var(--muted); }
.shown { width: 100%; margin-top: 6px; font-size: 13px; }
.other { display: flex; flex-direction: column; gap: 8px; }
.other__row { display: flex; gap: 8px; flex-wrap: wrap; }
.other__row .input { flex: 1 1 280px; font-family: ui-monospace, monospace; font-size: 14px; }
@media (max-width: 640px) {
  .main { padding: 28px 16px 48px; }
  h1 { font-size: 28px; }
  .row { flex-wrap: wrap; }
  .row .btn { flex: 1 1 100%; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.row) { position: relative; }
.row { isolation: isolate; }
.row::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
