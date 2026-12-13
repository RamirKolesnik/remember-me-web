<script setup lang="ts">
// The top communities, most members first: the Communities tab of the wall
// panel. Laid out like the Countries tab (a pixel total over a divider, then
// the top 5 rows). Picking one lights its whole outline on the wall in
// yellow, like a country; picking it again (or Hide) turns it off. `active`
// is the one lit now, `yours` the ones the visitor heads, biggest first.
// The plaque shows the lit community, else the biggest one the visitor
// heads, else how to start one.
import { COMMUNITY_THRESHOLD, searchCommunities } from '~/shared/community'
import { ordinal } from '~/shared/countries'
import type { CommunityTopRow } from '~/composables/useCommunities'

const props = withDefaults(defineProps<{ active?: number | null; yours?: number[] }>(), { active: null, yours: () => [] })
const emit = defineEmits<{ filter: [id: number | null] }>()

const { top, info, search } = useCommunities()
/** A row of the top or the plaque: on, or off when already lit. */
const toggle = (id: number) => emit('filter', props.active === id ? null : id)

// The plaque: from the top when the community is in it, else from its plate.
type Plaque = { id: number; name: string; members: number; place: number; of: number; photoUrl: string | null; headName: string }
const shown = computed(() => props.active ?? props.yours[0] ?? null)
const isYours = computed(() => !!shown.value && props.yours.includes(shown.value))
const plate = ref<Plaque | null>(null)
watch(shown, async (id) => {
  if (!id || top.value?.communities.some((c) => c.id === id)) return
  const c = await info(id)
  if (c && shown.value === id) {
    plate.value = { id, name: c.name, members: c.members, place: c.place, of: c.of, photoUrl: c.head.photoUrl, headName: c.head.name }
  }
}, { immediate: true })
const plaque = computed<Plaque | null>(() => {
  const id = shown.value
  if (!id) return null
  const row = top.value?.communities.find((c) => c.id === id)
  if (row) return { id, name: row.name, members: row.members, place: row.place, of: top.value!.total, photoUrl: row.head.photoUrl, headName: row.head.name }
  return plate.value?.id === id ? plate.value : null
})
const SHORT = 5
const LONG = 10
const all = ref(false)
const rows = computed(() => (top.value?.communities ?? []).slice(0, all.value ? LONG : SHORT))
// Under the list, like the countries' "+N more": the communities not shown and
// their people (from the frames on the loaded wall, as the top doesn't carry them).
const { frames } = useWall()
const rest = computed(() => {
  const more = (top.value?.total ?? 0) - rows.value.length
  if (more <= 0) return null
  const shownIds = new Set(rows.value.map((c) => c.id))
  let people = 0
  for (const f of frames.value) if (f.community && !shownIds.has(f.community)) people++
  return { communities: more, people }
})
const fmt = (n: number) => n.toLocaleString('en-US')
// The bar is relative to the leader, so the top row is always full.
const shareOf = (members: number) => {
  const lead = top.value?.communities[0]?.members ?? 0
  return lead > 0 ? members / lead : 0
}
const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'

// Search: type a name, pick it, it lights up and shows in the plaque. Like the
// countries' search, but over every community on the wall (GET
// /communities?q, a moment after the last key). Until the answer comes, the
// top the site has is searched at once.
const query = ref('')
const cursor = ref(0)
const input = ref<HTMLInputElement | null>(null)
const found = ref<{ q: string; rows: CommunityTopRow[] } | null>(null)
const hits = computed(() => {
  const q = query.value.trim()
  if (found.value && found.value.q === q) return found.value.rows
  return searchCommunities(top.value?.communities ?? [], q, 5)
})
const searching = computed(() => !!query.value.trim() && found.value?.q !== query.value.trim())
let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(query, (text) => {
  cursor.value = 0
  if (searchTimer) clearTimeout(searchTimer)
  const q = text.trim()
  if (!q) { found.value = null; return }
  searchTimer = setTimeout(async () => {
    const rows = await search(q, 5)
    // Only the answer to what is typed now; a failed search keeps the top's.
    if (query.value.trim() === q) found.value = { q, rows: rows ?? searchCommunities(top.value?.communities ?? [], q, 5) }
  }, 200)
})
onBeforeUnmount(() => { if (searchTimer) clearTimeout(searchTimer) })
function pick(id: number) {
  query.value = ''
  input.value?.blur()
  if (props.active !== id) emit('filter', id)
}
function onKey(e: KeyboardEvent) {
  const n = hits.value.length
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); cursor.value = (cursor.value + 1) % n }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); cursor.value = (cursor.value - 1 + n) % n }
  else if (e.key === 'Enter' && n) { e.preventDefault(); pick(hits.value[cursor.value]!.id) }
  else if (e.key === 'Escape') { e.stopPropagation(); if (query.value) query.value = ''; else input.value?.blur() }
}
</script>

