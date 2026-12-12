<script setup lang="ts">
import { HEART, isHeart, ZONES } from '~/shared/wall'
import { fromApi, type ApiFrame, type WallFrame } from '~/composables/useWall'
import type { ClosedZone, Finale, WallView } from '~/components/WallCanvas.vue'
import { unlockText } from '~/shared/news'
import { tierOf } from '~/shared/tiers'
import { countryName } from '~/shared/countries'
import { readMine } from '~/shared/mine'
import { hasTag, SPOTLIGHT_COLOR, TAG_STYLE, tagCounts } from '~/shared/tags'
import type { TagId } from '~/shared/wall'
import type { PanelTab } from '~/components/WallPanel.vue'
import { runBench, watchLongTasks, type View } from '~/canvas/bench'
import { openedQuery } from '~/shared/demo'

const { frames, frameAt, status, load, byId, byNumber, updateFrames } = useWall()
const api = useApi()
const route = useRoute()
const wall = ref<{
  zoomBy: (f: number) => void
  centerOn: (x: number, y: number, s?: number) => void
  centerOnHeart: () => void
  fitZone: (id: number) => void
  fitBox: (x0: number, y0: number, x1: number, y1: number) => void
  flyTo: (f: { id?: number | null; x: number; y: number; size: number }, finale?: Finale) => Promise<boolean>
  benchRender: (v: View | null) => number
  viewport: () => { w: number; h: number }
} | null>(null)
const selected = ref<WallFrame | null>(null)
const view = ref<WallView | null>(null)
const reported = ref<string | null>(null)
const heartOpen = ref(false)
// Frames this visitor bought, remembered in the browser, and the one they
// just bought (back from the payment: /?n=…&mine=1).
const mine = ref<number[]>([])
const celebrate = ref<number | null>(null)
const notice = ref<string | null>(null)
// A free cell tapped on the wall: its card offers to buy it or gift it.
const emptyCell = ref<{ x: number; y: number } | null>(null)
const emptyGhost = computed(() => emptyCell.value ? { ...emptyCell.value, size: 1, valid: true } : null)
function onEmpty(cell: { x: number; y: number }) {
  emptyCell.value = cell
  heartOpen.value = false
  panel.value = null
  litCommunity.value = null
  communityOpen.value = false
}

// Communities: a member's card lights its community's whole outline on the
// wall and shows a line that opens its plate. Far out, a tap on a community
// opens the plate straight away; so do the top list and /?community=<id>.
const { shapes: communityShapes, info: communityInfo } = useCommunities()
const litCommunity = ref<number | null>(null)
const communityOpen = ref(false)
/** Opens a community's plate; from a member's card that card stays, to go back to. */
function openCommunity(id: number, fromCard = false) {
  if (!fromCard) selected.value = null
  emptyCell.value = null
  heartOpen.value = false
  litCommunity.value = id
  communityOpen.value = true
  if (mobile.value) panel.value = null
}
function closeCommunity() {
  communityOpen.value = false
  if (!selected.value) litCommunity.value = null
}
/** The plate's head row: the head's card, the community still lit. */
function openHead(f: WallFrame) {
  communityOpen.value = false
  show(byId(f.id) ?? f)
}
/** The top list and /?community=<id>: the flight to the head, then the plate. */
async function flyToCommunity(id: number) {
  const c = await communityInfo(id)
  if (!c) return
  onSelect(null)
  if (mobile.value) panel.value = null
  const arrived = wall.value ? await wall.value.flyTo(byId(c.head.id) ?? c.head) : true
  if (!arrived) return
  openCommunity(id)
  // A big community: zoom out until all of it shows.
  const box = communityShapes.value.find((sh) => sh.id === id)?.box
  const v = view.value
  if (box && v && (box.x1 - box.x0 + 1 > v.w * 0.8 || box.y1 - box.y0 + 1 > v.h * 0.8)) {
    wall.value?.fitBox(box.x0, box.y0, box.x1, box.y1)
  }
}

// One panel over the wall at a time: Live · Countries · Communities · Prices
// (a side panel on wide screens, a sheet on phones). Closed by default.
const panel = ref<PanelTab | null>(null)
const mobile = useMobile()
/** New frames since the Live tab was last looked at: a dot on its button. */
const liveUnseen = ref(0)
watch(panel, (t) => { if (t === 'live') liveUnseen.value = 0 })
function onArrived(n: number) {
  if (panel.value !== 'live') liveUnseen.value += n
}
function togglePanel(t: PanelTab) {
  panel.value = panel.value === t ? null : t
  if (panel.value) {
    // The panel and a card share the side of the screen: one at a time.
    onSelect(null)
    communityOpen.value = false
    litCommunity.value = null
  }
}

