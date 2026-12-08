<script setup lang="ts">
// A public profile: /p/?u=<handle>. Opt-in: an owner key publishes it from
// "My frames". Its heartbeat line, its constellation of frames, the tags it
// collected and every frame it shows. A prerendered page, so the link answers
// 200 (/p/<handle> is sent here by p/[handle].vue).
import { ApiError } from '~/composables/useApi'
import { profileFrames, type ApiProfile, type MyProfile, type ProfileFrame } from '~/composables/useProfile'
import { normalizeHandle, handleError } from '~/shared/profile'
import { beatsOf, cellsFromHeart, collectionOf, profileLink } from '~/shared/pulse'
import { countryName } from '~/shared/countries'
import { frameAccent } from '~/shared/tags'
import { isFounder, luckyKind } from '~/shared/wall'
import { readOwnerKey } from '~/shared/owner'
import { copyText } from '~/shared/clipboard'

const route = useRoute()
const api = useApi()
const config = useRuntimeConfig()
const { milestones } = usePricing()

const state = ref<'loading' | 'ok' | 'missing' | 'error' | 'demo'>('loading')
const profile = ref<ApiProfile | null>(null)
const frames = ref<ProfileFrame[]>([])
const mine = ref(false)
const handle = computed(() => normalizeHandle(String(route.query.u ?? '')))

useHead(() => ({
  title: profile.value ? `${profile.value.name} (@${profile.value.handle}) — The Living Wall` : 'Profile — The Living Wall',
}))

async function open(h: string) {
  if (!api.live) {
    state.value = 'demo'
    return
  }
  if (handleError(h) && handleError(h) !== 'handle_reserved') {
    state.value = 'missing'
    return
  }
  try {
    const p = await api.get<ApiProfile>(`/profiles/${h}`)
    profile.value = p
    frames.value = profileFrames(p)
    state.value = 'ok'
  } catch (err) {
    state.value = err instanceof ApiError && err.status === 404 ? 'missing' : 'error'
    return
  }
  // Your own profile: a way to change it.
  if (readOwnerKey()) {
    try {
      const me = await api.get<MyProfile>('/me/profile', api.ownerIfAny())
      mine.value = me.profile?.handle === profile.value?.handle
    } catch { /* not yours, or the API is busy: no edit link */ }
  }
}
// On a direct load the prerendered page hydrates without the query and only
// then moves to the real address: wait for the handle (as on the gift page).
let started = ''
onMounted(() => {
  watch(handle, (h) => {
    if (!h || h === started) return
    started = h
    open(h)
  }, { immediate: true })
  setTimeout(() => {
    if (started) return
    started = handle.value || '-'
    if (handle.value) open(handle.value)
    else state.value = 'missing'
  }, 4000)
})

const now = ref(Date.now())
const beats = computed(() => profile.value
  ? beatsOf(frames.value, profile.value.giftsGiven, now.value, (f) => isFounder(f.number) || luckyKind(f.number) !== null)
  : [])
const since = computed(() => beats.value[0]?.t ?? null)
const days = computed(() => since.value ? Math.max(1, Math.round((now.value - since.value) / 86_400_000)) : 0)
const sinceText = computed(() => since.value
  ? new Date(since.value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  : '')
const closest = computed(() => frames.value.length ? Math.min(...frames.value.map(cellsFromHeart)) : null)
const tagsHeld = computed(() => collectionOf(frames.value, milestones.value).filter((t) => t.numbers.length).length)
// Their newest frame: its country under the name, its zone around the photo,
// and the spot next to it that "Claim a spot next to" starts from.
const newest = computed(() => frames.value[frames.value.length - 1] ?? null)
const country = computed(() => [...frames.value].reverse().find((f) => f.country)?.country ?? null)
const accent = computed(() => newest.value ? frameAccent(newest.value) : 'var(--heart)')
const founder = computed(() => frames.value.some((f) => isFounder(f.number)))
const initials = computed(() => (profile.value?.name ?? '').trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?')
const nearby = computed(() => newest.value ? { path: '/immortalize', query: { near: `${newest.value.x},${newest.value.y}` } } : '/immortalize')

const toast = ref('')
async function share() {
  if (!profile.value) return
  const url = profileLink(window.location.origin, config.app.baseURL, profile.value.handle)
  const text = `${profile.value.name} on The Living Wall: ${frames.value.length} heartbeats, forever.`
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: 'The Living Wall', text, url }) } catch { /* closed */ }
    return
  }
  toast.value = (await copyText(url)) ? 'Link copied' : url
  setTimeout(() => { toast.value = '' }, 2500)
}

const num = (f: ProfileFrame) => f.number ? `#${f.number.toLocaleString('en-US')}` : ''
const day = (t: number | null) => t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
</script>

