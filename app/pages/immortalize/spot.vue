<script setup lang="ts">
import { cellsToHeart, formatUsd, FRAME_SIZE, HEART, isOpenCell, placementError, zoneOfCell, zonePrice } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText, unlockText } from '~/shared/news'
import type { ClosedZone, Ghost } from '~/components/WallCanvas.vue'
import { nearestFree, parseCell, parseId, spotQuery } from '~/shared/nearby'
import { cellsAround } from '~/shared/perimeter'
import { touches } from '~/shared/community'
import type { CommunityInfo } from '~/composables/useCommunities'
import type { ReserveSource } from '~/composables/useReserve'

const draft = useDraft()
useHead({ title: () => draft.value.gift ? "Choose the gift's spot — The Living Wall" : 'Choose your spot — The Living Wall' })
const route = useRoute()
const { frames, frameAt, isFree, load, status } = useWall()
const size = FRAME_SIZE
const { pricing, refresh: refreshPricing } = usePricing()
const closed = computed<ClosedZone[]>(() => {
  const p = pricing.value
  if (!p) return []
  return p.zones.filter((z) => !z.open).map((z) => ({
    id: z.zone.id,
    title: `${tierOf(z.zone.id).name} · not on sale yet`,
    detail: unlockText(p, z.zone.wave),
  }))
})
const openCell = (x: number, y: number) => !pricing.value || isOpenCell(x, y, pricing.value)

// The chosen top-left cell.
const spot = ref<{ x: number; y: number } | null>(null)
const hover = ref<{ x: number; y: number } | null>(null)
const human = ref(false)
const cancelled = computed(() => route.query.cancelled === '1')

// The query is watched: on a direct load it only appears after hydration.
watch(() => route.query.gift, (g) => { if (g === '1') draft.value.gift = true }, { immediate: true })

onMounted(() => {
  if (!draft.value.gift && (!draft.value.name || !draft.value.photo)) {
    navigateTo({ path: '/immortalize', query: spotQuery(route.query) })
    return
  }
  // Fresh data: other people may have bought or held spots meanwhile.
  load(true)
})

const problem = computed(() => {
  const p = spot.value
  if (!p) return null
  const err = placementError(p.x, p.y)
  if (err === 'out_of_bounds') return 'That spot is off the wall.'
  if (err === 'heart_not_for_sale') return "The heart isn't sold on the site — pick a spot around it."
  if (pricing.value && !isOpenCell(p.x, p.y, pricing.value)) {
    const w = zoneOfCell(p.x, p.y).wave
    return `This ring isn't on sale yet. ${unlockText(pricing.value, w)}.`
  }
  if (!isFree(p.x, p.y, size)) return 'Someone is already there — pick a free spot.'
  return null
})

const ghost = computed<Ghost | null>(() => {
  const p = hover.value ?? spot.value
  if (!p) return null
  const valid = placementError(p.x, p.y) === null && openCell(p.x, p.y) && isFree(p.x, p.y, size)
  return { x: p.x, y: p.y, size, valid }
})

// "Claim a spot nearby": the frame it came from, and the free spots around it.
const wall = ref<{ centerOn: (x: number, y: number, s?: number) => void } | null>(null)
const near = computed(() => parseCell(route.query.near))
// frameAt reads an index that is not reactive: depend on the loaded frames too.
const nearFrame = computed(() => {
  void frames.value
  void status.value
  return near.value ? frameAt(near.value.x, near.value.y) : null
})
const freeOpen = (x: number, y: number) => placementError(x, y) === null && openCell(x, y) && isFree(x, y, size)

// "Join this community" (?join=<id>): the free cells round its edge. And
// "Claim a spot nearby" on a member: the same community, by its frame.
const { info: communityInfo, shapes: communityShapes, membersOf } = useCommunities()
const joinId = computed(() => parseId(route.query.join))
const communityId = computed(() => joinId.value ?? nearFrame.value?.community ?? null)
const community = ref<CommunityInfo | null>(null)
watch(communityId, async (id) => {
  community.value = null
  if (!id) return
  const c = await communityInfo(id)
  if (communityId.value === id) community.value = c
}, { immediate: true })
const memberCells = computed(() => {
  void frames.value
  return communityId.value ? membersOf(communityId.value).map((f) => ({ x: f.x, y: f.y })) : []
})
const memberSet = computed(() => new Set(memberCells.value.map((c) => `${c.x},${c.y}`)))
/** Does the chosen spot touch the community (and so join it)? Null with no community. */
const joins = computed(() => {
  const p = spot.value
  if (!p || !communityId.value || !memberCells.value.length) return null
  return touches(p.x, p.y, (x, y) => memberSet.value.has(`${x},${y}`))
})