// A new frame on the wall: a toast for a few seconds ("Aziz just became
// Heartbeat #1,051"), unless the Live tab is open and shows it anyway.
const toast = ref<WallFrame | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function onLatest(f: WallFrame) {
  if (panel.value === 'live') return
  toast.value = f
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = null }, 7000)
}
function openToast() {
  const f = toast.value
  toast.value = null
  if (f) void fly(f)
}
onBeforeUnmount(() => { if (toastTimer) clearTimeout(toastTimer) })

// While the wall moves (drag, zoom, a flight) the floating UI fades back; it
// comes back a moment after it stops.
const moving = ref(false)
let movingTimer: ReturnType<typeof setTimeout> | null = null
let movesFrom = Infinity
watch(status, (st) => { if (st === 'ready') movesFrom = Date.now() + 1500 }, { immediate: true })
watch(view, (v, old) => {
  // Only a real move counts: the wall also reports its view when it redraws.
  if (!v || !old || Date.now() < movesFrom) return
  const still = Math.abs(v.cx - old.cx) < 0.01 && Math.abs(v.cy - old.cy) < 0.01 && Math.abs(v.w - old.w) < 0.01
  if (still) return
  moving.value = true
  if (movingTimer) clearTimeout(movingTimer)
  movingTimer = setTimeout(() => { moving.value = false }, 900)
})
onBeforeUnmount(() => { if (movingTimer) clearTimeout(movingTimer) })

// A zone hovered in the stats panel lights up on the wall; a click zooms to it.
const highlightZone = ref<number | null>(null)
let highlightTimer: ReturnType<typeof setTimeout> | null = null
function fitZone(id: number) {
  wall.value?.fitZone(id)
  if (mobile.value) {
    // No hover on a phone: close the sheet and keep the zone lit for a moment.
    panel.value = null
    highlightZone.value = id
    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = setTimeout(() => { highlightZone.value = null }, 4000)
  }
}
const heartActive = computed(() => heartOpen.value || (!!selected.value && selected.value.x === HEART.x && selected.value.y === HEART.y))

const { pricing, milestones } = usePricing()

// The tag filter: a chip in the bar (or a tag on a frame card) lights up every
// frame with that tag in yellow.
const filter = ref<TagId | null>(null)
const counts = computed(() => tagCounts(frames.value, milestones.value))
// Or a country, picked in the Countries widget: the same yellow light.
// One filter at a time: a tag clears the country and the other way round.
const countryFilter = ref<string | null>(null)
// Or "My": the frames this visitor bought, remembered in the browser.
const myFilter = ref(false)
const myFrames = computed(() => {
  const own = new Set(mine.value)
  return frames.value.filter((f) => own.has(f.id))
})
const filtered = computed(() => {
  if (myFilter.value) return myFrames.value
  const id = filter.value
  if (id) return frames.value.filter((f) => hasTag(f, id, milestones.value))
  const c = countryFilter.value
  return c ? frames.value.filter((f) => f.country === c) : []
})
const spotlight = computed(() => filter.value || countryFilter.value || myFilter.value
  ? { ids: new Set(filtered.value.map((f) => f.id)), color: SPOTLIGHT_COLOR }
  : null)
