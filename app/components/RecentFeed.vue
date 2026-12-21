<script setup lang="ts">
import { fromApi, type WallFrame } from '~/composables/useWall'
import { newcomers, newestNumber, timeAgo } from '~/shared/recent'
import { isHeart, zoneOfFrame } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { beatStep, bpm, heartbeatLabel, purchasesLastHour } from '~/shared/heartbeat'
import { buyLink } from '~/shared/buy'
import { HEART_SMALL, spritePaths } from '~/canvas/folio'

// embedded: inside a phone sheet, which does the folding; no header of its own.
const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
const emit = defineEmits<{ pick: [frame: WallFrame]; arrived: [count: number]; latest: [frame: WallFrame] }>()

const LIMIT = 12
const STORAGE_KEY = 'rm.feed.collapsed'

const { frames: wallFrames, status, addFrames, byId, isDemo } = useWall()
// The newest frames come with the shared poll (useLive, every 10 s while the tab is visible).
const { recent } = useLive()

const items = shallowRef<WallFrame[]>([])
/** Hidden until the first answer, so an API without the feed shows nothing. */
const loaded = ref(false)
const fresh = ref(new Set<number>())
const unseen = ref(0)
const collapsed = ref(false)
const now = ref(Date.now())
let seen: number | null = null
let ticker: ReturnType<typeof setInterval> | null = null
let mobile = false

const fmt = (n: number) => n.toLocaleString('en-US')
/** The heart's pace over the last hour ("6 bpm · …"), at the top of the Live tab: a little heart beats at it. */
const pulse = computed(() => {
  const n = purchasesLastHour(wallFrames.value, now.value)
  const every = beatStep(n).every
  // A pop of about a quarter of a second, whatever the pace.
  const kind = every >= 6 ? 'slow' : every >= 2.5 ? 'mid' : 'fast'
  return { bpm: bpm(n), note: heartbeatLabel(n).split(' · ').slice(1).join(' · '), beat: { animation: `feed-beat-${kind} ${every}s steps(1, end) infinite` } }
})
const HEART = spritePaths(HEART_SMALL, { '#': '#E5453A', h: '#FF8A7A', s: '#A8231C' })

/** Where the frame is, as plain text in the zone's colour (no tag chips in the feed). */
function placeOf(f: WallFrame): { name: string; color: string } {
  if (isHeart(f.x, f.y, f.size)) return { name: 'Heart', color: 'var(--heart)' }
  const t = tierOf(zoneOfFrame(f.x, f.y, f.size).id)
  return { name: t.name, color: t.accent }
}

/** Takes a fresh list of the newest frames: marks newcomers, puts them on the wall. */
function take(list: WallFrame[]) {
  const ids = newcomers(seen, list)
  seen = newestNumber(seen, list)
  if (ids.length) {
    fresh.value = new Set([...fresh.value, ...ids])
    if (collapsed.value) unseen.value += ids.length
    emit('arrived', ids.length)
    // The newest of them, for the toast over the wall.
    const newest = list.filter((f) => ids.includes(f.id)).sort((a, b) => (b.number ?? 0) - (a.number ?? 0))[0]
    if (newest) emit('latest', byId(newest.id) ?? newest)
    // The highlight fades; the CSS animation runs once per element.
    setTimeout(() => {
      const next = new Set(fresh.value)
      ids.forEach((id) => next.delete(id))
      fresh.value = next
    }, 6_000)
  }
  // Same objects as on the wall, so the selected frame matches.
  addFrames(list)
  items.value = list.map((f) => byId(f.id) ?? f)
  loaded.value = true
}

/** Demo wall: the newest demo frames, as if they arrived over the last hours. */
function demoFeed() {
  const top = [...wallFrames.value].sort((a, b) => (b.number ?? 0) - (a.number ?? 0)).slice(0, LIMIT)
  const t = Date.now()
  let ago = 40_000
  items.value = top.map((f, i) => {
    ago += (i * 7 + 3) * 60_000
    return { ...f, liveAt: t - ago }
  })
  loaded.value = true
}

function onVisible() {
  if (document.visibilityState === 'visible') now.value = Date.now()
}

// Each answer of the poll, once the wall is loaded (take() puts the frames on it).
watch([status, recent], ([s, list]) => {
  if (s !== 'ready') return
  if (isDemo) demoFeed()
  else if (list) take(list.map(fromApi))
}, { immediate: true })

function toggle() {
  collapsed.value = !collapsed.value
  if (!collapsed.value) unseen.value = 0
  if (!mobile) {
    try { localStorage.setItem(STORAGE_KEY, collapsed.value ? '1' : '0') } catch { /* private mode */ }
  }
}

function pick(f: WallFrame) {
  emit('pick', f)
  if (mobile) collapsed.value = true
}

