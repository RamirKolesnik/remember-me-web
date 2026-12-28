<script setup lang="ts">
import { bookGeo, bookLayout, paintFlip, paintPages, paintUnder, SCENE, TURN_MS, turnAngle, type BookLayout } from '~/canvas/book'
import { GUEST_MARKS, leafTurn, markOpen, PROFILE_MARKS, shownPage, type BookLeaf, type ProfileMark } from '~/shared/profileBook'
import { RANK_PAGES, type RankLight, type RankPage } from '~/shared/ranks'
import type { BookIconName } from '~/components/BookIcon.vue'

// The book over the wall (21.12.2026), with two tabs. Profile (25.12.2026,
// "the charter and its seals") has six bookmarks: Overview, Seals, Frames,
// Communities (27.12.2026; a bead on it while a group waits for its name),
// Gifts, Key (components/Profile*.vue); a key with no frame yet sees only
// Overview, one that only gave gifts its Gifts and Key too. Ranks (26.12.2026,
// "the ledger") has three, open to everyone: Countries, Communities, Buyers
// (components/Rank*.vue). Somebody else's profile (26.12.2026, "the guest
// book") opens as a third tab with their handle, to read only: Overview,
// Seals, Frames (components/Guest*.vue); opened from the ranks or the
// visitor's own profile, closing it turns back to them. The purchase was its
// first tab until 27.12.2026: it is a scroll of its own now (PurchaseScroll.vue).
// Pages turn over (canvas/book.ts); with Effects off or reduced motion they
// simply change. The book follows the address (?profile=…, useProfileBook;
// ?ranks=…, useRanks; ?who=…, useGuestBook); it only shows it. `light`: a
// country or a community picked on the ranks, to show on the wall once the
// book is closed.
const emit = defineEmits<{ light: [l: RankLight] }>()
const me = useMe()
const profile = useProfileBook()
const { page: asked } = profile
const ranks = useRanks()
const { page: askedRank } = ranks
const guest = useGuestBook()
const { asked: askedGuest, handle: guestHandle } = guest
/**
 * Where the address wants the book: at a page of the profile (one still
 * locked shows Overview, until the profile has loaded), of the ranks or of
 * somebody's profile (Overview until it has loaded). While the book closes
 * the address wants nothing, and it stays where it was.
 */
const leaf = computed<BookLeaf>((old) => {
  if (asked.value) return { tab: 'profile', page: shownPage(asked.value, me.has.value) }
  if (askedRank.value) return { tab: 'ranks', page: askedRank.value }
  if (askedGuest.value) return { tab: 'guest', page: guest.status.value === 'ready' ? askedGuest.value.page : 'overview' }
  return old ?? { tab: 'profile', page: 'overview' }
})
const tab = computed(() => leaf.value.tab)

// ---- size: whole device pixels per art pixel; phones see one tall page ----
const layout = ref<BookLayout>({ kind: 'spread', k: 4, dh: 0 })
const vp = ref({ w: 1280, h: 800, dpr: 1 })
function measure() {
  vp.value = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 }
  layout.value = bookLayout(vp.value.w, vp.value.h, vp.value.dpr)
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
// (blank until it is on the screen: a server's picture of the page cannot know
// what this browser will fill them with)
const at = ref<BookLeaf>(leaf.value)
const right = ref<BookLeaf | null>(null)
const left = ref<BookLeaf | null>(null)
const turning = ref(false)
let raf = 0
let queued: BookLeaf | null = null

/**
 * Turns to a page. Forward, the new right page shows under the sheet as it
 * lifts and the left one changes when it lands; back, the other way round.
 * The profile's pages come first, then the ranks', as the tabs sit.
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
  if (!ctx || isCalm()) {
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

/** The page somebody's profile was opened from inside the book: closing it goes back there. */
const back = ref<BookLeaf | null>(null)
watch(leaf, (to, from) => {
  if (to.tab !== 'guest') back.value = null
  else if (from.tab !== 'guest') back.value = from
  turnTo(to)
})
watch(() => askedGuest.value?.handle, (h) => { if (h) void guest.open(h) }, { immediate: true })
// The profile is loaded afresh whenever its tab opens, and for the ranks (the
// visitor's own lines).
watch(tab, (t) => { void me.load(t !== 'guest') }, { immediate: true })

