<script setup lang="ts">
import { bookGeo, bookLayout, paintFlip, paintPages, paintUnder, PHONE_PAGE_PX, PROFILE_PAGE_PX, SCENE, TURN_MS, turnAngle, type BookLayout } from '~/canvas/book'
import { bookSteps, firstStep, type BuyMode } from '~/shared/buy'
import { formatUsd, NAME_MAX, NOTE_MAX, ZONES, type ZoneId } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { initialsOf } from '~/shared/draft'
import { nextStepText } from '~/shared/news'
import { GUEST_MARKS, leafTurn, markOpen, PROFILE_MARKS, shownPage, type BookLeaf, type ProfileMark } from '~/shared/profileBook'
import { RANK_PAGES, type RankLight, type RankPage } from '~/shared/ranks'
import type { BookIconName } from '~/components/BookIcon.vue'
import type { Purchase } from '~/composables/usePurchase'

// The book over the wall (21.12.2026), with three tabs. Immortalize (the
// purchase) has two bookmarks, For me and Gift: the left page shows the frame
// as people will see it, the right one the step: details, spot, pay.
// Profile (25.12.2026, "the charter and its seals") has five: Overview,
// Seals, Frames, Gifts, Key (components/Profile*.vue); a key with no frame
// yet sees only Overview, one that only gave gifts its Gifts and Key too.
// Ranks (26.12.2026, "the ledger") has three, open to everyone: Countries,
// Communities, Buyers (components/Rank*.vue). Somebody else's profile
// (26.12.2026, "the guest book") opens as a fourth tab with their handle, to
// read only: Overview, Seals, Frames (components/Guest*.vue); opened from the
// ranks or the visitor's own profile, closing it turns back to them.
// Pages turn over (canvas/book.ts); with Effects off or reduced motion they
// simply change. "Pick the exact cell on the wall" folds the book away and
// leaves a ribbon at the bottom while the wall picks. The book follows the
// address (?buy=…, usePurchase; ?profile=…, useProfileBook; ?ranks=…,
// useRanks; ?who=…, useGuestBook); it only shows it. `light`: a country or a community picked on
// the ranks, to show on the wall once the book is closed.
const props = defineProps<{ buy: Purchase }>()
const emit = defineEmits<{ light: [l: RankLight] }>()
const buy = props.buy
const {
  ask, mode, draft, photo, nameError, noteError, detailsReady,
  spot, placing, zone, zoneNow, problem, price, hot, distance, pricing,
  nearFrame, joinId, community, joins, human, canPay, busy, payError, payCode, heldCheckout, demoHeld, wallReady,
} = buy
const { state: photoState, error: photoError, onPhoto } = photo
const me = useMe()
const profile = useProfileBook()
const { page: asked } = profile
const ranks = useRanks()
const { page: askedRank } = ranks
const guest = useGuestBook()
const { asked: askedGuest, handle: guestHandle } = guest
const tab = computed<BookLeaf['tab']>(() => (asked.value ? 'profile' : askedRank.value ? 'ranks' : askedGuest.value ? 'guest' : 'buy'))

// ---- size: whole device pixels per art pixel; phones see one tall page ----
// (taller for the profile's pages and the ranks, where the screen has room)
const layout = ref<BookLayout>({ kind: 'spread', k: 4, dh: 0 })
const vp = ref({ w: 1280, h: 800, dpr: 1 })
function measure() {
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }
  layout.value = bookLayout(vp.value.w, vp.value.h, vp.value.dpr, tab.value === 'buy' ? PHONE_PAGE_PX : PROFILE_PAGE_PX)
}
const geo = computed(() => bookGeo(layout.value.dh))
const viewStyle = computed(() => {
  const { k, dh, kind } = layout.value
  const { w: vw, h: vh, dpr } = vp.value
  const w = (kind === 'page' ? SCENE.page.w : SCENE.w) * k
  const h = (SCENE.h + dh) * k
  const snap = (v: number) => Math.round(v * dpr) / dpr
  return { left: `${snap(Math.max(0, (vw - w) / 2))}px`, top: `${snap(Math.max(0, (vh - h) / 2))}px`, width: `${w}px`, height: `${h}px` }
})
const sceneStyle = computed(() => {
  const { k, dh, kind } = layout.value
  return { '--k': String(k), '--dh': String(dh), left: kind === 'page' ? `${-SCENE.page.x * k}px` : '0' }
})

// ---- the art ----
const sceneEl = ref<HTMLElement | null>(null)
const underEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
const flipEl = ref<HTMLCanvasElement | null>(null)
function paintArt() {
  const g = geo.value
  const u = underEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  if (u) paintUnder(u, g)
  if (p) paintPages(p, g)
}
// A new page height resizes the canvases, which clears them.
watch(() => layout.value.dh, () => nextTick(paintArt))

// ---- pages: where the book is going, what each page shows meanwhile ----
const at = ref<BookLeaf>({ tab: 'buy', mode: 'me', step: 0 })
const right = ref<BookLeaf>({ tab: 'buy', mode: 'me', step: 0 })
const left = ref<BookLeaf>({ tab: 'buy', mode: 'me', step: 0 })
const turning = ref(false)
let raf = 0
let queued: BookLeaf | null = null