<template>
  <div class="cm">
    <p v-if="!top" class="cm__empty">Counting…</p>
    <p v-else-if="!top.total" class="cm__empty">
      No communities yet. When more than {{ COMMUNITY_THRESHOLD }} people settle round one frame with “Claim a spot nearby”, its owner can name it.
    </p>
    <template v-else>
      <p class="cm__sum">
        <UiIcon icon="people" :size="24" class="cm__sum-icon" />
        <span>
          <b class="cm__sum-n">{{ fmt(top.total) }}</b> {{ top.total === 1 ? 'community' : 'communities' }} on the wall
        </span>
      </p>

      <div class="cm__search" role="combobox" :aria-expanded="!!query && hits.length > 0" aria-haspopup="listbox" aria-owns="communities-hits">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input
          ref="input"
          v-model="query"
          type="search"
          class="cm__input"
          placeholder="Find a community"
          aria-label="Find a community"
          aria-autocomplete="list"
          aria-controls="communities-hits"
          :aria-activedescendant="query && hits.length ? `cm-hit-${hits[cursor]!.id}` : undefined"
          autocomplete="off"
          spellcheck="false"
          @keydown="onKey"
        >
        <button v-if="query" type="button" class="cm__x" aria-label="Clear search" @click="query = ''; input?.focus()">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <template v-if="query">
        <ul v-if="hits.length" id="communities-hits" class="cm__hits" role="listbox" aria-label="Communities found">
          <li
            v-for="(c, i) in hits"
            :id="`cm-hit-${c.id}`"
            :key="c.id"
            role="option"
            :aria-selected="i === cursor"
            class="cm__hit"
            :class="{ 'cm__hit--active': i === cursor }"
            @mousedown.prevent="pick(c.id)"
            @mouseenter="cursor = i"
          >
            <span class="cm__pic">
              <img v-if="c.head.photoUrl" :src="c.head.photoUrl" alt="">
              <template v-else>{{ initials(c.head.name) }}</template>
            </span>
            <span class="cm__name">{{ c.name }}</span>
            <span class="cm__hitmeta">
              {{ ordinal(c.place) }}
              <b class="cm__n">{{ fmt(c.members) }}</b>
            </span>
            <PixelBar :segments="1" class="cm__bar cm__bar--hit" :share="shareOf(c.members)" aria-hidden="true" />
          </li>
        </ul>
        <p v-else-if="searching" class="cm__empty">Searching…</p>
        <p v-else class="cm__empty">No community called “{{ query.trim() }}”.</p>
      </template>

      <div v-else-if="plaque" class="cm__me" :class="{ 'cm__me--lit': active === plaque.id }" role="status">
        <span class="cm__pic cm__pic--big">
          <img v-if="plaque.photoUrl" :src="plaque.photoUrl" alt="">
          <template v-else>{{ initials(plaque.headName) }}</template>
        </span>
        <span class="cm__me-text">
          <span class="cm__me-label">{{ isYours ? 'Your community' : plaque.name }}</span>
          <b class="cm__me-main">{{ isYours ? `${plaque.name} is ${ordinal(plaque.place)}` : `${ordinal(plaque.place)} of ${fmt(plaque.of)}` }}</b>
          <span class="cm__me-sub">{{ fmt(plaque.members) }} {{ plaque.members === 1 ? 'member' : 'members' }}</span>
        </span>
        <button
          type="button"
          class="cm__show"
          :class="{ 'cm__show--on': active === plaque.id }"
          :aria-pressed="active === plaque.id"
          :title="active === plaque.id ? 'Lit on the wall. Click to clear' : 'Light up on the wall'"
          @click="toggle(plaque.id)"
        >
          <UiIcon :icon="active === plaque.id ? 'eye-off' : 'eye'" :size="12" />
          {{ active === plaque.id ? 'Hide' : 'Show' }}
        </button>
      </div>
      <div v-else-if="!shown" class="cm__me cm__me--none" role="status">
        <span class="cm__pic cm__pic--big cm__pic--none"><UiIcon icon="people" :size="12" /></span>
        <span class="cm__me-text">
          <span class="cm__me-label">Your community</span>
          <b class="cm__me-main">You don't head a community yet</b>
          <!-- TODO: lead to the page on how to start a community once it exists. -->
          <button type="button" class="cm__me-cta">How to start one →</button>
        </span>
      </div>

      <ol v-show="!query" class="cm__list">
        <li v-for="(c, i) in rows" :key="c.id">
          <button
            type="button"
            class="cm__row"
            :class="{ 'cm__row--me': yours.includes(c.id), 'cm__row--lit': c.id === active }"
            :aria-pressed="c.id === active"
            :title="`${c.name}: ${fmt(c.members)} ${c.members === 1 ? 'member' : 'members'}. ${c.id === active ? 'Click to clear' : 'Click to light it up'}`"
            @click="toggle(c.id)"
          >
            <span class="cm__rank">{{ c.place }}</span>
            <span class="cm__pic">
              <img v-if="c.head.photoUrl" :src="c.head.photoUrl" alt="">
              <template v-else>{{ initials(c.head.name) }}</template>
            </span>
            <span class="cm__name">{{ c.name }}</span>
            <b class="cm__n">{{ fmt(c.members) }}</b>
            <PixelBar :segments="1" class="cm__bar" :class="{ 'cm__bar--lead': i === 0 }" :share="shareOf(c.members)" aria-hidden="true" />
          </button>
        </li>
      </ol>
      <template v-if="top.communities.length > SHORT && !query">
        <p v-if="rest" class="cm__rest">
          <span>+{{ fmt(rest.communities) }} more {{ rest.communities === 1 ? 'community' : 'communities' }}</span>
          <b>{{ fmt(rest.people) }} {{ rest.people === 1 ? 'person' : 'people' }}</b>
        </p>
        <hr v-else class="cm__rule">
        <button type="button" class="cm__more" :aria-expanded="all" @click="all = !all">
          {{ all ? 'Show less' : 'Show more' }}
        </button>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* Mirrors the Countries tab (WallCountries.vue: .cty__sum, .cty__row). */
