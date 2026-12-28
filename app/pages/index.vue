<script setup lang="ts">
import { HEART, ZONES } from '~/shared/wall'
import type { ClosedZone, WallView } from '~/components/WallCanvas.vue'
import type { WallHandle } from '~/composables/useWallFlights'
import { unlockText } from '~/shared/news'
import { tierOf } from '~/shared/tiers'
import { runBench, watchLongTasks } from '~/canvas/bench'
import type { Room } from '~/canvas/camera'
import { openedQuery } from '~/shared/demo'
import type { Cell } from '~/shared/nearby'
import { guestOf } from '~/shared/profileBook'
import { ranksOf, type RankLight } from '~/shared/ranks'

// The wall page: the wall, and over it the header, Find, the panels, the
// controls and one card. The state lives in composables: usePanels (what is
// open, one at a time), useWallFilter (the yellow light), useMine (the
// visitor's frames), useWallSettings (the switches), useWallFlights (flights
// and the page's query), useUnwrapped (gifts opened while the wall is open),
// usePurchase (the purchase, a deed on a scroll over all of it, /?buy=…),
// useFounding (a community's charter on another, /?found=…). The book over the wall is the profile's, /?profile=…, the ranks', /?ranks=…, and
// somebody else's profile's, /?who=…
const { frames, frameAt, status, load, byNumber } = useWall()
const wall = ref<WallHandle | null>(null)
const view = ref<WallView | null>(null)

const panels = usePanels()
const {
  mobile, panel, selected, heartOpen, emptyCell, litCommunity, communityOpen,
  reported, notice, celebrate, liveUnseen, toast, findOpen, settingsOpen,
  select: onSelect, openEmpty: onEmpty, openHeart, openCommunity, closeCommunity,
  onArrived, setPanel, onLatest, report: onReport,
} = panels
const { mine, heads: myHeads, add: addMine } = useMine()
const { pricing, milestones } = usePricing()
const lit = useWallFilter(panels, mine, milestones)
const {
  filter, countryFilter, communityFilter, myFilter, counts, myFrames, spotlight, label: litLabel,
  applyTag: applyFilter, applyCountry, applyCommunity, applyMine, clear: clearLit,
} = lit
const { showZones, effects, sound, soundMuted, toggleZones, toggleEffects, toggleSound } = useWallSettings()
const { goToNumber, pickLive, openToast, openHead, flyToCommunity } = useWallFlights(wall, view, panels, addMine)
const { shapes: communityShapes, top: communityTop } = useCommunities()
// The communities the visitor heads (one of their frames is the head): from
// the owner key, and from the top (a head frame of theirs), biggest first.
const yourCommunities = computed(() => {
  const own = new Set(mine.value)
  const rows = communityTop.value?.communities ?? []
  const ids = new Set([...myHeads.value, ...rows.filter((c) => own.has(c.head.id)).map((c) => c.id)])
  const size = (id: number) => rows.find((c) => c.id === id)?.members ?? 0
  return [...ids].sort((a, b) => size(b) - size(a))
})
useUnwrapped(selected)