const suggestions = computed(() => {
  if (status.value !== 'ready') return []
  if (joinId.value) {
    const head = community.value?.head
    if (!memberCells.value.length) return []
    return cellsAround(memberCells.value, freeOpen, head ? { x: head.x, y: head.y } : memberCells.value[0]!)
  }
  const c = near.value
  if (!c) return []
  return nearestFree(c.x, c.y, freeOpen, 8)
})
// A free cell tapped on the wall ("Claim this spot", "Gift this spot"): picked already.
const at = computed(() => parseCell(route.query.at))
let flown = false
watch([wall, status, suggestions], ([w, st, list]) => {
  const head = community.value?.head
  const c = at.value ?? near.value ?? (joinId.value && head ? { x: head.x, y: head.y } : null)
  if (flown || !w || !c || st !== 'ready') return
  flown = true
  w.centerOn(c.x + 0.5, c.y + 0.5, 40)
  if (at.value) {
    if (!spot.value) onPick(at.value)
    return
  }
  // The closest free spot is picked for you; any marked one is a tap away.
  if (!spot.value && list[0]) onPick(list[0])
}, { immediate: true })
const nearLink = computed(() => ({ path: '/immortalize', query: spotQuery(route.query) }))

const zone = computed(() => (spot.value ? zoneOfCell(spot.value.x, spot.value.y) : null))
/** Where the chosen spot's zone stands: price now, next price, how many left. */
const zoneNow = computed(() => (zone.value && pricing.value ? zonePrice(pricing.value, zone.value.id) : null))
/** In cents. */
const price = computed(() => (spot.value && !problem.value && zoneNow.value ? zoneNow.value.priceCents : null))
/** Close to the next step: under a tenth of a step left. */
const hot = computed(() => {
  const z = zoneNow.value
  return !!z && z.nextPriceCents !== null && z.leftAtPrice <= z.zone.capacity / 50
})
// Cells between the frame and the edge of the heart's glow.
const distance = computed(() => spot.value ? cellsToHeart(spot.value.x, spot.value.y, size) : 0)
const canReserve = computed(() => price.value !== null && human.value)

function onPick(cell: { x: number; y: number }) {
  spot.value = cell
  refreshPricing()
  reserved.value = false
}

function onNudge(d: { dx: number; dy: number }) {
  const base = spot.value ?? { x: HEART.x + HEART.w + 2, y: Math.round(HEART.cy) }
  spot.value = { x: base.x + d.dx, y: base.y + d.dy }
  hover.value = null
}

const { reserve: hold, busy, error: reserveError, heldCheckout, demoHeld: reserved } = useReserve()
// Where the buyer came from: the community's head ("Join") or the frame next to it ("nearby").
const source = computed<ReserveSource | null>(() => {
  if (joinId.value && community.value) return { kind: 'community', frameId: community.value.head.id }
  if (nearFrame.value) return { kind: 'nearby', frameId: nearFrame.value.id }
  return null
})
function reserve() {
  if (!canReserve.value || !spot.value) return
  hold(spot.value, source.value)
}

const fmt = formatUsd
</script>