onMounted(() => {
  mobile = window.matchMedia('(max-width: 720px)').matches
  if (props.embedded) collapsed.value = false
  else if (mobile) collapsed.value = true
  else {
    try { collapsed.value = localStorage.getItem(STORAGE_KEY) === '1' } catch { /* private mode */ }
  }
  ticker = setInterval(() => { now.value = Date.now() }, 30_000)
  document.addEventListener('visibilitychange', onVisible)
})

onBeforeUnmount(() => {
  if (ticker) clearInterval(ticker)
  document.removeEventListener('visibilitychange', onVisible)
})

const stack = computed(() => items.value.slice(0, 3))
</script>

<template>
  <section v-if="loaded" class="feed" :class="{ 'feed--collapsed': collapsed, 'feed--embedded': embedded }" aria-label="Just immortalized">
    <button
      v-if="!embedded"
      type="button"
      class="feed__head"
      :aria-expanded="!collapsed"
      aria-controls="feed-list"
      @click="toggle"
    >
      <span class="feed__live" :class="{ 'feed__live--on': !isDemo }" aria-hidden="true" />
      <span class="feed__title">Just immortalized</span>
      <span v-if="collapsed && stack.length" class="feed__stack" aria-hidden="true">
        <span v-for="f in stack" :key="f.id" class="feed__mini" :style="{ background: f.color, color: f.ink }">
          <GiftBox v-if="f.gift === 'wrapped'" class="giftpic" />
          <img v-else-if="f.photoUrl" :src="f.photoUrl" alt="">
          <template v-else>{{ f.initials }}</template>
        </span>
      </span>
      <span v-if="collapsed && unseen" class="feed__badge">+{{ unseen }}<span class="sr-only"> new</span></span>
      <svg class="feed__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>

    <div v-show="!collapsed" id="feed-list" class="feed__body">
      <p v-if="embedded" class="feed__now">
        <svg class="feed__beat" :style="pulse.beat" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
          <path v-for="p in HEART" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
        <b class="feed__bpm">{{ pulse.bpm }}</b><span class="feed__unit">bpm</span>
        <span v-if="pulse.note" class="feed__bpm-note">{{ pulse.note }}</span>
      </p>
      <p v-if="!items.length" class="feed__empty">
        Nobody yet. <NuxtLink :to="buyLink()">Be the first.</NuxtLink>
      </p>
      <TransitionGroup v-else tag="ol" name="feed" class="feed__list" aria-live="polite">
        <li v-for="f in items" :key="f.id">
          <button type="button" class="feed__item" :class="{ 'feed__item--fresh': fresh.has(f.id) }" @click="pick(f)">
            <span class="feed__slot"><span class="feed__bevel">
              <span class="feed__avatar" :style="{ background: f.color, color: f.ink }">
                <GiftBox v-if="f.gift === 'wrapped'" class="giftpic" />
                <img v-else-if="f.photoUrl" :src="f.photoUrl" alt="" loading="lazy">
                <template v-else>{{ f.initials }}</template>
              </span>
            </span></span>
            <span class="feed__who">
              <span class="feed__name">
                <span v-if="f.country" class="fi feed__flag" :class="`fi-${f.country.toLowerCase()}`" aria-hidden="true" />
                <span class="feed__nm">{{ f.name }}</span>
              </span>
              <span class="feed__meta">
                <span v-if="f.number" class="feed__num num" :style="{ color: placeOf(f).color }">#{{ fmt(f.number) }}</span>
                <span class="feed__zone">{{ placeOf(f).name }}</span>
              </span>
            </span>
            <time
              v-if="f.liveAt"
              class="feed__time"
              :datetime="new Date(f.liveAt).toISOString()"
            >{{ timeAgo(f.liveAt, now) }}</time>
          </button>
        </li>
      </TransitionGroup>
    </div>
  </section>
</template>

<style scoped>
.feed {
  width: 260px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--panel);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.feed--collapsed { width: auto; align-self: flex-start; }