// The scroll: the purchase (?buy=…), and the deed being sealed once it is paid
// for. It unrolls and rolls up by itself, so it stays until it says it is gone.
const route = useRoute()
const buy = usePurchase(wall)
const { open: buyOpen, placing, ghost: buyGhost, suggestions: buySuggest, hover: buyHover, nearFrame: buyNear, communityId: buyCommunity } = buy
const guestOpen = computed(() => guestOf(route.query) !== null)
const { signed } = useDeed()
const scrollOpen = computed(() => buyOpen.value || signed.value !== null)
const scrollShown = ref(false)
// Not before the page is there: what is on the deed comes from this browser (the draft), the page's HTML knows nothing of it.
onMounted(() => watch(scrollOpen, (o) => { if (o) scrollShown.value = true }, { immediate: true }))
function onScrollGone() {
  if (!scrollOpen.value) scrollShown.value = false
}
// The book: the profile (?profile=…), the ranks (?ranks=…) or somebody's
// profile (?who=…). While it or a scroll is open nothing else is: no panel,
// card or Find; rolled up at the edge, the scroll leaves the wall to pick the cell.
const { page: profilePage, close: closeBook } = useProfileBook()
const bookOpen = computed(() => guestOpen.value || profilePage.value !== null || ranksOf(route.query) !== null)
const covered = computed(() => bookOpen.value || scrollShown.value || charterShown.value)
// The other scroll: a community's charter (?found=<frame>, useFounding). It
// unrolls by itself once enough people settled round a frame of the visitor's
// and nothing else is going on.
const charterShown = ref(false)
const founding = useFounding(wall, panels, () => !covered.value && !scrollOpen.value && !postcard.value && !findOpen.value && !moving.value)
const { open: charterOpen, uniting } = founding
onMounted(() => watch(charterOpen, (o) => { if (o) charterShown.value = true }, { immediate: true }))
/** The community whose charter is being sealed is not on the wall yet: the blood brings it. */
const shapesNow = computed(() => {
  const id = founding.signed.value?.named.id
  return id ? communityShapes.value.filter((c) => c.id !== id) : communityShapes.value
})
function onCharterGone() {
  if (!charterOpen.value) charterShown.value = false
}
/** Picked on the ranks: the book closes; a country lights up all over the wall, a community is flown to. */
function lightFromBook(l: RankLight) {
  closeBook()
  if ('country' in l) applyCountry(l.country)
  else void flyToCommunity(l.community)
}
const NO_CELLS: Cell[] = []
// The postcard to share a frame: by itself after the purchase finale, and from
// the profile's Frames, over the book. It goes when the book opens or closes, and when the scroll comes.
const { frame: postcard, fresh: postcardFresh, close: closePostcard } = usePostcard()
watch(bookOpen, closePostcard)
watch([scrollOpen, charterOpen], ([o, c]) => { if (o || c) closePostcard() })
onBeforeUnmount(closePostcard)
// Somebody's profile opened from a frame's card or a community's plate keeps
// it: it is there again once the book closes.
watch([covered, guestOpen], ([o, guest]) => {
  if (!o) return
  panel.value = null
  settingsOpen.value = false
  findOpen.value = false
  if (guest) return
  onSelect(null)
  emptyCell.value = null
  communityOpen.value = false
}, { immediate: true })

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
/** The header's height over the wall, px. */
const HEADER = 76
// A community may reach under its card: the wall glides until all of it shows
// in the room the card leaves.
function onRoom(room: Partial<Room>) {
  const box = communityShapes.value.find((c) => c.id === litCommunity.value)?.box
  if (box) wall.value?.revealBox(box, { top: HEADER, ...room })
}
// A phone's card covers the bottom of the screen: its frame (or its free
// cell) glides up into the room between the header and the sheet.
function onSheet(top: number) {
  const f = selected.value ?? (emptyCell.value && { ...emptyCell.value, size: 1 })
  if (f) wall.value?.reveal(f.x, f.y, f.size, HEADER, top)
}
const heartActive = computed(() => heartOpen.value || (!!selected.value && selected.value.x === HEART.x && selected.value.y === HEART.y))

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