<template>
  <div class="page">
    <SiteHeader :step="at ? 1 : 2" :steps="at ? ['Spot', 'Details', 'Pay'] : undefined" />
    <main class="main">
      <section class="wallbox" aria-label="Pick a spot on the wall">
        <ClientOnly>
          <WallCanvas
            ref="wall"
            :frames="frames"
            :frame-at="frameAt"
            placing
            show-zones
            :closed="closed"
            :ghost="ghost"
            :ghost-size="size"
            :suggest="suggestions"
            :selected-id="nearFrame?.id ?? null"
            :communities="communityShapes"
            :community-id="communityId"
            :initial-cell-px="12"
            @pick="onPick"
            @hover="hover = $event"
            @nudge="onNudge"
          />
        </ClientOnly>
        <p class="hint">Tap a free spot. Drag to move, pinch or scroll to zoom. Arrow keys nudge the frame.</p>
      </section>

      <aside class="side">
        <p v-if="cancelled" class="held" role="status">Payment cancelled — the spot is free again. Pick any spot to try again.</p>
        <div class="panel">
          <h1>{{ draft.gift ? "The gift's spot" : 'Your spot' }}</h1>
          <p v-if="draft.gift" class="near near--gift">
            A gift: it goes on the wall wrapped, and you get a link to send. Whoever opens it names the frame.
          </p>
          <p v-if="joinId" class="near near--join" role="status">
            <template v-if="community">Joining <b>{{ community.name }}</b> · {{ community.members.toLocaleString('en-US') }} members.</template>
            <template v-else>Joining a community.</template>
            {{ suggestions.length ? 'Free spots touching its edge are marked in green.' : 'No free spots touch it right now — pick any spot nearby.' }}
          </p>
          <p v-else-if="near" class="near" role="status">
            <template v-if="nearFrame">Next to <b>{{ nearFrame.name }}</b><template v-if="nearFrame.number"> (#{{ nearFrame.number.toLocaleString('en-US') }})</template>.</template>
            <template v-else>Next to the frame you picked.</template>
            {{ suggestions.length ? 'The closest free spots are marked in green.' : 'No free spots right around it — pick any spot nearby.' }}
          </p>
          <template v-if="!spot">
            <p class="muted">Pick a free spot in the open part of the wall. The closer to the heart, the more it costs.</p>
            <ul v-if="pricing" class="zones" aria-label="Prices right now">
              <li v-for="z in pricing.zones" :key="z.zone.id" class="zone" :class="{ 'zone--closed': !z.open }">
                <i class="zone__dot" :style="{ background: tierOf(z.zone.id).accent }" aria-hidden="true" />
                <span class="zone__name">{{ tierOf(z.zone.id).name }}</span>
                <b v-if="z.open" class="zone__price">{{ fmt(z.priceCents) }}</b>
                <span v-else class="zone__soon">Wave {{ z.zone.wave }}</span>
                <span class="zone__next">{{ z.open ? nextStepText(z) : unlockText(pricing, z.zone.wave) }}</span>
              </li>
            </ul>
          </template>
          <template v-else>
            <dl class="facts">
              <dt>Cell</dt><dd>({{ spot.x }}, {{ spot.y }})</dd>
              <dt>Zone</dt><dd>{{ zone ? tierOf(zone.id).name : '' }}</dd>
              <dt>To the heart</dt><dd>{{ distance }} {{ distance === 1 ? 'cell' : 'cells' }}</dd>
            </dl>
            <p v-if="problem" class="pill pill--danger problem" role="alert">{{ problem }}</p>
            <div v-else-if="price !== null" class="total">
              <span class="muted">{{ zone ? tierOf(zone.id).name : '' }} spot</span>
              <span class="total__price">{{ fmt(price) }}</span>
            </div>
            <p v-if="!problem && community && joins !== null" class="joins" :class="{ 'joins--out': !joins || draft.gift }">
              <template v-if="draft.gift">A gift doesn't join {{ community.name }}: whoever opens it chooses their own way.</template>
              <template v-else-if="joins">This spot touches {{ community.name }} — you'll join it.</template>
              <template v-else>This spot doesn't touch {{ community.name }} — you won't join it. Pick a spot right by its edge.</template>
            </p>
            <p v-if="!problem && zoneNow" class="rise" :class="{ 'rise--hot': hot }">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17l6-6 4 4 6-7" /><path d="M14 8h6v6" /></svg>
              <span>
                {{ nextStepText(zoneNow) }}.
                <template v-if="zoneNow.nextPriceCents !== null">Reserve now and this price is yours.</template>
              </span>
            </p>
            <p v-else-if="!problem && !pricing" class="muted small">Loading current prices…</p>
          </template>

          <label class="captcha">
            <input v-model="human" type="checkbox">
            <span>Verify you're human</span>
            <small>captcha</small>
          </label>

          <button type="button" class="btn btn--lg" :aria-disabled="!canReserve || busy" @click="reserve">
            {{ busy ? 'Reserving…' : price !== null ? `Reserve & pay ${fmt(price)}` : 'Reserve & pay' }}
          </button>
          <p v-if="reserveError" class="pill pill--danger problem" role="alert">{{ reserveError }}</p>
          <a v-if="heldCheckout" :href="heldCheckout" class="btn btn--ghost">Go to my held spot</a>
          <p class="muted small">We hold the spot for 15 minutes while you pay. Cards, Apple Pay, Google Pay and PayPal.</p>
        </div>

        <div v-if="reserved" class="held" role="status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
          <div>
            <b>Demo: payments aren't live yet.</b>
            <span>On the real site this spot would now be held for 15:00 while you pay.</span>
          </div>
        </div>

        <NuxtLink :to="nearLink" class="back">← Back to details</NuxtLink>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.near {
  margin: 0;
  padding: 8px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--ok-soft);
  color: var(--ink-2);
  font-size: 13px;
  line-height: 1.45;
}
.near b { color: var(--ink); }
.near--gift { background: rgba(255, 210, 122, 0.16); }
.near--join { background: var(--community-soft); }
.joins {
  margin: 0;
  padding: 8px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--community-soft);
  color: var(--community);
  font-size: 13px;
  line-height: 1.45;
}
.joins--out { background: var(--ground); color: var(--ink-2); }
.page { min-height: 100dvh; display: flex; flex-direction: column; }
.main { flex: 1; display: flex; flex-wrap: wrap; gap: 24px; padding: 24px; }
.wallbox {
  flex: 999 1 560px;
  min-width: 0;
  min-height: 560px;
  position: relative;
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  background: var(--paper-2);
}
.hint {
  position: absolute;
  left: 12px;
  bottom: 12px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--paper);
  border: 0; --ring: var(--line);
  font-size: 12px;
  color: var(--ink-2);
  pointer-events: none;
}
.side { flex: 1 1 320px; display: flex; flex-direction: column; gap: 16px; }
.panel {
  --px-bg: var(--paper);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.panel h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 24px; }