function calm() {
  return document.documentElement.classList.contains('rm-calm')
    || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * Turns to a page. Forward, the new right page shows under the sheet as it
 * lifts and the left one changes when it lands; back, the other way round.
 * The purchase's pages come first, then the profile's and the ranks', as the tabs sit.
 */
function turnTo(to: BookLeaf) {
  if (turning.value) {
    queued = to
    return
  }
  const dir = leafTurn(at.value, to)
  if (!dir) return
  at.value = to
  const ctx = flipEl.value?.getContext('2d')
  if (!ctx || calm()) {
    right.value = to
    left.value = to
    return
  }
  turning.value = true
  const g = geo.value
  paintFlip(ctx, g, 0, dir)
  if (dir > 0) right.value = to
  else left.value = to
  const t0 = performance.now()
  const tick = (now: number) => {
    const t = (now - t0) / TURN_MS
    if (t < 1) {
      paintFlip(ctx, g, turnAngle(t), dir)
      raf = requestAnimationFrame(tick)
      return
    }
    ctx.clearRect(0, 0, g.w, g.h)
    right.value = to
    left.value = to
    turning.value = false
    const q = queued
    queued = null
    if (q) turnTo(q)
  }
  raf = requestAnimationFrame(tick)
}

// The purchase's pages as they show; null on the others.
const rightBuy = computed(() => (right.value.tab === 'buy' ? right.value : null))
const leftMode = computed<BuyMode | null>(() => (left.value.tab === 'buy' ? left.value.mode : null))
const steps = computed(() => (rightBuy.value ? bookSteps(rightBuy.value.mode) : []))
const stepName = computed(() => (rightBuy.value ? steps.value[rightBuy.value.step] ?? 'details' : null))
const spotStep = computed(() => (at.value.tab === 'buy' ? bookSteps(at.value.mode).indexOf('spot') : -1))

// What the address asks for: the bookmark of the purchase, a page of the
// profile (one still locked shows Overview, until the profile has loaded), of
// the ranks or of somebody's profile (Overview until it has loaded).
function askedLeaf(): BookLeaf {
  const p = asked.value
  if (p) return { tab: 'profile', page: shownPage(p, me.has.value) }
  if (askedRank.value) return { tab: 'ranks', page: askedRank.value }
  if (askedGuest.value) return { tab: 'guest', page: guest.status.value === 'ready' ? askedGuest.value.page : 'overview' }
  return { tab: 'buy', mode: mode.value, step: 0 }
}
const askedKey = computed(() => {
  const l = askedLeaf()
  return `${l.tab}:${l.tab === 'buy' ? l.mode : l.page}`
})
/** The page somebody's profile was opened from inside the book: closing it goes back there. */
const back = ref<BookLeaf | null>(null)
let last = askedLeaf()
watch(askedKey, () => {
  const to = askedLeaf()
  if (to.tab !== 'guest') back.value = null
  else if (last.tab !== 'guest') back.value = last
  last = to
  turnTo(to)
})
watch(() => askedGuest.value?.handle, (h) => { if (h) void guest.open(h) }, { immediate: true })
// The profile is loaded afresh whenever its tab opens, and for the ranks (the
// visitor's own lines).
watch(tab, (t) => { if (t !== 'buy') void me.load(t !== 'guest') }, { immediate: true })
watch(tab, () => { if (import.meta.client) measure() })

const touched = reactive({ name: false, note: false, next: false })
function next() {
  const a = at.value
  if (a.tab !== 'buy') return
  const name = bookSteps(a.mode)[a.step]
  if (name === 'details') {
    touched.name = touched.note = touched.next = true
    if (!detailsReady.value) return
  }
  if (name === 'spot' && (!spot.value || problem.value)) {
    spotHint.value = true
    return
  }
  if (a.step < bookSteps(a.mode).length - 1) turnTo({ ...a, step: a.step + 1 })
}
function prev() {
  const a = at.value
  if (a.tab === 'buy' && a.step > 0) turnTo({ ...a, step: a.step - 1 })
}
function toStep(step: number) {
  const a = at.value
  if (a.tab === 'buy') turnTo({ ...a, step })
}

// ---- the tabs and the bookmarks ----
/** Immortalize: from another tab, to the purchase; on the purchase, to its first page. */
function onBuyTab() {
  if (tab.value !== 'buy') profile.toBuy(mode.value)
  else toStep(0)
}
function onProfileTab() {
  if (asked.value !== 'overview') profile.go('overview')
}
function onRanksTab() {
  if (tab.value !== 'ranks') ranks.go('countries')
}
const RANK_MARKS: Record<RankPage, { label: string; icon: BookIconName; top: number }> = {
  countries: { label: 'Countries', icon: 'globe', top: 37 },
  communities: { label: 'Communities', icon: 'people', top: 59 },
  buyers: { label: 'Buyers', icon: 'crown', top: 81 },
}
const MARKS: Record<ProfileMark, { label: string; icon: BookIconName; top: number }> = {
  overview: { label: 'Overview', icon: 'bust', top: 37 },
  medals: { label: 'Seals', icon: 'medal', top: 59 },
  frames: { label: 'Frames', icon: 'frame', top: 81 },
  gifts: { label: 'Gifts', icon: 'gift', top: 103 },
  key: { label: 'Key', icon: 'key', top: 125 },
}
/** The open tab's bookmarks (the purchase's two are its own, below). */
const marks = computed(() => {
  if (tab.value === 'ranks') return RANK_PAGES.map((id) => ({ id, ...RANK_MARKS[id], on: askedRank.value === id, locked: false, why: '', go: () => ranks.go(id) }))
  if (tab.value === 'guest') {
    const shut = guest.status.value !== 'ready'
    return GUEST_MARKS.map((id) => ({ id, ...MARKS[id], on: shut ? id === 'overview' : askedGuest.value?.page === id, locked: shut && id !== 'overview', why: '', go: () => guest.go(id) }))
  }
  return PROFILE_MARKS.map((id) => ({
    id,
    ...MARKS[id],
    on: asked.value === id || (id === 'overview' && asked.value === 'edit'),
    locked: !markOpen(id, me.has.value),
    why: 'after your first frame',
    go: () => profile.go(id),
  }))
})
function onMark(m: { locked: boolean; go: () => void }) {
  if (!m.locked) m.go()
}

// ---- what the pages say ----
const initials = computed(() => initialsOf(draft.value.name))
const zoneColor = computed(() => (zone.value ? tierOf(zone.value.id).accent : '#CF312A'))
const zoneName = computed(() => (zone.value ? tierOf(zone.value.id).name : ''))
const fmt = formatUsd
const where = computed(() => {
  const s = spot.value
  if (s && zone.value) return `${zoneName.value} · cell (${s.x}, ${s.y})`
  return leftMode.value === 'gift' ? 'Its spot comes next' : 'Your spot comes next'
})
const zoneRows = computed(() => ZONES.map((z) => {
  const now = pricing.value?.zones[z.id - 1]
  return {
    id: z.id,
    name: tierOf(z.id).name,
    color: tierOf(z.id).accent,
    shut: now ? !now.open : z.wave > 1,
    price: !now ? '…' : now.open ? formatUsd(now.priceCents) : `Wave ${z.wave}`,
    on: zone.value?.id === z.id,
  }
}))
const ringNote = ref('')
const spotHint = ref(false)
watch(spot, () => {
  ringNote.value = ''
  spotHint.value = false
})
function pickRing(id: ZoneId, shut: boolean) {
  if (shut) return
  if (!wallReady.value) {
    ringNote.value = 'The wall is still loading — one moment.'
    return
  }
  if (!buy.pickRing(id)) ringNote.value = `No free cells in the ${tierOf(id).name} right now.`
}
const spotLine = computed(() => {
  if (ringNote.value) return ringNote.value
  if (problem.value) return problem.value
  const s = spot.value
  if (!s) return 'Pick a ring and you get its free cell closest to the heart — or choose the exact cell yourself.'
  return `Cell (${s.x}, ${s.y}) · ${distance.value} ${distance.value === 1 ? 'cell' : 'cells'} from the heart`
})
const joinLine = computed(() => {
  const c = community.value
  if (!c || joins.value === null || problem.value) return ''
  if (rightBuy.value?.mode === 'gift') return `A gift doesn't join ${c.name}: whoever opens it chooses.`
  return joins.value ? `It touches ${c.name} — you'll join it.` : `It doesn't touch ${c.name}, so you won't join it.`
})
const lostSpot = computed(() => payCode.value === 'spot_taken' || payCode.value === 'zone_closed')

// ---- the wall picks: the ribbon ----
function useSpot() {
  if (!spot.value || problem.value) return
  buy.unfold()
  // The book comes back, then turns to the payment.
  setTimeout(() => {
    if (!placing.value && at.value.tab === 'buy' && at.value.step === spotStep.value) next()
  }, calm() ? 0 : 280)
}

// ---- closing, keys, opening ----
/** Closes the book; somebody's profile opened from its own pages turns back to them instead. */
function close() {
  const b = tab.value === 'guest' ? back.value : null
  if (b?.tab === 'ranks') ranks.go(b.page)
  else if (b?.tab === 'profile') profile.go(b.page)
  else buy.close()
}
const closeWord = computed(() => (back.value?.tab === 'ranks' ? 'Back to the ranks' : back.value?.tab === 'profile' ? 'Back to your profile' : 'Close the book'))
const label = computed(() => {
  if (tab.value === 'profile') return 'Your profile'
  if (tab.value === 'ranks') return 'The ranks of the wall'
  if (tab.value === 'guest') return `The profile of @${guestHandle.value}`
  return mode.value === 'gift' ? 'Gift a spot on the wall' : 'Immortalize yourself'
})
useHead(() => {
  const p = tab.value === 'guest' ? guest.profile.value : null
  return p ? { title: `${p.name} (@${p.handle}) — The Living Wall` } : {}
})
const { frame: postcard } = usePostcard()
function onKey(e: KeyboardEvent) {
  // The postcard over the book closes first.
  if (e.key !== 'Escape' || e.defaultPrevented || postcard.value) return
  e.preventDefault()
  if (placing.value) buy.unfold()
  else close()
}
function onResize() {
  measure()
}
onMounted(() => {
  const first: BookLeaf = tab.value !== 'buy'
    ? askedLeaf()
    : { tab: 'buy', mode: mode.value, step: firstStep(mode.value, !!ask.value?.cancelled, detailsReady.value) }
  at.value = first
  right.value = first
  left.value = first
  measure()
  nextTick(() => {
    paintArt()
    sceneEl.value?.focus({ preventScroll: true })
  })
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  Object.assign(ranks.scroll, { countries: 0, communities: 0, buyers: 0 })
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div class="bk" :class="[`bk--${layout.kind}`, { 'bk--folded': placing, 'bk--guest': tab === 'guest' }]">
    <div class="bk__scrim" aria-hidden="true" @click="close()" />
    <div class="bk__view" :style="viewStyle">
      <section
        ref="sceneEl"
        class="bk__scene"
        role="dialog"
        aria-modal="true"
        :aria-label="label"
        tabindex="-1"
        :style="sceneStyle"
      >
        <canvas ref="underEl" class="bk__art" :width="geo.w" :height="geo.h" aria-hidden="true" />

        <button type="button" class="bk__tab" :class="{ 'bk__tab--on': tab === 'buy' }" :aria-pressed="tab === 'buy'" :title="tab === 'buy' ? 'To the first page' : undefined" @click="onBuyTab">
          <span class="bk__tab-face">
            <svg class="bk__tab-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 1h2v1h2V1h2v3H6v1H5v1H3V5H2V4H1z" fill="currentColor" /></svg>
            Immortalize
          </span>
        </button>
        <button type="button" class="bk__tab bk__tab--profile" :class="{ 'bk__tab--on': tab === 'profile' }" :aria-pressed="tab === 'profile'" @click="onProfileTab">
          <span class="bk__tab-face">
            <svg class="bk__tab-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 0h4v1h1v2H6v1H2V3H1V1h1zM1 5h6v1h1v2H0V6h1z" fill="currentColor" /></svg>
            Profile
          </span>
        </button>
        <button type="button" class="bk__tab bk__tab--ranks" :class="{ 'bk__tab--on': tab === 'ranks' }" :aria-pressed="tab === 'ranks'" @click="onRanksTab">
          <span class="bk__tab-face">
            <svg class="bk__tab-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 0h2v8H3zM0 2h2v6H0zM6 4h2v4H6z" fill="currentColor" /></svg>
            Ranks
          </span>
        </button>
        <button v-if="tab === 'guest'" type="button" class="bk__tab bk__tab--guest bk__tab--on" aria-pressed="true" @click="guest.go('overview')">
          <span class="bk__tab-face">
            <svg class="bk__tab-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 0h4v1h1v2H6v1H2V3H1V1h1zM1 5h6v1h1v2H0V6h1z" fill="currentColor" /></svg>
            <span class="bk__tab-name">@{{ guestHandle }}</span>
          </span>
        </button>

        <template v-if="tab === 'buy'">
          <button
            v-for="m in (['me', 'gift'] as const)"
            :key="m"
            type="button"
            class="bk__mark"
            :class="[`bk__mark--${m}`, { 'bk__mark--on': mode === m }]"
            :aria-pressed="mode === m"
            :aria-label="m === 'me' ? 'For me' : 'As a gift'"
            @click="buy.setMode(m)"
          >
            <span class="bk__mark-face" aria-hidden="true" />
            <span class="bk__mark-label" aria-hidden="true">
              <BookIcon :icon="m === 'gift' ? 'gift' : 'bust'" />
              <span class="bk__mark-text">{{ m === 'me' ? 'For me' : 'Gift' }}</span>
            </span>
          </button>
        </template>
        <template v-else>
          <button
            v-for="m in marks"
            :key="m.id"
            type="button"
            class="bk__mark"
            :class="{ 'bk__mark--on': m.on, 'bk__mark--lock': m.locked, 'bk__mark--wide': tab === 'ranks' }"
            :style="{ top: `calc(${m.top} * var(--p))` }"
            :aria-pressed="m.on"
            :aria-disabled="m.locked || undefined"
            :aria-label="m.label"
            :title="m.locked && m.why ? `${m.label}: ${m.why}` : undefined"
            @click="onMark(m)"
          >
            <span class="bk__mark-face" aria-hidden="true" />
            <span class="bk__mark-label" aria-hidden="true">
              <BookIcon :icon="m.locked ? 'lock' : m.icon" />
              <span class="bk__mark-text">{{ m.label }}</span>
            </span>
          </button>
        </template>

        <canvas ref="pagesEl" class="bk__art" :width="geo.w" :height="geo.h" aria-hidden="true" />

        <!-- The left page: the frame as people will see it, the gift's chest, a profile's or the ranks'. -->
        <div v-if="layout.kind === 'spread'" class="bk__page bk__page--left" :inert="turning || undefined">
          <ProfileLeaf v-if="left.tab === 'profile'" :page="left.page" side="left" />
          <RankLeaf v-else-if="left.tab === 'ranks'" :page="left.page" side="left" @light="emit('light', $event)" />
          <GuestLeaf v-else-if="left.tab === 'guest'" :page="left.page" side="left" />
          <template v-else>
            <span class="bk__label">{{ leftMode === 'gift' ? 'The gift' : 'Your frame' }}</span>
            <div class="bk__show">
              <template v-if="leftMode === 'gift'">
                <GiftBox class="bk__giftbox" :art="40" aria-hidden="true" />
                <b class="bk__title">A sealed gift</b>
              </template>
              <template v-else>
                <div class="bk__frame">
                  <div class="bk__frame-in">
                    <div class="bk__pic" :style="{ background: zoneColor }">
                      <img v-if="draft.photo" :src="draft.photo" alt="">
                      <span v-else>{{ initials }}</span>
                    </div>
                  </div>
                </div>
                <b class="bk__who" :class="{ 'bk__who--empty': !draft.name.trim() }">{{ draft.name.trim() || 'Your name' }}</b>
              </template>
              <svg class="bk__rule" viewBox="0 0 42 5" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 2h17v1H0zM25 2h17v1H25zM20 0h2v1h1v1h1v1h-1v1h-1v1h-2V4h-1V3h-1V2h1V1h1z" fill="#6B262C" /></svg>
              <p v-if="leftMode === 'gift'" class="bk__words">It goes on the wall as a chest under a wax seal. Whoever opens your gift link adds their photo, name and note.</p>
              <p v-else class="bk__words bk__words--note" :class="{ 'bk__words--empty': !draft.note.trim() }">{{ draft.note.trim() || 'Your note' }}</p>
              <span class="bk__meta"><NumText :text="where" /></span>
            </div>
          </template>
        </div>

        <!-- The right page: the step, or a profile's or the ranks' page (a phone's one page). -->
        <div class="bk__page bk__page--right" :inert="turning || undefined">
          <ProfileLeaf v-if="right.tab === 'profile'" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" />
          <RankLeaf v-else-if="right.tab === 'ranks'" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" @light="emit('light', $event)" />
          <GuestLeaf v-else-if="right.tab === 'guest'" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" />
          <template v-else-if="rightBuy">
            <div class="bk__body">
              <template v-if="stepName === 'details'">
                <h2 class="bk__h">Immortalize yourself</h2>
                <p class="bk__lead">Your frame stays on the wall forever and can't be edited later.</p>
                <p v-if="joinId && community" class="bk__notice">You're joining <b>{{ community.name }}</b>.</p>
                <div class="bk__photo">
                  <span class="bk__thumb" :style="{ background: zoneColor }">
                    <img v-if="draft.photo" :src="draft.photo" alt="Your photo, cropped to a square">
                    <span v-else aria-hidden="true">{{ initials }}</span>
                  </span>
                  <div class="bk__photo-side">
                    <input id="bk-photo" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="onPhoto">
                    <label for="bk-photo" class="bk__chip">{{ photoState === 'ok' ? 'Change photo' : '+ Choose a photo' }}</label>
                    <span v-if="photoState === 'checking'" class="bk__small" role="status">Checking…</span>
                    <span v-else-if="photoState === 'ok'" class="bk__small bk__small--ok">Passed moderation</span>
                    <span v-else-if="photoState === 'error'" class="bk__small bk__small--bad" role="alert">{{ photoError }}</span>
                    <span v-else class="bk__small" :class="{ 'bk__small--bad': touched.next }"><NumText :text="touched.next ? 'Add a photo to go on.' : 'JPG, PNG or WebP, up to 10 MB'" /></span>
                  </div>
                </div>
                <label class="bk__field">
                  <span class="bk__label">Name</span>
                  <input v-model="draft.name" class="bk__ink" :class="{ 'bk__ink--bad': touched.name && nameError }" type="text" :maxlength="NAME_MAX" autocomplete="name" @blur="touched.name = true">
                  <span v-if="touched.name && nameError" class="bk__small bk__small--bad">{{ nameError }}</span>
                </label>
                <label class="bk__field">
                  <span class="bk__label">Note · <NumText :text="`${draft.note.length} / ${NOTE_MAX}`" /></span>
                  <textarea v-model="draft.note" class="bk__ink bk__ink--lined" :class="{ 'bk__ink--bad': noteError }" rows="3" :maxlength="NOTE_MAX" @blur="touched.note = true" />
                  <span v-if="noteError" class="bk__small bk__small--bad">{{ noteError }}</span>
                </label>
              </template>

              <template v-else-if="stepName === 'spot'">
                <h2 class="bk__h">{{ rightBuy.mode === 'gift' ? "The gift's spot" : 'Your spot' }}</h2>
                <p v-if="ask?.cancelled" class="bk__notice" role="status">Payment cancelled — the spot is free again.</p>
                <p v-else-if="joinId" class="bk__notice">Joining <b>{{ community?.name ?? 'a community' }}</b>. Free cells by its edge are marked on the wall.</p>
                <p v-else-if="nearFrame" class="bk__notice">Next to <b>{{ nearFrame.name }}</b><template v-if="nearFrame.number"> (#<NumText :text="nearFrame.number.toLocaleString('en-US')" />)</template>.</p>
                <div class="bk__rings">
                  <div class="bk__map" aria-hidden="true">
                    <div
                      v-for="(z, i) in [...zoneRows].reverse()"
                      :key="z.id"
                      class="bk__ring"
                      :class="{ 'bk__ring--on': z.on, 'bk__ring--shut': z.shut }"
                      :style="{ '--c': z.color, '--i': i }"
                      @click.self="pickRing(z.id, z.shut)"
                    />
                    <svg class="bk__map-heart" viewBox="0 0 8 8" shape-rendering="crispEdges"><path d="M1 1h2v1h2V1h2v3H6v1H5v1H3V5H2V4H1z" fill="#fff" /></svg>
                  </div>
                  <ul class="bk__zones" aria-label="Rings and prices">
                    <li v-for="z in zoneRows" :key="z.id">
                      <button type="button" class="bk__zone" :class="{ 'bk__zone--on': z.on }" :aria-pressed="z.on" :disabled="z.shut" @click="pickRing(z.id, z.shut)">
                        <i :style="{ background: z.color }" aria-hidden="true" />
                        <span>{{ z.name }}</span>
                        <b><NumText :text="z.price" /></b>
                      </button>
                    </li>
                  </ul>
                </div>
                <p class="bk__small" :class="{ 'bk__small--bad': !!problem || !!ringNote || (spotHint && !spot) }" role="status"><NumText :text="spotLine" /></p>
                <p v-if="joinLine" class="bk__small">{{ joinLine }}</p>
                <button type="button" class="bk__chip bk__chip--wide" @click="buy.fold()">
                  <UiIcon icon="map" :size="12" />
                  Pick the exact cell on the wall
                </button>
              </template>

              <template v-else>
                <h2 class="bk__h">{{ rightBuy.mode === 'gift' ? 'Pay for the gift' : 'Almost there' }}</h2>
                <dl class="bk__rows">
                  <div>
                    <dt>Spot</dt>
                    <dd>
                      <i v-if="zone" class="bk__dot" :style="{ background: zoneColor }" aria-hidden="true" />
                      <span v-if="spot">{{ zoneName }} · <NumText :text="`(${spot.x}, ${spot.y})`" /></span>
                      <span v-else>—</span>
                      <button type="button" class="bk__link" @click="toStep(spotStep)">Change</button>
                    </dd>
                  </div>
                  <div>
                    <dt>Price</dt>
                    <dd class="bk__price"><NumText :text="price !== null ? fmt(price) : '—'" /></dd>
                  </div>
                </dl>
                <p v-if="problem" class="bk__small bk__small--bad" role="alert"><NumText :text="problem" /></p>
                <p v-else-if="zoneNow" class="bk__small" :class="{ 'bk__small--hot': hot }"><NumText :text="nextStepText(zoneNow)" /><template v-if="zoneNow.nextPriceCents !== null"> · this price is yours if you pay now</template></p>
                <label class="bk__check">
                  <input v-model="human" type="checkbox">
                  <span>I'm a human</span>
                  <small>captcha</small>
                </label>
                <button type="button" class="bk__cta" :aria-disabled="!canPay || busy" @click="buy.pay()">
                  <NumText :text="busy ? 'Reserving…' : price !== null ? `Pay ${fmt(price)}` : 'Pay'" />
                </button>
                <p v-if="payError" class="bk__small bk__small--bad" role="alert">
                  {{ payError }}
                  <button v-if="lostSpot" type="button" class="bk__link" @click="toStep(spotStep)">Pick another spot</button>
                </p>
                <a v-if="heldCheckout" :href="heldCheckout" class="bk__chip bk__chip--wide">Go to my held spot</a>
                <p v-if="demoHeld" class="bk__small" role="status">Demo: couldn't place the frame there. Pick another spot.</p>
                <p v-else class="bk__small">We hold the spot for <NumText text="15" /> minutes<template v-if="rightBuy.mode === 'gift'">, then you get a gift link to send</template>.</p>
              </template>
            </div>

            <div class="bk__foot">
              <button type="button" class="bk__nav" :disabled="rightBuy.step === 0" @click="prev">← Back</button>
              <span class="bk__no">{{ rightBuy.step + 1 }} / {{ steps.length }}</span>
              <button type="button" class="bk__nav" :class="{ 'bk__nav--hide': rightBuy.step >= steps.length - 1 }" :disabled="rightBuy.step >= steps.length - 1" @click="next">Next →</button>
            </div>
          </template>
        </div>

        <canvas ref="flipEl" class="bk__art bk__art--flip" :width="geo.w" :height="geo.h" aria-hidden="true" />

        <button type="button" class="bk__close" :aria-label="closeWord" :title="`${closeWord} (Esc)`" @click="close()">
          <UiIcon icon="close" :size="24" />
        </button>
      </section>
    </div>

    <!-- Folded: the wall picks the cell, the ribbon says what is picked. -->
    <Transition name="bk-ribbon">
      <div v-if="placing" class="bk__ribbon" role="region" aria-label="Pick a cell on the wall">
        <span class="bk__ribbon-text" role="status">
          <NumText v-if="problem" :text="problem" />
          <NumText v-else-if="spot" :text="`Cell (${spot.x}, ${spot.y}) · ${zoneName}${price !== null ? ` · ${fmt(price)}` : ''}`" />
          <template v-else>Tap a free cell on the wall</template>
        </span>
        <span class="bk__ribbon-acts">
          <button type="button" class="bk__ribbon-go" :disabled="!spot || !!problem" @click="useSpot">Use this spot</button>
          <button type="button" class="bk__ribbon-back" @click="buy.unfold()">Back to the book</button>
        </span>
      </div>
    </Transition>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
/* Everything in the book is measured in art pixels: --p is one of them in
   CSS px (whole device pixels, canvas/book.ts bookLayout). */
.bk {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-sheet) + 1);
  pointer-events: none;
}
.bk__scrim {
  position: absolute;
  inset: 0;
  background: rgba(7, 5, 10, 0.64);
  pointer-events: auto;
  transition: opacity 0.24s var(--ease);
}
.bk__view {
  position: absolute;
  pointer-events: auto;
  transition: transform 0.32s cubic-bezier(0.3, 1.25, 0.4, 1), opacity 0.2s var(--ease);
}
.bk--page .bk__view { overflow: hidden; }
.bk__scene {
  --p: calc(var(--k) * 1px);
  position: absolute;
  top: 0;
  width: calc(296 * var(--p));
  height: calc((198 + var(--dh)) * var(--p));
  font-family: 'Pixelify Sans', var(--font);
  font-size: max(13px, calc(3.75 * var(--p)));
  color: #EDE3E5;
  outline: none;
}
.bk__art {
  position: absolute;
  left: calc(16 * var(--p));
  top: calc(13 * var(--p));
  width: calc(264 * var(--p));
  height: calc((182 + var(--dh)) * var(--p));
  image-rendering: pixelated;
  pointer-events: none;
}

/* Folded away while the wall picks a cell. */
.bk--folded .bk__scrim { opacity: 0; pointer-events: none; }
.bk--folded .bk__view { opacity: 0; transform: translateY(46%) scale(0.5); pointer-events: none; }

/* Opening and closing (the Transition in pages/index.vue). */
.bk-enter-from .bk__scrim, .bk-leave-to .bk__scrim { opacity: 0; }
.bk-enter-from .bk__view { opacity: 0; transform: translateY(36px) scale(0.94); }
.bk-leave-to .bk__view { opacity: 0; transform: translateY(24px) scale(0.97); }

/* The tabs over the top edge: Immortalize and Profile on the left page, Ranks
   on the right one, and by it somebody's profile while it is open. The open one is red and stands a pixel higher; the
   others are leather. */
.bk__tab {
  position: absolute;
  left: calc(50 * var(--p));
  top: calc(4 * var(--p));
  width: calc(44 * var(--p));
  height: calc(31 * var(--p));
  padding: 0;
  border: 0;
  background: #07050A;
  cursor: pointer;
  clip-path: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% 100%, 0 100%);
  transition: transform 0.16s steps(2, end);
}
.bk__tab--profile { left: calc(97 * var(--p)); width: calc(37 * var(--p)); }
.bk__tab--ranks { left: calc(166 * var(--p)); width: calc(33 * var(--p)); }
.bk__tab--guest { left: calc(202 * var(--p)); width: calc(48 * var(--p)); }
.bk__tab--on { top: calc(3 * var(--p)); }
.bk__tab:hover { transform: translateY(calc(-1 * var(--p))); }
.bk__tab:focus-visible { outline: none; transform: translateY(calc(-1 * var(--p))); }
.bk__tab-face {
  position: absolute;
  inset: var(--p) var(--p) 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  gap: calc(2 * var(--p));
  padding-top: calc(3.5 * var(--p));
  font-size: max(13px, calc(4 * var(--p)));
  font-weight: 600;
  color: #C9BABE;
  background: linear-gradient(180deg, #4E363F 0 var(--p), #33232A var(--p));
  clip-path: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% 100%, 0 100%);
}
.bk__tab:hover .bk__tab-face { color: #EDE3E5; }
.bk__tab--on .bk__tab-face { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; background: linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p)); }
.bk__tab-icon { flex: none; width: calc(4 * var(--p)); height: calc(4 * var(--p)); min-width: 14px; min-height: 14px; margin-top: calc(0.5 * var(--p)); }
.bk__tab-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bk__tab--guest .bk__tab-face { padding-inline: calc(2 * var(--p)); font-family: var(--font); font-size: max(12px, calc(3.5 * var(--p))); }
.bk__tab--on .bk__tab-icon { filter: drop-shadow(0 2px 0 #8E1F1A); }

/* The bookmarks under the pages, sticking out on the right: For me and Gift,
   the profile's five (a locked one dark, with a lock), the ranks' three or
   somebody's profile's. */
.bk__mark {
  position: absolute;
  left: calc(254 * var(--p));
  top: calc(57 * var(--p));
  width: calc(32 * var(--p));
  height: calc(18 * var(--p));
  padding: 0;
  border: 0;
  background: #07050A;
  cursor: pointer;
  clip-path: polygon(0 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - 2 * var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) calc(100% - var(--p)), calc(100% - 2 * var(--p)) 100%, 0 100%);
  transition: transform 0.16s steps(2, end), translate 0.16s steps(2, end);
}
.bk__mark--gift { top: calc(79 * var(--p)); }
.bk__mark--on { transform: translateX(calc(2 * var(--p))); }
.bk__mark:hover, .bk__mark:focus-visible { translate: var(--p) 0; outline: none; }
.bk__mark-face {
  position: absolute;
  inset: var(--p) var(--p) var(--p) 0;
  background: linear-gradient(180deg, #4E363F 0 var(--p), #33232A var(--p) calc(100% - var(--p)), #22161B calc(100% - var(--p)));
  clip-path: polygon(0 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% calc(100% - var(--p)), calc(100% - var(--p)) calc(100% - var(--p)), calc(100% - var(--p)) 100%, 0 100%);
}
.bk__mark--on .bk__mark-face { background: linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p) calc(100% - var(--p)), #8E1F1A calc(100% - var(--p))); }
.bk__mark-label {
  position: absolute;
  inset: 0 calc(2 * var(--p)) 0 calc(18 * var(--p));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--p);
  color: #C9BABE;
  font-size: max(11px, calc(3 * var(--p)));
  font-weight: 600;
  line-height: 1;
}
.bk__mark-label svg { width: calc(6 * var(--p)); height: calc(6 * var(--p)); }
.bk__mark--on .bk__mark-label { color: #FFFFFF; }
.bk--spread .bk__mark { width: calc(36 * var(--p)); }
/* Room for "Communities", whose letters stop shrinking at 11 px. */
.bk--spread .bk__mark--wide { width: max(calc(43 * var(--p)), calc(20 * var(--p) + 72px)); }
.bk__mark--lock { cursor: default; }
.bk__mark--lock:hover { translate: none; }
.bk__mark--lock .bk__mark-face { background: linear-gradient(180deg, #33232A 0 var(--p), #22161B var(--p) calc(100% - var(--p)), #170E12 calc(100% - var(--p))); }
.bk__mark--lock .bk__mark-label { color: #6E5A64; }

/* The pages' text boxes. */
.bk__page {
  position: absolute;
  top: calc(37 * var(--p));
  width: calc(89 * var(--p));
  height: calc((108 + var(--dh)) * var(--p));
  display: flex;
  flex-direction: column;
  gap: calc(3 * var(--p));
}
.bk__page--left { left: calc(45 * var(--p)); }
.bk__page--right { left: calc(161 * var(--p)); }
.bk__art--flip { z-index: 1; }

.bk__frame { padding: var(--p); background: #07050A; }
.bk__frame-in {
  padding: var(--p);
  border: var(--p) solid;
  border-color: #5E424B #22161B #22161B #5E424B;
  background: #3A2830;
}
.bk__pic {
  width: calc(36 * var(--p));
  height: calc(36 * var(--p));
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #07050A;
  overflow: hidden;
  font-family: var(--font-pixel);
  font-weight: 900;
  font-size: calc(14 * var(--p));
  color: #FFFFFF;
}
.bk__pic img { width: 100%; height: 100%; object-fit: cover; display: block; }

.bk__giftbox { width: calc(40 * var(--p)); height: calc(40 * var(--p)); animation: bk-pop 0.5s ease-out both; }


.bk__photo { display: flex; align-items: center; gap: calc(3 * var(--p)); }
.bk__thumb {
  flex: none;
  width: calc(12 * var(--p));
  height: calc(12 * var(--p));
  min-width: 40px;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #07050A;
  overflow: hidden;
  font-family: var(--font-pixel);
  font-weight: 900;
  font-size: max(14px, calc(4.5 * var(--p)));
  color: #FFFFFF;
}
.bk__thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.bk__photo-side { display: flex; flex-direction: column; align-items: flex-start; gap: var(--p); min-width: 0; }

#bk-photo:focus-visible + .bk__chip { outline: 2px solid #EE6A55; outline-offset: 2px; }

/* Rings: nested squares and their prices. */
.bk__rings { display: flex; align-items: center; gap: calc(4 * var(--p)); }
.bk__map {
  position: relative;
  flex: none;
  width: calc(30 * var(--p));
  height: calc(30 * var(--p));
}
.bk__ring {
  position: absolute;
  inset: calc(var(--i) * 3.75 * var(--p));
  border: 2px solid #07050A;
  background: var(--c);
  cursor: pointer;
}
.bk__ring--shut { cursor: default; background: color-mix(in srgb, var(--c) 35%, #1B1116); }
.bk__ring--shut::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, rgba(7, 5, 10, 0.55) 0 2px, transparent 2px 6px); }
.bk__ring--on { outline: 2px solid #FFFFFF; outline-offset: -5px; z-index: 1; }
.bk__map-heart { position: absolute; left: 50%; top: 50%; width: calc(4 * var(--p)); height: calc(4 * var(--p)); transform: translate(-50%, -50%); pointer-events: none; z-index: 2; }
.bk__zones { flex: 1; min-width: 0; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.bk__zone {
  display: flex;
  align-items: center;
  gap: calc(2 * var(--p));
  width: 100%;
  min-height: max(28px, calc(8.5 * var(--p)));
  padding: 0 calc(2 * var(--p));
  border: 2px solid transparent;
  font: inherit;
  font-size: max(13px, calc(3.5 * var(--p)));
  color: #EDE3E5;
  background: transparent;
  cursor: pointer;
}
.bk__zone i { flex: none; width: calc(2.5 * var(--p)); height: calc(2.5 * var(--p)); min-width: 8px; min-height: 8px; border: 2px solid #07050A; }
.bk__zone span { flex: 1; text-align: left; }
.bk__zone b { font-weight: 600; }
.bk__zone:hover:not(:disabled) { background: #22161B; }
.bk__zone--on { background: #2C1D24; border-color: #CF312A; }
.bk__zone:disabled { opacity: 0.45; cursor: default; }
.bk__zone:focus-visible { outline: 2px solid #EE6A55; outline-offset: 1px; }

/* Pay: the captcha. */

.bk__check { display: flex; align-items: center; gap: calc(2.5 * var(--p)); cursor: pointer; }
.bk__check input { width: 20px; height: 20px; margin: 0; accent-color: #CF312A; }
.bk__check small { margin-left: auto; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #8A7A7F; }

/* Close: above the right page's corner. */
.bk__close {
  position: absolute;
  left: calc(272 * var(--p));
  top: calc(14 * var(--p));
  width: max(36px, calc(11 * var(--p)));
  height: max(36px, calc(11 * var(--p)));
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: #C9BABE;
  background: #2C1D24;
  clip-path: var(--px-small);
  cursor: pointer;
}
.bk__close:hover { color: #FFFFFF; background: #3A2830; }
.bk__close:focus-visible { outline: none; color: #FFFFFF; background: #CF312A; }

/* Phones: one page; the tabs move over it, the bookmarks keep their icons. */
.bk--page .bk__tab { left: calc(155 * var(--p)); width: calc(43 * var(--p)); }
.bk--page .bk__tab--profile { left: calc(200 * var(--p)); width: calc(31 * var(--p)); }
.bk--page .bk__tab--ranks { left: calc(233 * var(--p)); width: calc(29 * var(--p)); }
/* No room for a fourth: somebody's profile takes the place of the last two. */
.bk--page .bk__tab--guest { left: calc(200 * var(--p)); width: calc(62 * var(--p)); }
.bk--page.bk--guest .bk__tab--profile, .bk--page.bk--guest .bk__tab--ranks { display: none; }
.bk--page .bk__mark-text { display: none; }
.bk--page .bk__close { left: calc(266 * var(--p)); top: calc(6 * var(--p)); }

/* The ribbon while the wall picks: red, with notched ends. */
.bk__ribbon {
  position: absolute;
  left: 50%;
  bottom: max(20px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  max-width: calc(100% - 24px);
  padding: 12px 36px 14px;
  font-family: 'Pixelify Sans', var(--font);
  font-size: 15px;
  color: #FFFFFF;
  text-shadow: 0 2px 0 #8E1F1A;
  background: #07050A;
  clip-path: polygon(0 0, 100% 0, calc(100% - 18px) 50%, 100% 100%, 0 100%, 18px 50%);
  pointer-events: auto;
  isolation: isolate;
}
.bk__ribbon::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(180deg, #E8564A 0 5px, #CF312A 5px calc(100% - 7px), #8E1F1A calc(100% - 7px));
  clip-path: polygon(3px 3px, calc(100% - 3px) 3px, calc(100% - 21px) 50%, calc(100% - 3px) calc(100% - 3px), 3px calc(100% - 3px), 21px 50%);
}
.bk__ribbon-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bk__ribbon-text b { font-weight: 600; }
.bk__ribbon-acts { display: flex; align-items: center; gap: 12px; flex: none; }
.bk__ribbon-go {
  min-height: 36px;
  padding: 0 14px;
  border: 2px solid #07050A;
  font: inherit;
  font-weight: 600;
  color: #EDE3E5;
  text-shadow: none;
  background: linear-gradient(180deg, #4A333B 0 2px, #2C1D24 2px calc(100% - 4px), #170E12 calc(100% - 4px));
  cursor: pointer;
}
.bk__ribbon-go:disabled { opacity: 0.5; cursor: default; }
.bk__ribbon-go:not(:disabled):hover { filter: brightness(1.25); }
.bk__ribbon-back {
  padding: 0;
  border: 0;
  font: inherit;
  color: #FFFFFF;
  text-decoration: underline;
  text-underline-offset: 3px;
  background: none;
  cursor: pointer;
}
.bk-ribbon-enter-active, .bk-ribbon-leave-active { transition: transform 0.26s var(--ease), opacity 0.2s var(--ease); }
.bk-ribbon-enter-from, .bk-ribbon-leave-to { opacity: 0; transform: translate(-50%, 120%); }
/* Narrow phones: three tabs fit without their icons. */
@media (max-width: 374px) {
  .bk--page .bk__tab-icon { display: none; }
}
@media (max-width: 759px) {
  .bk__ribbon {
    left: 12px;
    right: 12px;
    max-width: none;
    transform: none;
    flex-direction: column;
    gap: 8px;
    padding: 12px 28px 14px;
  }
  .bk__ribbon-text { white-space: normal; text-align: center; }
  .bk-ribbon-enter-from, .bk-ribbon-leave-to { transform: translateY(120%); }
}

@keyframes bk-pop { 0% { transform: scale(0.6); } 60% { transform: scale(1.1); } 100% { transform: scale(1); } }

/* Effects off or less motion asked for: nothing slides, pops or lifts. */
:global(.rm-calm) .bk__scrim, :global(.rm-calm) .bk__view, :global(.rm-calm) .bk__tab, :global(.rm-calm) .bk__mark,
:global(.rm-calm) .bk-ribbon-enter-active, :global(.rm-calm) .bk-ribbon-leave-active { transition: none; }
:global(.rm-calm) .bk__giftbox { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .bk__scrim, .bk__view, .bk__tab, .bk__mark, .bk-ribbon-enter-active, .bk-ribbon-leave-active { transition: none; }
  .bk__giftbox { animation: none; }
}
</style>