// The view stays where the visitor is: the filter only lights frames up.
function applyFilter(id: TagId | null) {
  filter.value = id
  if (id) {
    countryFilter.value = null
    myFilter.value = false
    onSelect(null)
  }
}
// Find (⌘K or the search in the header): frames, tags, countries, communities.
const findOpen = ref(false)
watch(findOpen, (o) => { if (o) { panel.value = null; toast.value = null } })
/** The pill under the header: what is lit up right now. */
const litLabel = computed(() => {
  if (myFilter.value) return { icon: '●', flag: null, label: 'My frames', count: filtered.value.length }
  if (filter.value) return { icon: TAG_STYLE[filter.value].icon, flag: null, label: TAG_STYLE[filter.value].plural, count: filtered.value.length }
  if (countryFilter.value) return { icon: undefined, flag: countryFilter.value, label: countryName(countryFilter.value), count: filtered.value.length }
  return null
})
function clearLit() {
  filter.value = null
  countryFilter.value = null
  myFilter.value = false
}
function applyCountry(code: string | null) {
  countryFilter.value = code
  if (code) {
    filter.value = null
    myFilter.value = false
    onSelect(null)
    // On a phone the sheet would cover the wall: close it to show the light.
    if (mobile.value) panel.value = null
  }
}
function onKey(e: KeyboardEvent) {
  // Find handles its own keys (Esc there closes Find, not the filter).
  if (findOpen.value || e.defaultPrevented) return
  // Esc closes the open panel first.
  if (e.key === 'Escape' && panel.value) {
    panel.value = null
    return
  }
  if (e.key === 'Escape' && communityOpen.value) {
    closeCommunity()
    return
  }
  if (e.key !== 'Escape' || selected.value) return
  if (emptyCell.value) {
    emptyCell.value = null
    return
  }
  if (filter.value) filter.value = null
  else if (countryFilter.value) countryFilter.value = null
  else if (myFilter.value) myFilter.value = false
}
function applyMine(on: boolean) {
  myFilter.value = on && myFrames.value.length > 0
  if (myFilter.value) {
    filter.value = null
    countryFilter.value = null
    onSelect(null)
  }
}
const closed = computed<ClosedZone[]>(() => {
  const p = pricing.value
  // Until prices arrive, the rings of later waves are shown closed, so the
  // wall does not look open to the edge for a moment.
  if (!p) return ZONES.filter((z) => z.wave > 1).map((z) => ({
    id: z.id,
    title: `${tierOf(z.id).name} · opens in wave ${z.wave}`,
    detail: '',
  }))
  return p.zones.filter((z) => !z.open).map((z) => ({
    id: z.zone.id,
    title: `${tierOf(z.zone.id).name} · opens in wave ${z.zone.wave}`,
    detail: unlockText(p, z.zone.wave),
  }))
})

// Zone tints and borders: hidden by default, the visitor's choice is remembered.
const ZONES_KEY = 'rm.wall.zones'
const showZones = ref(false)
function toggleZones() {
  showZones.value = !showZones.value
  try { localStorage.setItem(ZONES_KEY, showZones.value ? '1' : '0') } catch { /* private mode */ }
}

// The wall's effects (heartbeat, glow, pulses of new frames): on by default.
// Off also stills the animated cards and the live feed (class on <html>).
const EFFECTS_KEY = 'rm.wall.effects'
const effects = ref(true)
function toggleEffects() {
  effects.value = !effects.value
  try { localStorage.setItem(EFFECTS_KEY, effects.value ? '1' : '0') } catch { /* private mode */ }
}
// The heart's sound (a tap or a hold on it): off until the visitor turns it on.
const SOUND_KEY = 'rm.wall.sound'
const sound = ref(false)
// The visitor turned the heart off on purpose ('0' saved): then the sounds of
// their own purchase (the drop, the fanfare) stay silent too. Never asked: they play.
const soundMuted = ref(false)
function toggleSound() {
  sound.value = !sound.value
  soundMuted.value = !sound.value
  try { localStorage.setItem(SOUND_KEY, sound.value ? '1' : '0') } catch { /* private mode */ }
}
watch(effects, (on) => {
  if (import.meta.client) document.documentElement.classList.toggle('rm-calm', !on)
})
onBeforeUnmount(() => {
  if (import.meta.client) document.documentElement.classList.remove('rm-calm')
})

onMounted(() => {
  try { showZones.value = localStorage.getItem(ZONES_KEY) === '1' } catch { /* private mode */ }
  try { effects.value = localStorage.getItem(EFFECTS_KEY) !== '0' } catch { /* private mode */ }
  try {
    const saved = localStorage.getItem(SOUND_KEY)
    sound.value = saved === '1'
    soundMuted.value = saved === '0'
  } catch { /* private mode */ }
  document.documentElement.classList.toggle('rm-calm', !effects.value)
  mine.value = readMine()
  loadMine()
  // A frame bought in another tab of this browser becomes "You" here too.
  window.addEventListener('storage', onStorage)
  window.addEventListener('keydown', onKey)
  load()
})

/** A row of the Live tab: the same flight from the heart as the toast and search. */
function pickLive(f: WallFrame) {
  panel.value = null
  if (isHeart(f.x, f.y, f.size)) show(f)
  else void fly(byId(f.id) ?? f)
}