// ---- the tabs and the bookmarks ----
function onProfileTab() {
  if (asked.value !== 'overview') profile.go('overview')
}
function onRanksTab() {
  if (tab.value !== 'ranks') ranks.go('countries')
}
const RANK_MARKS: Record<RankPage, { label: string; icon: BookIconName; top: number }> = {
  countries: { label: 'Countries', icon: 'globe', top: 37 },
  communities: { label: 'Communities', icon: 'people', top: 57 },
  buyers: { label: 'Buyers', icon: 'crown', top: 77 },
}
const MARKS: Record<ProfileMark, { label: string; icon: BookIconName; top: number }> = {
  overview: { label: 'Overview', icon: 'bust', top: 37 },
  medals: { label: 'Seals', icon: 'medal', top: 57 },
  frames: { label: 'Frames', icon: 'frame', top: 77 },
  communities: { label: 'Communities', icon: 'people', top: 97 },
  gifts: { label: 'Gifts', icon: 'gift', top: 117 },
  key: { label: 'Key', icon: 'key', top: 137 },
}

/** The open tab's bookmarks. */
const marks = computed(() => {
  const page = leaf.value.page
  if (tab.value === 'ranks') return RANK_PAGES.map((id) => ({ id, ...RANK_MARKS[id], on: page === id, locked: false, why: '', bead: false, go: () => ranks.go(id) }))
  if (tab.value === 'guest') {
    const shut = guest.status.value !== 'ready'
    return GUEST_MARKS.map((id) => ({ id, ...MARKS[id], on: page === id, locked: shut && id !== 'overview', why: '', bead: false, go: () => guest.go(id) }))
  }
  return PROFILE_MARKS.map((id) => ({
    id,
    ...MARKS[id],
    bead: id === 'communities' && me.toName.value.length > 0,
    on: page === id || (id === 'overview' && page === 'edit'),
    locked: !markOpen(id, me.has.value),
    why: 'after your first frame',
    go: () => profile.go(id),
  }))
})
function onMark(m: { locked: boolean; go: () => void }) {
  if (!m.locked) m.go()
}

