<script setup lang="ts">
import { HEART, isHeart, ZONES } from '~/shared/wall'
import { fromApi, type ApiFrame, type WallFrame } from '~/composables/useWall'
import type { ClosedZone, Finale, WallView } from '~/components/WallCanvas.vue'
import { unlockText } from '~/shared/news'
import { tierOf } from '~/shared/tiers'
import { countryName } from '~/shared/countries'
import { readMine } from '~/shared/mine'
import { hasTag, SPOTLIGHT_COLOR, tagCounts } from '~/shared/tags'
import type { TagId } from '~/shared/wall'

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
  openWidget.value = null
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
  if (mobile.value) openWidget.value = null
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
  if (mobile.value) openWidget.value = null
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

// Widgets: on phones they fold into icons, one open at a time.
const openWidget = useState<string | null>('wall-widget', () => null)
const mobile = useMobile()
const feedBadge = ref(0)
watch(openWidget, (id) => { if (id === 'feed') feedBadge.value = 0 })
function onArrived(n: number) {
  if (mobile.value && openWidget.value !== 'feed') feedBadge.value += n
}

// A zone hovered in the stats panel lights up on the wall; a click zooms to it.
const highlightZone = ref<number | null>(null)
let highlightTimer: ReturnType<typeof setTimeout> | null = null
function fitZone(id: number) {
  wall.value?.fitZone(id)
  if (mobile.value) {
    // No hover on a phone: close the sheet and keep the zone lit for a moment.
    openWidget.value = null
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
const litCountry = computed(() => countryFilter.value
  ? { code: countryFilter.value, name: countryName(countryFilter.value), count: filtered.value.length }
  : null)
function applyCountry(code: string | null) {
  countryFilter.value = code
  if (code) {
    filter.value = null
    myFilter.value = false
    onSelect(null)
    // On a phone the sheet would cover the wall: close it to show the light.
    if (mobile.value) openWidget.value = null
  }
}
function onKey(e: KeyboardEvent) {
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
watch(effects, (on) => {
  if (import.meta.client) document.documentElement.classList.toggle('rm-calm', !on)
})
onBeforeUnmount(() => {
  if (import.meta.client) document.documentElement.classList.remove('rm-calm')
})

onMounted(() => {
  try { showZones.value = localStorage.getItem(ZONES_KEY) === '1' } catch { /* private mode */ }
  try { effects.value = localStorage.getItem(EFFECTS_KEY) !== '0' } catch { /* private mode */ }
  document.documentElement.classList.toggle('rm-calm', !effects.value)
  mine.value = readMine()
  loadMine()
  // A frame bought in another tab of this browser becomes "You" here too.
  window.addEventListener('storage', onStorage)
  window.addEventListener('keydown', onKey)
  load()
})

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
  if (mobile.value) openWidget.value = null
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
    if (mobile.value) openWidget.value = null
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
  if (frame) openWidget.value = null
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
  <div class="page">
    <SiteHeader />
    <PriceStrip />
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
          @heart="onSelect(null); heartOpen = true; openWidget = null"
          @view="view = $event"
        />
      </ClientOnly>

      <WallStatus />

      <TagFilterBar class="tagbar" :active="filter" :counts="counts" :country="litCountry" :mine="myFrames.length" :mine-on="myFilter" @pick="applyFilter" @clear-country="applyCountry(null)" @mine="applyMine" />

      <WallWidget id="search" class="w-search" edge="left" label="Find a frame" icon="search" :sheet="false">
        <WallSearch :preview="byNumber" :find="goToNumber" />
      </WallWidget>

      <WallWidget v-if="!mobile" id="feed" class="w-feed" edge="left" label="Just immortalized" icon="feed">
        <RecentFeed @pick="show" />
      </WallWidget>

      <div class="controls">
        <button
          type="button"
          class="btn btn--ghost zones"
          role="switch"
          :aria-checked="showZones"
          @click="toggleZones"
        >
          <span class="zones__track" aria-hidden="true"><span class="zones__thumb" /></span>
          <span>Zones</span>
        </button>
        <button
          type="button"
          class="btn btn--ghost zones effects"
          role="switch"
          :aria-checked="effects"
          title="Heartbeat, glow and pulses of new frames"
          @click="toggleEffects"
        >
          <span class="zones__track" aria-hidden="true"><span class="zones__thumb" /></span>
          <span>Effects</span>
        </button>
        <button type="button" class="btn btn--ghost btn--icon" aria-label="Zoom in" @click="wall?.zoomBy(1.5)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button type="button" class="btn btn--ghost btn--icon" aria-label="Zoom out" @click="wall?.zoomBy(1 / 1.5)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <button type="button" class="btn btn--ghost" @click="wall?.centerOnHeart()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
          <span class="controls__label">Back to the heart</span>
        </button>
      </div>

      <div class="side">
        <WallWidget v-if="mobile" id="feed" label="Just immortalized" icon="feed" :badge="feedBadge">
          <RecentFeed embedded @pick="show($event); openWidget = null" @arrived="onArrived" />
        </WallWidget>
        <WallWidget id="countries" label="Countries" icon="globe" framed>
          <WallCountries :embedded="mobile" :active="countryFilter" :community="litCommunity" @filter="applyCountry" @community="flyToCommunity" />
        </WallWidget>
        <WallWidget id="stats" label="The wall" icon="stats" framed>
          <WallStats @highlight="highlightZone = $event" @fit="fitZone" />
        </WallWidget>
        <WallWidget id="map" label="Map" icon="map" framed>
          <WallMinimap :view="view" @jump="wall?.centerOn($event.x, $event.y); openWidget = null" />
        </WallWidget>
      </div>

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
/* Clipped: widgets slide out past the screen edge without a sideways scroll. */
.stage { position: relative; flex: 1; min-height: 0; background: #07050A; --edge: 16px; overflow: hidden; }
.controls {
  position: absolute;
  left: 16px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.w-search { position: absolute; top: 12px; left: 16px; z-index: 3; }
/* The tag filter bar: bottom center, between the zoom buttons and the widgets. */
.tagbar {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100% - 560px);
  z-index: 1;
}
/* The zones switch: a small track that fills with the zone colours when on. */
.zones { gap: 8px; }
.zones__track {
  position: relative;
  width: 30px;
  height: 18px;
  border-radius: 999px;
  background: var(--line-strong);
  transition: background 0.2s;
}
.zones__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  transition: transform 0.2s;
}
.zones[aria-checked='true'] .zones__track {
  background: linear-gradient(90deg, #6F7CFF, #FF5A4E, #FF4D8D);
}
.zones[aria-checked='true'] .zones__thumb { transform: translateX(12px); }
.effects[aria-checked='true'] .zones__track { background: linear-gradient(90deg, #FF3B52, #FFB36B); }
@media (prefers-reduced-motion: reduce) {
  .zones__track, .zones__thumb { transition: none; }
}
/* Under the search, above the zones and effects switches and zoom buttons (5 × 44px + gaps). */
.w-feed {
  position: absolute;
  top: 68px;
  left: 16px;
  max-height: calc(100% - 68px - 292px);
  z-index: 1;
  display: flex;
  flex-direction: column;
}
.side {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  z-index: 1;
}
.selected {
  position: absolute;
  top: 72px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  z-index: 2;
}
.selected__toast {
  margin: 0;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--ink);
  font-size: 13px;
  max-width: 320px;
}
.selected__toast--mine { background: #FFD27A; color: #3A2606; }
@media (max-width: 720px) {
  .w-search { left: 12px; }
  /* Right of the search icon, clear of the corner widgets. */
  /* Right of the search icon; scrolls sideways. */
  .tagbar { top: 12px; bottom: auto; left: 64px; right: 12px; transform: none; max-width: none; }
  /* The status pills move below the search icon. */
  .stage :deep(.status) { top: 68px; }
  /* Feed, stats and map fold into icons in the bottom-right corner. */
  .side { right: 12px; bottom: 16px; }
  .controls__label { display: none; }
  .selected {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    align-items: stretch;
  }
  .selected :deep(.card), .selected :deep(.heart), .selected :deep(.spot), .selected :deep(.gift), .selected :deep(.comm) {
    width: 100%;
    border-radius: 16px 16px 0 0;
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
  .selected__toast { margin: 0 16px 8px; order: -1; }
}
</style>