function show(f: WallFrame) {
  if (isHeart(f.x, f.y, f.size)) wall.value?.centerOnHeart()
  else wall.value?.centerOn(f.x + f.size / 2, f.y + f.size / 2, 48)
  onSelect(f)
}

/**
 * The flight from the heart to a frame (search, /f/<n>, "See it on the wall"):
 * its card opens when the drop arrives. A frame just bought is born out of
 * the light, a gift just opened loses its lid; both then get the gold rings.
 */
async function fly(f: WallFrame, finale: Finale = 'select') {
  onSelect(null)
  if (mobile.value) panel.value = null
  const arrived = wall.value ? await wall.value.flyTo(f, finale) : true
  if (!arrived) return
  onSelect(f)
  if (finale !== 'select') celebrateFrame(f)
}

/**
 * Flies to frame #n. The wall loaded at page open may not have it yet (bought
 * since), so the API is asked too. False when there is no such frame.
 */
async function goToNumber(n: number, finale: Finale = 'select'): Promise<boolean> {
  let f = byNumber(n)
  if (!f && api.live) {
    try {
      f = fromApi(await api.get<ApiFrame>(`/frames/by-number/${n}`))
    } catch {
      f = null
    }
  }
  if (!f) return false
  void fly(f, finale)
  return true
}

// Gifts opened while the wall is open: the box turns into the recipient's
// frame (and an open gift card into their frame card) without a reload.
let unwrappedSince = 0
let unwrapTimer: ReturnType<typeof setInterval> | null = null
async function pollUnwrapped() {
  if (!api.live || status.value !== 'ready' || document.hidden) return
  try {
    const res = await api.get<{ now: number; frames: ApiFrame[] }>(`/wall/unwrapped?since=${unwrappedSince}`)
    unwrappedSince = res.now
    const changed = updateFrames(res.frames.map(fromApi))
    const sel = selected.value
    if (sel) selected.value = changed.find((f) => f.id === sel.id) ?? sel
  } catch { /* try again next time */ }
}
// The first look asks from 0: the API answers the last day, which covers a
// wall loaded earlier in this tab.
watch(status, (st) => { if (st === 'ready' && !unwrappedSince) pollUnwrapped() }, { immediate: true })
onMounted(() => {
  if (api.live) unwrapTimer = setInterval(pollUnwrapped, 15_000)
})
onBeforeUnmount(() => { if (unwrapTimer) clearInterval(unwrapTimer) })

// Frames of this visitor's owner key, from any device that used the key.
const { remember: rememberGroups } = useMyGroups()
async function loadMine() {
  const headers = api.ownerIfAny()
  if (!api.live || !Object.keys(headers).length) return
  try {
    const res = await api.get<{ frames: (ApiFrame & { members?: number; inGroup?: boolean })[] }>('/me/frames', headers)
    rememberGroups(res.frames)
    const ids = res.frames.map((f) => f.id)
    if (ids.length) mine.value = [...new Set([...mine.value, ...ids])]
  } catch { /* the browser's own list still works */ }
}

function onStorage(e: StorageEvent) {
  if (e.key === 'rm.mine') mine.value = [...new Set([...mine.value, ...readMine()])]
}
onBeforeUnmount(() => {
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('keydown', onKey)
})

function celebrateFrame(f: WallFrame) {
  celebrate.value = f.id
  if (!mine.value.includes(f.id)) mine.value = [...mine.value, f.id]
  notice.value = 'This is you. The gold rings are your heartbeat; the red ones come from the heart of the wall.'
}

// /?n=4812 (from /f/4812) and /?frame=123 open the wall on that frame. The
// query is watched: on a direct load it only appears after hydration.
// &mine=1: back from the payment, the frame is born; &unwrapped=1 too: a gift
// just opened, its lid flies off.
let flownFor = ''
watch([status, wall, () => route.query.n, () => route.query.frame], ([s, w, n, id]) => {
  if (s !== 'ready' || !w) return
  const finale: Finale = route.query.mine !== '1' ? 'select' : route.query.unwrapped === '1' ? 'unwrap' : 'birth'
  const key = `${n ?? ''}|${id ?? ''}|${finale}`
  if (key === flownFor) return
  if (Number(n) > 0) {
    flownFor = key
    goToNumber(Number(n), finale)
    return
  }
  const f = Number(id) > 0 ? byId(Number(id)) : null
  if (f) {
    flownFor = key
    void fly(f, finale)
  }
}, { immediate: true })