// ---- closing, keys, opening ----
/** Closes the book; somebody's profile opened from its own pages turns back to them instead. */
function close() {
  const b = tab.value === 'guest' ? back.value : null
  if (b?.tab === 'ranks') ranks.go(b.page)
  else if (b?.tab === 'profile') profile.go(b.page)
  else profile.close()
}
const closeWord = computed(() => (back.value?.tab === 'ranks' ? 'Back to the ranks' : back.value?.tab === 'profile' ? 'Back to your profile' : 'Close the book'))
const label = computed(() => {
  if (tab.value === 'ranks') return 'The ranks of the wall'
  return tab.value === 'guest' ? `The profile of @${guestHandle.value}` : 'Your profile'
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
  close()
}
onMounted(() => {
  right.value = left.value = at.value
  measure()
  nextTick(() => {
    paintArt()
    sceneEl.value?.focus({ preventScroll: true })
  })
  window.addEventListener('resize', measure)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  Object.assign(ranks.scroll, { countries: 0, communities: 0, buyers: 0 })
  window.removeEventListener('resize', measure)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div class="bk" :class="[`bk--${layout.kind}`, { 'bk--guest': tab === 'guest' }]">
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

        <button type="button" class="bk__tab" :class="{ 'bk__tab--on': tab === 'profile' }" :aria-pressed="tab === 'profile'" @click="onProfileTab">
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

        <button
          v-for="m in marks"
          :key="m.id"
          type="button"
          class="bk__mark"
          :class="{ 'bk__mark--on': m.on, 'bk__mark--lock': m.locked, 'bk__mark--wide': tab !== 'guest' }"
          :style="{ top: `calc(${m.top} * var(--p))` }"
          :aria-pressed="m.on"
          :aria-disabled="m.locked || undefined"
          :aria-label="m.bead ? `${m.label}: one waits for its name` : m.label"
          :title="m.locked && m.why ? `${m.label}: ${m.why}` : undefined"
          @click="onMark(m)"
        >
          <span class="bk__mark-face" aria-hidden="true" />
          <span class="bk__mark-label" aria-hidden="true">
            <BookIcon :icon="m.locked ? 'lock' : m.icon" />
            <span class="bk__mark-text">{{ m.label }}</span>
          </span>
          <span v-if="m.bead && !m.on" class="bk__mark-bead" aria-hidden="true" />
        </button>

        <canvas ref="pagesEl" class="bk__art" :width="geo.w" :height="geo.h" aria-hidden="true" />

        <!-- The left page. -->
        <div v-if="layout.kind === 'spread'" class="bk__page bk__page--left" :inert="turning || undefined">
          <ProfileLeaf v-if="left?.tab === 'profile'" :page="left.page" side="left" @light="emit('light', $event)" />
          <RankLeaf v-else-if="left?.tab === 'ranks'" :page="left.page" side="left" @light="emit('light', $event)" />
          <GuestLeaf v-else-if="left" :page="left.page" side="left" />
        </div>

        <!-- The right page (a phone's one page). -->
        <div class="bk__page bk__page--right" :inert="turning || undefined">
          <ProfileLeaf v-if="right?.tab === 'profile'" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" @light="emit('light', $event)" />
          <RankLeaf v-else-if="right?.tab === 'ranks'" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" @light="emit('light', $event)" />
          <GuestLeaf v-else-if="right" :page="right.page" :side="layout.kind === 'page' ? 'phone' : 'right'" />
        </div>

        <canvas ref="flipEl" class="bk__art bk__art--flip" :width="geo.w" :height="geo.h" aria-hidden="true" />

        <button type="button" class="bk__close" :aria-label="closeWord" :title="`${closeWord} (Esc)`" @click="close()">
          <UiIcon icon="close" :size="24" />
        </button>
      </section>
    </div>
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
  /* The pixel font's "fi" looks like an A: "Arst", "proAle". */
  font-variant-ligatures: none;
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

/* Opening and closing (the Transition in pages/index.vue). */
.bk-enter-from .bk__scrim, .bk-leave-to .bk__scrim { opacity: 0; }
.bk-enter-from .bk__view { opacity: 0; transform: translateY(36px) scale(0.94); }
.bk-leave-to .bk__view { opacity: 0; transform: translateY(24px) scale(0.97); }

/* The tabs over the top edge: Profile on the left page, Ranks on the right one,
   and by it somebody's profile while it is open. The open one is red and stands
   a pixel higher; the others are leather. */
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

/* The bookmarks under the pages, sticking out on the right: the profile's six
   (a locked one dark, with a lock), the ranks' three or somebody's profile's. */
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
.bk__mark-bead { position: absolute; right: calc(3 * var(--p)); top: calc(3 * var(--p)); width: calc(2 * var(--p)); height: calc(2 * var(--p)); min-width: 7px; min-height: 7px; background: #FF3B52; }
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
.bk--page .bk__tab { left: calc(155 * var(--p)); width: calc(46 * var(--p)); }
.bk--page .bk__tab--ranks { left: calc(204 * var(--p)); width: calc(42 * var(--p)); }
/* No room for a third: somebody's profile takes their place. */
.bk--page .bk__tab--guest { left: calc(155 * var(--p)); width: calc(80 * var(--p)); }
.bk--page.bk--guest .bk__tab:not(.bk__tab--guest) { display: none; }
.bk--page .bk__mark-text { display: none; }
.bk--page .bk__close { left: calc(266 * var(--p)); top: calc(6 * var(--p)); }

/* Effects off or less motion asked for: nothing slides, pops or lifts. */
:global(.rm-calm) .bk__scrim, :global(.rm-calm) .bk__view, :global(.rm-calm) .bk__tab, :global(.rm-calm) .bk__mark { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .bk__scrim, .bk__view, .bk__tab, .bk__mark { transition: none; }
}
</style>