.cm { display: flex; flex-direction: column; gap: 8px; }
.cm__empty { margin: 0; font-size: 11px; color: var(--muted); line-height: 1.45; }
/* "12 communities on the wall": a pixel number in red and a divider under it,
   like the heart's pace on Live and the total on Countries. */
.cm__sum {
  display: flex; align-items: center; gap: 8px; margin: 0 6px 4px; padding: 10px 4px;
  border-bottom: 2px solid var(--line);
  font-size: 12px; color: var(--muted); line-height: 1.2;
}
.cm__sum-icon { flex: none; color: var(--accent); }
.cm__sum-n { font-family: var(--font-pixel); font-weight: 900; font-size: 18px; line-height: 1; letter-spacing: 0.02em; color: var(--accent); font-variant-numeric: tabular-nums; }
/* Only as wide as the panel lets it: its body is 2px padded and clips the
   sides, so a wider row would lose its pixel corners. */
.cm__list { margin: 0 -2px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.cm__row {
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 0; clip-path: var(--px-soft);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, box-shadow 0.15s;
  display: grid;
  grid-template-columns: 18px 18px 1fr auto;
  grid-template-rows: auto 6px;
  align-items: center;
  column-gap: 6px;
  row-gap: 4px;
}
.cm__row:hover, .cm__row:focus-visible { background: var(--line-soft); outline: none; }
/* Lit on the wall: red, the site's "on" state, like a lit country. */
.cm__row--lit, .cm__row--lit:hover { background: var(--accent-soft); --ring: rgba(207, 49, 42, 0.28); }
.cm__row--lit .cm__name { color: var(--ink); font-weight: 600; }
.cm__row--lit .cm__rank { color: var(--accent-ink); }
.cm__row--lit .cm__bar { --bar-fill: var(--accent-ink); }
.cm__rank { grid-row: 1 / 3; line-height: 1; font-family: var(--font-pixel); font-weight: 800; font-size: 15px; color: var(--muted); text-align: left; font-variant-numeric: tabular-nums; }
/* The head frame's photo, in the flag's place. */
.cm__pic {
  grid-row: 1 / 3;
  width: 18px;
  height: 18px;
  border-radius: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--line-soft);
  color: var(--ink-2);
  font-size: 8px;
  font-weight: 700;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.12);
}
.cm__pic img { width: 100%; height: 100%; object-fit: cover; }
.cm__name { font-size: 12px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cm__n { font-family: var(--font-pixel); font-size: 15px; font-weight: 800; letter-spacing: 0.02em; color: var(--ink); font-variant-numeric: tabular-nums; }
/* PixelBar, like the zones' in Prices (13.12.2026): the fill colour via --bar-fill. */
.cm__bar { grid-row: 2; grid-column: 3 / 5; --bar-fill: rgba(238, 106, 85, 0.7); }
.cm__bar.cm__bar--lead { --bar-fill: var(--heart); }
.cm__row--me .cm__name { color: var(--ink); font-weight: 600; }
.cm__row--me .cm__rank { color: var(--accent-ink); }
/* The lit (or own) community: where it stands, even outside the top. */
.cm__me {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 8px 8px 10px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--line-soft);
  border: 0;
}
.cm__me--lit { background: var(--accent-soft); --ring: rgba(207, 49, 42, 0.28); }
.cm__pic.cm__pic--big { grid-row: auto; width: 26px; height: 26px; flex: none; font-size: 10px; }
.cm__pic--none { color: var(--muted); }
.cm__me-text { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 0; }
.cm__me-label { max-width: 100%; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cm__me-main { font-size: 12px; font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
.cm__me-sub { font-size: 11px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.cm__me-cta { padding: 0; border: 0; background: transparent; font: inherit; font-size: 11px; font-weight: 600; color: var(--accent-ink); cursor: pointer; }
.cm__me-cta:hover { text-decoration: underline; }
/* Show on the wall: the same button as the Countries plaque (.cty__show). */
.cm__show {
  flex: none;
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
  cursor: pointer;
}
.cm__show:hover { background: var(--line); color: var(--ink); }
.cm__show:focus-visible { outline: none; --ring: var(--accent); }
.cm__show--on, .cm__show--on:hover { background: rgba(207, 49, 42, 0.22); color: var(--accent-ink); --ring: rgba(207, 49, 42, 0.5); }
/* Community search: the same field and found rows as the countries' search. */
.cm__search {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 6px 0 9px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background: rgba(255, 255, 255, 0.04);
  color: var(--muted);
  transition: color 0.15s;
}
.cm__search:focus-within { --ring: var(--accent); color: var(--ink-2); }
.cm__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 12px;
}
.cm__input::placeholder { color: var(--muted); }
.cm__input::-webkit-search-cancel-button { display: none; }
.cm__x {
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 0; clip-path: var(--px-soft);
  background: transparent;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.cm__x:hover { background: var(--line-soft); color: var(--ink); }
.cm__hits { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
/* A found community: the same size and spacing as a row of the top, with the
   place in words instead of the rank column. */
.cm__hit {
  display: grid;
  grid-template-columns: 18px 1fr auto;
  grid-template-rows: auto 6px;
  align-items: center;
  column-gap: 6px;
  row-gap: 4px;
  margin: 0 -2px;
  padding: 7px 8px;
  border-radius: 0; clip-path: var(--px-soft);
  cursor: pointer;
}
.cm__bar.cm__bar--hit { grid-column: 2 / 4; }
.cm__hit--active { background: var(--line-soft); }
.cm__hitmeta { display: inline-flex; align-items: baseline; gap: 6px; font-size: 11px; color: var(--muted); white-space: nowrap; }
/* "+27 more communities · 1,204 people": like the countries' .cty__rest. */
.cm__rest {
  margin: 0;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--line-soft);
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.cm__rest b { color: var(--ink-2); font-weight: 600; }
.cm__rule {width: 100%; margin: 0; border: 0; border-top: 1px solid var(--line-soft); }
.cm__more {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent-ink);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.cm__more:hover { text-decoration: underline; }
@media (max-width: 720px) {
  .cm__row { padding: 10px 8px; }
  .cm__show { min-height: 40px; }
  .cm__input { font-size: 16px; } /* no zoom-in on focus on iOS */
  .cm__search { height: 40px; }
  .cm__hit { padding: 10px 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .cm__row, .cm__search { transition: none; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.cm__row) { position: relative; }
.cm__row { isolation: isolate; }
.cm__row::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.cm__search) { position: relative; }
.cm__search { isolation: isolate; }
.cm__search::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.cm__me) { position: relative; }
.cm__me { isolation: isolate; }
.cm__me::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.cm__show) { position: relative; }
.cm__show { isolation: isolate; }
.cm__show::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