<template>
  <div class="page">
    <SiteHeader />
    <main class="main">
      <p v-if="state === 'loading'" class="muted">Loading…</p>
      <div v-else-if="state === 'demo'" class="empty">
        <h1>Profiles live on the real wall</h1>
        <p class="muted">This is the demo wall: nobody has a profile here.</p>
        <NuxtLink to="/" class="btn btn--ghost">Back to the wall</NuxtLink>
      </div>
      <div v-else-if="state === 'missing'" class="empty">
        <h1>No one is @{{ handle || '…' }} yet</h1>
        <p class="muted">The profile may have been taken down. The frames stay on the wall either way.</p>
        <NuxtLink to="/" class="btn btn--ghost">Back to the wall</NuxtLink>
      </div>
      <div v-else-if="state === 'error'" class="empty">
        <h1>Couldn't load this profile</h1>
        <p class="muted">Try again in a minute.</p>
      </div>

      <template v-else-if="profile">
        <section class="who" aria-label="Who">
          <div class="who__face" :style="{ '--zone': accent }">
            <div class="who__pic">
              <img v-if="profile.photoUrl" :src="profile.photoUrl" :alt="`Photo of ${profile.name}`">
              <span v-else>{{ initials }}</span>
            </div>
            <span v-if="founder" class="who__star" title="Founder" aria-hidden="true">★</span>
          </div>
          <div class="who__main">
            <div class="who__names">
              <h1>{{ profile.name }}</h1>
              <span class="who__handle">@{{ profile.handle }}</span>
            </div>
            <div class="who__meta">
              <span v-if="country" class="who__from">
                <span class="fi who__flag" :class="`fi-${country.toLowerCase()}`" aria-hidden="true" />
                {{ countryName(country) }}
              </span>
              <span v-if="since" class="who__since">
                <span class="who__dot" aria-hidden="true" />
                Beating since {{ sinceText }} · {{ days }} {{ days === 1 ? 'day' : 'days' }}
              </span>
            </div>
            <p v-if="profile.bio" class="who__bio">{{ profile.bio }}</p>
            <div class="who__actions">
              <NuxtLink :to="nearby" class="btn btn--lg">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                Claim a spot next to @{{ profile.handle }}
              </NuxtLink>
              <button type="button" class="btn btn--ghost btn--lg" @click="share">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" /></svg>
                Share profile
              </button>
              <NuxtLink v-if="mine" to="/me#profile" class="btn btn--ghost btn--lg">Edit profile</NuxtLink>
            </div>
            <p v-if="toast" class="toast" role="status">{{ toast }}</p>
          </div>
          <dl class="stats">
            <div><dt>Heartbeats</dt><dd>{{ frames.length }}</dd></div>
            <div><dt>Gifts given</dt><dd>{{ profile.giftsGiven.length }}</dd></div>
            <div><dt>Tags</dt><dd>{{ tagsHeld }}<small> / 6</small></dd></div>
            <div v-if="closest !== null"><dt>From the heart</dt><dd>{{ closest }}<small>&nbsp;{{ closest === 1 ? 'cell' : 'cells' }}</small></dd></div>
          </dl>
        </section>

        <ProfileBeats v-if="beats.length" :beats="beats" :title="`@${profile.handle}'s heartbeat`" />

        <div class="pair">
          <ProfileConstellation :frames="frames" title="On the wall" />
          <TagCollection :frames="frames" />
        </div>

        <section class="frames" aria-labelledby="frames-title">
          <h2 id="frames-title">Frames</h2>
          <ul>
            <li v-for="f in frames" :key="f.id" class="fr" :style="{ '--zone': frameAccent(f) }">
              <div class="fr__top">
                <div class="fr__pic" :style="{ background: f.color, color: f.ink }">
                  <img v-if="f.photoUrl" :src="f.photoUrl" :alt="`Photo of ${f.name}`" loading="lazy">
                  <span v-else>{{ f.initials }}</span>
                </div>
                <div class="fr__who">
                  <b>Heartbeat {{ num(f) }}</b>
                  <span>{{ day(f.beatAt) }}<template v-if="f.gift"> · a gift</template></span>
                </div>
              </div>
              <FrameTags :frame="f" />
              <p v-if="f.note" class="fr__note">{{ f.note }}</p>
              <NuxtLink v-if="f.number" :to="`/?n=${f.number}`" class="fr__fly">
                Fly to it
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </NuxtLink>
            </li>
          </ul>
        </section>

        <section class="next" aria-label="Claim a spot nearby">
          <div>
            <b>Beat next to {{ profile.name.split(' ')[0] }}</b>
            <span>Your frame, a few cells from theirs. Forever.</span>
          </div>
          <NuxtLink :to="nearby" class="btn btn--lg">Claim a spot next to @{{ profile.handle }}</NuxtLink>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.main {
  max-width: 1120px;
  margin: 0 auto;
  padding: 48px 32px 80px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.muted { margin: 0; color: var(--muted); line-height: 1.5; }
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 40px 0; }
.empty h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 30px); }