.muted { color: var(--muted); font-size: 14px; margin: 0; line-height: 1.5; }
.small { font-size: 13px; }
.facts { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; font-size: 14px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; font-weight: 500; }
.problem { margin: 0; align-self: flex-start; font-size: 13px; }
.rise {
  margin: 0;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 10px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--ground);
  font-size: 13px;
  line-height: 1.45;
  color: var(--ink-2);
}
.rise svg { flex: none; margin-top: 2px; color: var(--muted); }
.rise--hot { background: var(--heart-soft); color: var(--heart); }
.rise--hot svg { color: var(--heart); }
.zones { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.zone {
  display: grid;
  grid-template-columns: 10px 1fr auto;
  align-items: center;
  column-gap: 8px;
  row-gap: 2px;
  font-size: 14px;
}
.zone__dot { width: 10px; height: 10px; border-radius: 0; }
.zone__name { font-weight: 600; }
.zone__price { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 15px; font-variant-numeric: tabular-nums; }
.zone__soon { font-size: 12px; font-weight: 600; color: var(--muted); }
.zone__next { grid-column: 2 / 4; font-size: 12px; color: var(--muted); }
.zone--closed .zone__name, .zone--closed .zone__dot { opacity: 0.55; }
.total { display: flex; justify-content: space-between; align-items: baseline; padding-top: 14px; border-top: 1px solid var(--line-soft); }
.total__price { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 32px; }
.captcha {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 0; box-shadow: inset 0 0 0 2px var(--line-strong);
  border-radius: 0;
  background: var(--paper-2);
  font-size: 14px;
  cursor: pointer;
}
.captcha input { width: 22px; height: 22px; margin: 0; accent-color: var(--accent); }
.captcha span { flex: 1; }
.captcha small { font-size: 11px; color: var(--muted); }
.held {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--amber-soft);
  border: 0; --ring: var(--amber);
  color: var(--amber-ink);
  font-size: 13px;
  line-height: 1.5;
}
.held div { display: flex; flex-direction: column; gap: 2px; }
.back { font-size: 14px; }
@media (max-width: 720px) {
  .main { padding: 12px; gap: 12px; }
  .wallbox { min-height: 56dvh; flex-basis: 100%; }
  .hint { font-size: 11px; right: 12px; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.wallbox) { position: relative; }
.wallbox { isolation: isolate; }
.wallbox::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.hint) { position: relative; }
.hint { isolation: isolate; }
.hint::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.held) { position: relative; }
.held { isolation: isolate; }
.held::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
