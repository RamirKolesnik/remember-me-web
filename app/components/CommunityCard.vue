<script setup lang="ts">
// A community's plate: its name, what it is about, how many people are in it,
// its place in the top and its head. "Join this community" opens the spot
// picker on the free cells round its edge.
import type { WallFrame } from '~/composables/useWall'
import type { CommunityInfo } from '~/composables/useCommunities'
import { communityLink } from '~/shared/share'
import { copyText } from '~/shared/clipboard'
import { guestLink, meLink } from '~/shared/profileBook'
import { ordinal } from '~/shared/countries'
import { buyLink } from '~/shared/buy'

const props = defineProps<{ id: number }>()
const emit = defineEmits<{ close: []; head: [frame: WallFrame] }>()
const config = useRuntimeConfig()
const { info } = useCommunities()
const me = useMe()

const c = ref<CommunityInfo | null>(null)
const state = ref<'loading' | 'ok' | 'missing'>('loading')
watch(() => props.id, async (id) => {
  state.value = 'loading'
  const got = await info(id)
  if (props.id !== id) return
  c.value = got
  state.value = got ? 'ok' : 'missing'
}, { immediate: true })

const fmt = (n: number) => n.toLocaleString('en-US')
/** The head's profile in the book; the visitor's own at their Profile tab. */
const headProfile = computed(() => {
  const h = c.value?.headHandle
  return !h ? null : me.profile.value?.handle === h ? meLink() : guestLink(h)
})
const headNumber = computed(() => c.value?.head.number ? `Heartbeat #${fmt(c.value.head.number)}` : '')

const toast = ref<string | null>(null)
async function share() {
  if (!c.value) return
  const url = communityLink(window.location.origin, config.app.baseURL, c.value.id)
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: c.value.name, text: `${c.value.name} — a community on The Living Wall. Join us.`, url })
    } catch { /* closed the sheet */ }
    return
  }
  toast.value = (await copyText(url)) ? 'Link copied' : url
  setTimeout(() => { toast.value = null }, 2500)
}
</script>

<template>
  <section class="comm px-box" :aria-label="c ? `Community ${c.name}` : 'Community'">
    <button type="button" class="comm__close icon-btn" aria-label="Close" @click="emit('close')">
      <UiIcon icon="close" />
    </button>
    <span class="comm__kind">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
      Community
    </span>
    <p v-if="state === 'loading'" class="comm__muted">Loading…</p>
    <p v-else-if="state === 'missing' || !c" class="comm__muted">This community isn't on the wall any more.</p>
    <template v-else>
      <h2 class="comm__name">{{ c.name }}</h2>
      <p class="comm__stats">
        <b>{{ fmt(c.members) }}</b> {{ c.members === 1 ? 'member' : 'members' }}
        <span aria-hidden="true">·</span>
        {{ ordinal(c.place) }} of {{ fmt(c.of) }} on the wall
      </p>
      <p v-if="c.description" class="comm__about">{{ c.description }}</p>
      <button type="button" class="comm__head" @click="emit('head', c.head)">
        <span class="comm__pic" :style="{ background: c.head.color, color: c.head.ink }">
          <img v-if="c.head.photoUrl" :src="c.head.photoUrl" alt="">
          <template v-else>{{ c.head.initials }}</template>
        </span>
        <span class="comm__who">
          <span class="comm__role">Head</span>
          <b>{{ c.head.name }}</b>
          <span class="comm__meta">{{ headNumber }}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      <NuxtLink v-if="headProfile" class="comm__profile" :to="headProfile">@{{ c.headHandle }} · Profile →</NuxtLink>
      <div class="comm__actions">
        <button type="button" class="act" @click="share">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" /></svg>
          Share
        </button>
        <NuxtLink :to="buyLink({ join: c.id })" class="act act--main">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          Join this community
        </NuxtLink>
      </div>
      <p v-if="toast" class="comm__toast" role="status">{{ toast }}</p>
      <p class="comm__hint">Pick a free spot touching its edge and you're in. The more people, the higher it climbs.</p>
    </template>
  </section>
</template>

<style scoped>
.comm {
  position: relative;
  width: 320px;
  max-width: 100%;
  --px-bg: linear-gradient(180deg, color-mix(in srgb, var(--community) 16%, transparent), transparent 140px),
    #160D11;
  --px-line: color-mix(in srgb, var(--community) 70%, #160D11);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  filter: var(--px-shadow);
}
.comm__close { position: absolute; top: 8px; right: 8px; border: 0; }
.comm__kind {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 0; clip-path: var(--px-round);
  background: var(--community-soft);
  color: var(--community);
  font-size: 12px;
  font-weight: 700;
}
.comm__name {
  margin: 0;
  padding-right: 36px;
  font-family: var(--font);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.comm__stats { margin: -4px 0 0; font-size: 13px; color: var(--ink-2); display: flex; gap: 6px; flex-wrap: wrap; }
.comm__stats b { color: var(--community); }
.comm__about { margin: 0; font-size: 15px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; white-space: pre-line; }
.comm__muted { margin: 0; font-size: 14px; color: var(--muted); }
.comm__head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  clip-path: var(--px-soft);
  --ring: var(--px-edge);
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.comm__head:hover { background: var(--line-soft); }
.comm__head > svg { color: var(--muted); flex: none; }
.comm__pic {
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  box-shadow: 0 0 0 2px #160D11, 0 0 0 4px var(--community);
}
.comm__pic img { width: 100%; height: 100%; object-fit: cover; }
.comm__who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.comm__who b { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.comm__role { font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--community); }
.comm__meta { font-size: 12px; color: var(--muted); }
.comm__profile { align-self: flex-start; font-size: 13px; color: var(--amber-ink); text-decoration: none; }
.comm__profile:hover { text-decoration: underline; }
.comm__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; }
.act {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 12px;
  border: 0;
  clip-path: var(--px-soft);
  --ring: var(--px-edge);
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.act:hover { background: var(--line); color: var(--ink); }
.act:focus-visible { outline: none; --ring: var(--accent); }
.act--main { margin-left: auto; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.22); background: var(--community); color: #062A30; }
.act--main:hover { background: color-mix(in srgb, var(--community) 85%, #fff); color: #062A30; }
.comm__toast { margin: -2px 0 0; font-size: 12px; color: var(--ok); overflow-wrap: anywhere; }
.comm__hint { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.45; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.comm__head) { position: relative; }
.comm__head { isolation: isolate; }
.comm__head::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.act) { position: relative; }
.act { isolation: isolate; }
.act::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
