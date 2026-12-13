<script setup lang="ts">
import { HEART, ZONES } from '~/shared/wall'
import type { ClosedZone, WallView } from '~/components/WallCanvas.vue'
import type { WallHandle } from '~/composables/useWallFlights'
import { unlockText } from '~/shared/news'
import { tierOf } from '~/shared/tiers'
import { runBench, watchLongTasks } from '~/canvas/bench'
import { openedQuery } from '~/shared/demo'

// The wall page: the wall, and over it the header, Find, the panels, the
// controls and one card. The state lives in composables: usePanels (what is
// open, one at a time), useWallFilter (the yellow light), useMine (the
// visitor's frames), useWallSettings (the switches), useWallFlights (flights
// and the page's query), useUnwrapped (gifts opened while the wall is open).
const { frames, frameAt, status, load, byNumber } = useWall()
const wall = ref<WallHandle | null>(null)
const view = ref<WallView | null>(null)

const panels = usePanels()
const {
  mobile, panel, selected, heartOpen, emptyCell, emptyGhost, litCommunity, communityOpen,
  reported, notice, celebrate, liveUnseen, toast, findOpen,
  select: onSelect, openEmpty: onEmpty, openHeart, openCommunity, closeCommunity,
  onArrived, togglePanel, onLatest, report: onReport,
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

// Esc: the panel, a plate or a free cell's card first (a frame's card handles
// its own), then the filter. Find handles its own keys.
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
          :spot-community="communityFilter"
          @community="openCommunity($event)"
          @select="onSelect"
          @empty="onEmpty"
          @heart="openHeart"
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
        <template #communities><WallCommunities :active="communityFilter" :yours="yourCommunities" @filter="applyCommunity" /></template>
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