.feed--embedded {
  width: 100%;
  overflow: visible;
  background: transparent;
  border: 0;
  clip-path: none;
  --ring: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.feed--embedded .feed__body { border-top: 0; }
.feed__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  flex-shrink: 0;
}
.feed__head:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 0; clip-path: var(--px-soft); }
.feed__live { width: 8px; height: 8px; border-radius: 0; background: var(--muted); flex-shrink: 0; }
.feed__live--on { background: #E5453A; box-shadow: 0 0 0 0 rgba(229, 69, 58, 0.5); animation: live 2s infinite; }
.feed__title { flex: 1; font-size: 13px; font-weight: 600; white-space: nowrap; }
.feed__stack { display: flex; }
.feed__mini {
  width: 22px;
  height: 22px;
  margin-left: -6px;
  border: 2px solid var(--paper);
  border-radius: 0; clip-path: var(--px-small);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 600;
}
.feed__mini:first-child { margin-left: 0; }
.feed__mini img { width: 100%; height: 100%; object-fit: cover; }
.feed__badge {
  padding: 1px 6px;
  border-radius: 0; clip-path: var(--px-round);
  background: var(--accent);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.feed__chev { color: var(--muted); transition: transform 0.15s; flex-shrink: 0; }
.feed--collapsed .feed__chev { transform: rotate(-90deg); }
.feed__body {
  min-height: 0;
  overflow-y: auto;
  border-top: 1px solid var(--line-soft);
  overscroll-behavior: contain;
}
/* The rows, on the panel's page (WallPanel.vue, 21.12.2026): the folio's words
   in Pixelify Sans, names and numbers in Inter, pictures in bevelled frames. */
.feed--embedded .feed__body { display: flex; flex-direction: column; gap: 14px; overflow: visible; }
.feed__empty { margin: 0; font-size: 15px; color: #B3A3A7; }
.feed__empty a { color: #EE6A55; }
.feed__list { margin: 0; padding: 0; list-style: none; position: relative; display: flex; flex-direction: column; gap: 2px; }
.feed__item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: calc(100% + 16px);
  margin: 0 -8px;
  padding: 3px 8px;
  border: 2px solid transparent;
  font: inherit;
  color: #EDE3E5;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.feed__item:hover { background: #2C1D24; border-color: #CF312A; }
.feed__item:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
.feed__item--fresh { animation: fresh 6s ease-out; }
/* A picture in a frame: black, then a pewter bevel lit from the top left. */
.feed__slot { flex: none; display: flex; padding: 2px; background: #07050A; }
.feed__bevel { display: flex; padding: 2px; background: #3A2830; box-shadow: inset 2px 2px 0 #5E424B, inset -2px -2px 0 #22161B; }
.feed__avatar {
  width: 36px;
  height: 36px;
  overflow: hidden;
  display: grid;
  place-items: center;
  border: 2px solid #07050A;
  font: 600 13px var(--font);
  letter-spacing: 0.02em;
}
.feed__avatar img { width: 100%; height: 100%; object-fit: cover; }
.feed__who { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.feed__name { display: flex; align-items: center; gap: 7px; min-width: 0; font: 600 15px var(--font); }
.feed__nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.feed__flag { width: 16px; height: 12px; flex: none; line-height: 1; background-size: cover; box-shadow: 0 0 0 1px #07050A; }
.feed__meta { display: flex; align-items: baseline; gap: 7px; font-size: 13px; color: #B3A3A7; white-space: nowrap; min-width: 0; overflow: hidden; }
.feed__num { font: 600 13px var(--font); }
.feed__zone { overflow: hidden; text-overflow: ellipsis; }
/* The heart's pace: a pixel heart beating at it, the number in Inter. */
.feed__now { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14px; color: #EE6A55; }
.feed__beat { flex: none; display: block; filter: drop-shadow(0 3px 0 #07050A); }
.feed__bpm { flex: none; font: 600 18px var(--font); }
.feed__unit { flex: none; }
.feed__bpm-note { min-width: 0; margin-left: 4px; font-size: 13px; color: #B3A3A7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes feed-beat-slow { 0% { transform: scale(1.25); } 3% { transform: none; } }
@keyframes feed-beat-mid { 0% { transform: scale(1.25); } 8% { transform: none; } }
@keyframes feed-beat-fast { 0% { transform: scale(1.25); } 20% { transform: none; } }
.feed__time { flex: none; align-self: flex-start; margin-top: 5px; font-size: 12px; color: #B3A3A7; white-space: nowrap; }

.feed-enter-active { transition: opacity 0.4s, transform 0.4s; }
.feed-enter-from { opacity: 0; transform: translateY(-8px); }
.feed-leave-active { transition: opacity 0.2s; position: absolute; left: 0; right: 0; }
.feed-leave-to { opacity: 0; }
.feed-move { transition: transform 0.4s; }

@keyframes fresh {
  0%, 30% { background: rgba(207, 49, 42, 0.28); }
  100% { background: transparent; }
}
:global(.rm-calm) .feed__beat { animation: none !important; }
@keyframes live {
  0% { box-shadow: 0 0 0 0 rgba(229, 69, 58, 0.5); }
  70% { box-shadow: 0 0 0 6px rgba(229, 69, 58, 0); }
  100% { box-shadow: 0 0 0 0 rgba(229, 69, 58, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .feed__live--on, .feed__item--fresh { animation: none; }
  .feed__beat { animation: none !important; }
  .feed__item--fresh { background: rgba(207, 49, 42, 0.28); }
  .feed-enter-active, .feed-leave-active, .feed-move { transition: none; }
}
@media (max-width: 720px) {
  .feed { width: min(300px, calc(100vw - 24px)); }
  .feed--collapsed { width: auto; }
  .feed--embedded { width: 100%; }
  .feed__item { min-height: 48px; }
}
.giftpic { width: 100%; height: 100%; display: block; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.feed) { position: relative; }
.feed { isolation: isolate; }
.feed::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