// /?tour=212,777,1004 (a profile's "Fly through all"): the flight from the
// heart to each frame in turn, its card open for a moment at every stop.
// Closing the card or picking something else ends the tour.
let tourFor = ''
watch([status, wall, () => route.query.tour], ([s, w, t]) => {
  if (s !== 'ready' || !w || typeof t !== 'string' || t === tourFor) return
  tourFor = t
  const numbers = t.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50)
  void tour(numbers)
}, { immediate: true })

// /?demo=200000&bench: the load test over a crowded demo wall (app/canvas/bench.ts).
const benchAsked = import.meta.client && new URLSearchParams(openedQuery()).has('bench')
if (benchAsked) watchLongTasks()
let benched = false
watch([status, wall], ([s, w]) => {
  if (!benchAsked || benched || s !== 'ready' || !w) return
  benched = true
  // A second for the first paint, fonts and the vessel network to settle.
  setTimeout(() => void runBench({ render: w.benchRender, viewport: w.viewport }, frames.value, { effects: effects.value, fromApi }), 1000)
}, { immediate: true })

// /?community=<id> (a community's link): the flight to its head, then its plate.
let communityFor = ''
watch([status, wall, () => route.query.community], ([s, w, c]) => {
  if (s !== 'ready' || !w || typeof c !== 'string' || c === communityFor) return
  communityFor = c
  if (Number(c) > 0) void flyToCommunity(Number(c))
}, { immediate: true })

async function tour(numbers: number[]) {
  for (const [i, n] of numbers.entries()) {
    let f = byNumber(n)
    if (!f && api.live) {
      try { f = fromApi(await api.get<ApiFrame>(`/frames/by-number/${n}`)) } catch { f = null }
    }
    if (!f) continue
    onSelect(null)
    if (mobile.value) panel.value = null
    const arrived = wall.value ? await wall.value.flyTo(f) : true
    if (!arrived) return
    onSelect(f)
    if (i === numbers.length - 1) return
    await new Promise((r) => setTimeout(r, 2200))
    if (selected.value?.id !== f.id) return
  }
}

function onSelect(frame: WallFrame | null) {
  selected.value = frame
  litCommunity.value = frame?.community ?? null
  communityOpen.value = false
  emptyCell.value = null
  if (frame) panel.value = null
  heartOpen.value = false
  reported.value = null
  if (frame?.id !== celebrate.value) notice.value = null
}

async function onReport(frame: WallFrame) {
  if (api.live) {
    try {
      await api.post(`/frames/${frame.id}/reports`, {})
    } catch {
      reported.value = "Couldn't send the report. Try again later."
      return
    }
  }
  reported.value = `Thanks — the frame of ${frame.name} will be reviewed.`
}
</script>