// Esc: the settings, the panel, a plate, a frame's card or a free cell's card
// first (shared/wallPage.ts), then the filter. Find handles its own keys.
function onKey(e: KeyboardEvent) {
  if (findOpen.value || e.defaultPrevented || e.key !== 'Escape') return
  if (!panels.escape()) lit.escape()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  load()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// /?demo=200000&bench: the load test over a crowded demo wall (app/canvas/bench.ts).
const benchAsked = import.meta.client && new URLSearchParams(openedQuery()).has('bench')
if (benchAsked) watchLongTasks()
let benched = false
watch([status, wall], ([s, w]) => {
  if (!benchAsked || benched || s !== 'ready' || !w) return
  benched = true
  // A second for the first paint, fonts and the vessel network to settle.
  setTimeout(() => void runBench({ render: w.benchRender, viewport: w.viewport }, frames.value, { effects: effects.value }), 1000)
}, { immediate: true })
</script>

<template>
  <div class="page" :class="{ 'page--moving': moving, 'page--covered': covered || uniting }">
    <main class="stage">
      <ClientOnly>
        <WallCanvas
          ref="wall"
          fit-heart
          :frames="frames"
          :frame-at="frameAt"
          :selected-id="placing ? (buyNear?.id ?? null) : (selected?.id ?? null)"
          :show-zones="showZones || placing"
          :placing="placing"
          :suggest="placing ? buySuggest : NO_CELLS"
          :effects="effects"
          :sound="sound"
          :ceremony-sound="sound || !soundMuted"
          :closed="closed"
          :mine="mine"
          :celebrate="celebrate"
          :unborn="signed?.frame.id ?? null"
          :heart-active="heartActive"
          :highlight-zone="highlightZone"
          :spotlight="spotlight"
          :ghost="placing ? buyGhost : null"
          :picked-cell="placing ? null : emptyCell"
          :communities="shapesNow"
          :community-id="placing ? buyCommunity : litCommunity"
          :spot-community="communityFilter"
          @community="openCommunity($event)"
          @select="onSelect"
          @empty="onEmpty"
          @heart="openHeart"
          @view="view = $event"
          @pick="buy.choose"
          @hover="buyHover = $event"
          @nudge="buy.nudge"
        />
      </ClientOnly>

      <SiteHeader wall class="ui" @heart="wall?.centerOnHeart()">
        <template #center>
          <FindStrap :away="findOpen" @open="findOpen = true" />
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
        :glyph="litLabel.glyph"
        :flag="litLabel.flag"
        :label="litLabel.label"
        :count="litLabel.count"
        @clear="clearLit"
      />

      <!-- The panels: a leather folio by the right edge with its bookmarks
           sticking out (a phone: a sheet from the bottom, with the gift and
           the way in by the bookmarks). -->
      <WallPanel :tab="panel" :mobile="mobile" :unseen="liveUnseen > 0" class="ui" :class="{ 'ui--keep': panel }" @update:tab="setPanel">
        <template #live><RecentFeed embedded @pick="pickLive" @arrived="onArrived" @latest="onLatest" /></template>
        <template #countries><WallCountries embedded only="countries" :active="countryFilter" @filter="applyCountry" /></template>
        <template #communities><WallCommunities :active="communityFilter" :yours="yourCommunities" @filter="applyCommunity" /></template>
        <template #prices><WallStats @highlight="highlightZone = $event" @fit="fitZone" /></template>
      </WallPanel>

      <WallControls
        v-model:open="settingsOpen"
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

      <!-- One card, out of the way while the book, the scroll or the postcard is open. -->
      <template v-if="!covered && !postcard">
        <CommunityCard v-if="communityOpen && litCommunity" :id="litCommunity" :mobile="mobile" @close="closeCommunity" @head="openHead" @room="onRoom" />
        <div v-else-if="heartOpen" class="selected">
          <HeartCard @close="heartOpen = false" />
        </div>
        <!-- A free cell's card, a wrapped gift's and a frame's, as a community's above: a leather folio of its own by the right edge (a phone: a sheet). -->
        <SpotCard v-else-if="emptyCell" :cell="emptyCell" :mobile="mobile" @close="emptyCell = null" @sheet="onSheet" />
        <GiftCard
          v-else-if="selected?.gift === 'wrapped'"
          :frame="selected"
          :mobile="mobile"
          :counts="counts"
          :active-tag="filter"
          @close="onSelect(null)"
          @filter="applyFilter"
          @sheet="onSheet"
        />
        <FrameCard
          v-else-if="selected"
          :frame="selected"
          :mine="mine.includes(selected.id)"
          :mobile="mobile"
          :counts="counts"
          :active-tag="filter"
          :notice="notice"
          :reported="reported"
          @close="onSelect(null)"
          @report="onReport"
          @filter="applyFilter"
          @community="openCommunity($event, true)"
          @sheet="onSheet"
        />
      </template>

      <Transition name="bk" :duration="{ enter: 320, leave: 240 }">
        <WallBook v-if="bookOpen" :inert="!!postcard || undefined" @light="lightFromBook" />
      </Transition>

      <PurchaseScroll v-if="scrollShown" :buy="buy" :open="scrollOpen" @closed="onScrollGone" @sound="wall?.deedSound($event)" />
      <CommunityScroll v-if="charterShown" :of="founding" :open="charterOpen" @closed="onCharterGone" @sound="wall?.deedSound($event)" />

      <Transition name="pc" :duration="{ enter: 620, leave: 260 }">
        <SharePostcard v-if="postcard" :key="postcard.id" :frame="postcard" :fresh="postcardFresh" :mobile="mobile" @close="closePostcard" />
      </Transition>
    </main>
  </div>
</template>

<style scoped>
.page { height: 100dvh; display: flex; flex-direction: column; }
/* Clipped: nothing spills sideways. --rail: the room by the right edge the panel's bookmarks keep. */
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
.page--moving .ui:hover, .page--moving .ui:focus-within, .page--moving .ui--keep { opacity: 1; }
/* The book or the scroll is over the wall (or lies rolled up while the wall picks): the floating UI steps out of the way. */
.page--covered .ui { opacity: 0 !important; visibility: hidden; pointer-events: none; transition: opacity 0.2s var(--ease), visibility 0s linear 0.2s; }

.stage :deep(.status) { top: calc(var(--top) + 52px); }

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

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s var(--ease); }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.toast-enter-active, .toast-leave-active { transition: opacity var(--dur) var(--ease), transform var(--dur) var(--ease); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(12px); }
@media (prefers-reduced-motion: reduce) {
  .ui, .fade-enter-active, .fade-leave-active, .toast-enter-active, .toast-leave-active { transition: none; }
}

@media (max-width: 720px) {
  .stage { --top: 76px; }
  /* The belt above the bookmarks, the gift and the way in (WallPanel), by
     the right edge; --p is its art pixel (WallControls). */
  .controls {
    right: calc(2 * var(--p, 3px));
    bottom: calc(23 * var(--p, 3px) + env(safe-area-inset-bottom, 0px));
  }
  .toast { right: var(--gap-edge); bottom: calc(120px + env(safe-area-inset-bottom, 0px)); }
  .toast :deep(.toast__go) { display: none; }
  .selected {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    align-items: stretch;
    z-index: var(--z-sheet);
  }
  .selected :deep(.heart) {
    width: 100%;
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
}
</style>