.who { display: flex; flex-wrap: wrap; gap: 32px; align-items: center; }
.who__face { position: relative; flex: none; }
.who__pic {
  width: 168px;
  height: 168px;
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #5A1E36, #2A0E19);
  color: var(--accent-ink);
  font-family: var(--font-display);
  font-size: 56px;
  font-weight: 600;
  box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--zone), 0 0 60px color-mix(in srgb, var(--zone) 35%, transparent);
}
.who__pic img { width: 100%; height: 100%; object-fit: cover; }
.who__star {
  position: absolute;
  right: -10px;
  bottom: -10px;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0;
  border: 0; box-shadow: inset 0 0 0 2px color-mix(in srgb, #E5453A 40%, transparent);
  background: color-mix(in srgb, #E5453A 22%, var(--paper));
  color: #E5453A;
  font-size: 17px;
}
.who__main { flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.who__names { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
h1 { margin: 0; font-family: var(--font-display); font-size: 44px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.05; overflow-wrap: anywhere; }
.who__handle { font-size: 18px; color: var(--muted); }
.who__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: 14px; color: var(--ink-2); }
.who__from, .who__since { display: inline-flex; align-items: center; gap: 8px; }
.who__flag { width: 20px; height: 15px; line-height: 1; border-radius: 0; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14); }
.who__dot { width: 8px; height: 8px; border-radius: 0; background: var(--heart); box-shadow: 0 0 0 4px var(--heart-soft); }
.who__bio { margin: 4px 0 0; max-width: 620px; font-size: 16px; line-height: 1.55; color: var(--ink-2); overflow-wrap: anywhere; white-space: pre-line; }
.who__actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
.toast { margin: 0; font-size: 13px; color: var(--ok); overflow-wrap: anywhere; }
.stats { flex: 0 1 260px; margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.stats div { position: relative; isolation: isolate; padding: 14px; border-radius: 0; clip-path: var(--px-soft); background: var(--paper); border: 0; }
.stats div::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--line-soft); clip-path: var(--px-soft-ring); }
.stats dt { font-size: 12px; color: var(--muted); }
.stats dd { margin: 4px 0 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 28px; }
.stats small { font-size: 14px; color: var(--muted); font-weight: 500; }

.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 24px; align-items: start; }

.frames { display: flex; flex-direction: column; gap: 16px; }
h2 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 19px; }
.frames ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 16px; }
.fr {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 0; clip-path: var(--px-soft);
  background: linear-gradient(180deg, color-mix(in srgb, var(--zone) 16%, transparent), transparent 120px), var(--paper);
  border: 0; --ring: color-mix(in srgb, var(--zone) 70%, transparent);
}
.fr__top { display: flex; gap: 12px; align-items: center; }
.fr__pic {
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 600;
  box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--zone);
}
.fr__pic img { width: 100%; height: 100%; object-fit: cover; }
.fr__who { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.fr__who b { font-family: var(--font-display); font-size: 16px; font-weight: 600; }
.fr__who span { font-size: 12px; color: var(--muted); }
.fr__note { margin: 0; font-size: 14px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; }
.fr__fly {
  align-self: flex-start;
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background: var(--paper-2);
  color: var(--ink);
  font-size: 13px;
  text-decoration: none;
}
.fr__fly:hover { color: var(--ink); border-color: var(--line-strong); }

.next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 24px;
  border-radius: 0; clip-path: var(--px-soft);
  background: linear-gradient(90deg, rgba(207, 49, 42, 0.18), rgba(207, 49, 42, 0.04));
  border: 0; --ring: rgba(207, 49, 42, 0.3);
}
.next div { display: flex; flex-direction: column; gap: 4px; }
.next b { font-family: var(--font-display); font-size: 22px; font-weight: 600; }
.next span { font-size: 14px; color: var(--ink-2); }

@media (max-width: 640px) {
  .main { padding: 28px 16px 48px; }
  .who { gap: 20px; }
  .who__pic { width: 112px; height: 112px; font-size: 40px; border-radius: 0; clip-path: var(--px-soft); }
  h1 { font-size: 30px; }
  .who__actions .btn { flex: 1 1 100%; }
  .stats { flex-basis: 100%; }
  .next .btn { flex: 1 1 100%; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.fr) { position: relative; }
.fr { isolation: isolate; }
.fr::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.fr__fly) { position: relative; }
.fr__fly { isolation: isolate; }
.fr__fly::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.next) { position: relative; }
.next { isolation: isolate; }
.next::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