<template>
  <div class="page" :class="{ 'page--moving': moving }">
    <main class="stage">
      <ClientOnly>
        <WallCanvas
          ref="wall"
          fit-heart
          :frames="frames"
          :frame-at="frameAt"
          :selected-id="selected?.id ?? null"
          :show-zones="showZones"
          :effects="effects"
          :sound="sound"
          :ceremony-sound="sound || !soundMuted"
          :closed="closed"
          :mine="mine"
          :celebrate="celebrate"
          :heart-active="heartActive"
          :highlight-zone="highlightZone"
          :spotlight="spotlight"
          :ghost="emptyGhost"
          :communities="communityShapes"
          :community-id="litCommunity"
          @community="openCommunity($event)"
          @select="onSelect"
          @empty="onEmpty"
          @heart="onSelect(null); heartOpen = true; panel = null"
          @view="view = $event"
        />
      </ClientOnly>

      <SiteHeader wall class="ui" @heart="wall?.centerOnHeart()">
        <template #center>
          <button type="button" class="find-pill px-box" aria-haspopup="dialog" @click="findOpen = true">
            <UiIcon icon="search" :size="12" />
            <span class="find-pill__text">Find a heartbeat, country, tag…</span>
          </button>
        </template>
      </SiteHeader>

      <WallStatus />

      <FindPalette
        v-model:open="findOpen"
        :mobile="mobile"
        :counts="counts"
        :mine="myFrames.length"
        :active-tag="filter"
        :active-country="countryFilter"
        :mine-on="myFilter"
        :preview="byNumber"
        :find="goToNumber"
        @tag="applyFilter"
        @mine="applyMine"
        @country="applyCountry"
        @community="flyToCommunity"
      />

      <!-- What is lit up on the wall, with a cross to clear it. -->
      <FilterPill
        v-if="litLabel"
        class="lit ui"
        :icon="litLabel.icon"
        :flag="litLabel.flag"
        :label="litLabel.label"
        :count="litLabel.count"
        @clear="clearLit"
      />

      <!-- Wide screens: the panel buttons on a rail by the right edge. -->
      <nav v-if="!mobile" class="rail surface toolbar toolbar--col ui" aria-label="Wall panels">
        <button type="button" class="icon-btn" aria-label="Live: just immortalized" title="Live" :aria-pressed="panel === 'live'" @click="togglePanel('live')">
          <UiIcon icon="feed" /><span v-if="liveUnseen" class="icon-btn__dot" aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn" aria-label="Countries" title="Countries" :aria-pressed="panel === 'countries'" @click="togglePanel('countries')"><UiIcon icon="globe" /></button>
        <button type="button" class="icon-btn" aria-label="Communities" title="Communities" :aria-pressed="panel === 'communities'" @click="togglePanel('communities')"><UiIcon icon="people" /></button>
        <button type="button" class="icon-btn" aria-label="Prices" title="Prices" :aria-pressed="panel === 'prices'" @click="togglePanel('prices')"><UiIcon icon="prices" /></button>
      </nav>

      <WallPanel v-model:tab="panel" :mobile="mobile" class="panel-host">
        <template #live><RecentFeed embedded @pick="pickLive" @arrived="onArrived" @latest="onLatest" /></template>
        <template #countries><WallCountries embedded only="countries" :active="countryFilter" @filter="applyCountry" /></template>
        <template #communities><WallCommunities :active="litCommunity" @pick="flyToCommunity" /></template>
        <template #prices><WallStats @highlight="highlightZone = $event" @fit="fitZone" /></template>
      </WallPanel>

      <WallControls
        class="controls ui"
        :mobile="mobile"
        :zones="showZones"
        :effects="effects"
        :sound="sound"
        @zones="toggleZones"
        @effects="toggleEffects"
        @sound="toggleSound"
      />

      <Transition name="toast">
        <WallToast v-if="toast && !selected" :key="toast.id" class="toast ui" :frame="toast" @open="openToast" @close="toast = null" />
      </Transition>

      <!-- Phones: everything at thumb reach, in one bar at the bottom. -->
      <nav v-if="mobile" class="dock surface ui" aria-label="The wall">
        <button type="button" class="icon-btn" aria-label="Live: just immortalized" :aria-pressed="panel === 'live'" @click="togglePanel('live')">
          <UiIcon icon="feed" /><span v-if="liveUnseen" class="icon-btn__dot" aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn" aria-label="Countries and communities" :aria-pressed="panel === 'countries' || panel === 'communities'" @click="togglePanel('countries')"><UiIcon icon="globe" /></button>
        <button type="button" class="icon-btn" aria-label="Prices" :aria-pressed="panel === 'prices'" @click="togglePanel('prices')"><UiIcon icon="prices" /></button>
        <NuxtLink :to="{ path: '/immortalize', query: { gift: '1' } }" class="icon-btn dock__gift" aria-label="Gift a spot"><UiIcon icon="gift" /></NuxtLink>
        <NuxtLink to="/immortalize" class="btn dock__cta">Immortalize</NuxtLink>
      </nav>

      <div v-if="communityOpen && litCommunity" class="selected">
        <CommunityCard :id="litCommunity" @close="closeCommunity" @head="openHead" />
      </div>
      <div v-else-if="heartOpen" class="selected">
        <HeartCard @close="heartOpen = false" />
      </div>
      <div v-else-if="emptyCell" class="selected">
        <SpotCard :cell="emptyCell" @close="emptyCell = null" />
      </div>
      <div v-else-if="selected?.gift === 'wrapped'" class="selected">
        <GiftCard :frame="selected" @close="onSelect(null)" />
      </div>
      <div v-else-if="selected" class="selected">
        <FrameCard :frame="selected" :mine="mine.includes(selected.id)" @close="onSelect(null)" @report="onReport" @filter="applyFilter" @community="openCommunity($event, true)" />
        <p v-if="reported" class="selected__toast" role="status">{{ reported }}</p>
        <p v-else-if="notice" class="selected__toast selected__toast--mine" role="status">{{ notice }}</p>
      </div>
    </main>
  </div>
</template>

<style scoped>
.page { height: 100dvh; display: flex; flex-direction: column; }
/* Clipped: nothing spills sideways. --rail: the width of the rail plus a gap. */
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
  background: #07050A;
  overflow: hidden;
  --rail: calc(var(--tap) + 2 * var(--s-1) + 2px + var(--s-3));
  --top: 84px;
}
/* While the wall moves, the floating UI steps back. */
.ui { transition: opacity 0.3s var(--ease); }
.page--moving .ui { opacity: 0.12; }
.page--moving .ui:hover, .page--moving .ui:focus-within { opacity: 1; }

.stage :deep(.status) { top: calc(var(--top) + 52px); }

.rail {
  position: absolute;
  right: var(--gap-edge);
  top: 50%;
  transform: translateY(-50%);
  z-index: var(--z-ui);
}
/* WallPanel has two roots, so the scoped attribute does not reach it: :deep.
   Wide screens only: on phones it is a sheet from the bottom (WallPanel). */
@media (min-width: 721px) {
  .stage :deep(.panel-host) {
    position: absolute;
    right: calc(var(--gap-edge) + var(--rail));
    top: var(--top);
    max-height: calc(100% - var(--top) - var(--gap-edge));
    z-index: var(--z-ui);
  }
}
.controls {
  position: absolute;
  right: var(--gap-edge);
  bottom: var(--gap-edge);
  z-index: var(--z-ui);
}
.toast {
  position: absolute;
  left: var(--gap-edge);
  bottom: var(--gap-edge);
  z-index: var(--z-ui);
}
/* The search in the header: a pixel box that opens Find. */
.find-pill {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  width: 100%;
  height: var(--tap);
  padding: 0 var(--s-3) 0 var(--s-4);
  color: var(--muted);
  font-size: var(--fs-base);
  text-align: left;
  cursor: pointer;
  filter: var(--px-shadow);
}
.find-pill:hover { --px-line: var(--line-strong); color: var(--ink-2); }
.find-pill:focus-visible { outline: none; --px-line: var(--accent); }
.find-pill__text { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* What is lit up: under the header, in the middle. */
.lit {
  position: absolute;
  top: var(--top);
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--z-ui);
}
.selected {
  position: absolute;
  top: var(--top);
  right: calc(var(--gap-edge) + var(--rail));
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  z-index: var(--z-ui);
}
.selected__toast {
  margin: 0;
  padding: 8px 12px;
  clip-path: var(--px-soft);
  background: var(--px-glass);
  --ring: var(--px-edge);
  color: var(--ink);
  font-size: var(--fs-md);
  max-width: 320px;
}
.selected__toast--mine { background: #FFD27A; color: #3A2606; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s var(--ease); }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.toast-enter-active, .toast-leave-active { transition: opacity var(--dur) var(--ease), transform var(--dur) var(--ease); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(12px); }
@media (prefers-reduced-motion: reduce) {
  .ui, .fade-enter-active, .fade-leave-active, .toast-enter-active, .toast-leave-active { transition: none; }
}

@media (max-width: 720px) {
  .stage { --top: 76px; --dock: 72px; }
  .dock {
    position: absolute;
    left: var(--gap-edge);
    right: var(--gap-edge);
    bottom: max(var(--gap-edge), env(safe-area-inset-bottom));
    z-index: var(--z-ui);
    display: flex;
    align-items: center;
    gap: var(--s-1);
    padding: 6px;
  }
  .dock__gift { margin-left: auto; }
  .dock__cta { min-height: 48px; padding: 0 var(--s-4); font-size: 15px; font-weight: 600; }
  .controls { bottom: calc(var(--dock) + 2 * var(--gap-edge)); }
  .toast { right: calc(var(--gap-edge) + var(--rail)); bottom: calc(var(--dock) + 2 * var(--gap-edge)); }
  .toast :deep(.toast__go) { display: none; }
  .selected {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    align-items: stretch;
    z-index: var(--z-sheet);
  }
  .selected :deep(.card), .selected :deep(.heart), .selected :deep(.spot), .selected :deep(.gift), .selected :deep(.comm) {
    width: 100%;
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
  .selected__toast { margin: 0 16px 8px; order: -1; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.selected__toast) { position: relative; }
.selected__toast { isolation: isolate; }
.selected__toast::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
