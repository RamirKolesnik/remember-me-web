<script setup lang="ts">
import { countryPlace, countryTable, ordinal, searchCountries } from '~/shared/countries'
import { formatShare } from '~/shared/stats'
import { buyLink } from '~/shared/buy'
import { ranksLink } from '~/shared/ranks'
import { MAGNIFIER, spritePaths } from '~/canvas/folio'

// Where the wall's people come from: the top countries by share of frames.
// On a desktop the panel folds to one line (remembered); in a phone sheet it
// is always open.
// A country picked here (from the search, the top or the plaque's Show)
// lights its frames on the wall in yellow, like the tag filter; `active` is
// the country lit now. Picking it again (Hide) turns the light off. In the
// panel a lit country is red, like the rest of the site's "on" state.
// A second tab shows the top communities; picking one flies to it (`community`
// is the one lit on the wall now).
const props = withDefaults(defineProps<{
  embedded?: boolean
  active?: string | null
  community?: number | null
  /** Inside the wall panel, which has its own tabs: one board, no tabs here. */
  only?: 'countries' | 'communities' | null
}>(), { embedded: false, active: null, community: null, only: null })
const emit = defineEmits<{ filter: [code: string | null]; community: [id: number] }>()

const TAB_KEY = 'rm.boards.tab'
const tab = ref<'countries' | 'communities'>(props.only ?? 'countries')
onMounted(() => {
  if (props.only) return
  try { if (localStorage.getItem(TAB_KEY) === 'communities') tab.value = 'communities' } catch { /* private mode */ }
})
function setTab(t: 'countries' | 'communities') {
  tab.value = t
  try { localStorage.setItem(TAB_KEY, t) } catch { /* private mode */ }
}
const { top: communities } = useCommunities()
const MAG = spritePaths(MAGNIFIER, { a: '#A08A96', d: '#56434C', b: '#2C1D24', g: '#E8DCE0', h: '#86707B' })

const { stats, mine } = useCountries()
// Always the top 5; "Show more" opens the book's ranks, with every country.
const TOP = 5
const table = computed(() => (stats.value ? countryTable(stats.value, TOP) : null))
const fmt = (n: number) => n.toLocaleString('en-US')
const pct = (share: number, known: number) => formatShare(Math.round(share * known), known)
// The bar is relative to the leader, so the top row is always full.
const shareOf = (count: number) => {
  const lead = table.value?.top[0]?.count ?? 0
  return lead > 0 ? count / lead : 0
}

// Search: type a country, pick it, see where it stands even outside the top.
// Until something is picked, the visitor's own country is shown.
const query = ref('')
const cursor = ref(0)
const picked = ref<string | null>(null)
const input = ref<HTMLInputElement | null>(null)
const hits = computed(() => searchCountries(query.value, 5))
watch(query, () => { cursor.value = 0 })
const placeOf = (code: string) => (stats.value ? countryPlace(stats.value, code) : null)
/** Only a country with frames on the wall can be picked from the search. */
const canPick = (code: string) => (placeOf(code)?.count ?? 0) > 0
const shown = computed(() => picked.value ?? mine.value)
const place = computed(() => (shown.value ? placeOf(shown.value) : null))
const isMine = computed(() => !!shown.value && shown.value === mine.value)
/** Shows a country in the plaque and lights it on the wall (if anyone is there). */
function pick(code: string) {
  picked.value = code
  query.value = ''
  input.value?.blur()
  if ((placeOf(code)?.count ?? 0) > 0) emit('filter', code)
  else if (props.active) emit('filter', null)
}
/** A row of the top or the plaque: on, or off when already lit. */
function toggleCountry(code: string) {
  if (props.active === code) emit('filter', null)
  else pick(code)
}
// The picked country's light went off (Hide, the row again, or cleared
// elsewhere on the page): the plaque goes back to the visitor's own country.
watch(() => props.active, (now, before) => {
  if (!now && before && picked.value === before) picked.value = null
})
function onKey(e: KeyboardEvent) {
  const n = hits.value.length
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); cursor.value = (cursor.value + 1) % n }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); cursor.value = (cursor.value - 1 + n) % n }
  else if (e.key === 'Enter' && n) { e.preventDefault(); if (canPick(hits.value[cursor.value]!)) pick(hits.value[cursor.value]!) }
  else if (e.key === 'Escape') { e.stopPropagation(); if (query.value) query.value = ''; else input.value?.blur() }
}

const STORAGE_KEY = 'rm.countries.collapsed'
const collapsed = ref(false)
onMounted(() => {
  if (props.embedded) return
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    // Short screens start folded: the right column is already tall.
    collapsed.value = saved === null ? window.innerHeight < 880 : saved === '1'
  } catch { /* private mode */ }
})
function toggle() {
  collapsed.value = !collapsed.value
  try { localStorage.setItem(STORAGE_KEY, collapsed.value ? '1' : '0') } catch { /* private mode */ }
}
const open = computed(() => props.embedded || !collapsed.value)
</script>

<template>
  <section class="cty" :class="{ 'cty--embedded': embedded }" aria-label="Where people come from">
    <button
      v-if="!embedded"
      type="button"
      class="cty__head"
      :aria-expanded="open"
      aria-controls="countries-list"
      @click="toggle"
    >
      <svg class="cty__globe" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></svg>
      <span class="cty__title">{{ tab === 'countries' ? 'Countries' : 'Communities' }}</span>
      <span v-if="tab === 'countries' && !open && table?.top.length" class="cty__flags" aria-hidden="true">
        <span v-for="r in table.top.slice(0, 3)" :key="r.code" class="fi cty__flag" :class="`fi-${r.code.toLowerCase()}`" />
      </span>
      <b v-if="tab === 'countries' && table" class="cty__count">{{ fmt(table.countryCount) }}</b>
      <b v-else-if="tab === 'communities' && communities" class="cty__count">{{ fmt(communities.total) }}</b>
      <svg class="cty__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>

    <div v-show="open" id="countries-list" class="cty__body">
      <div v-if="!only" class="cty__tabs" role="tablist" aria-label="Leaderboards">
        <button type="button" role="tab" class="cty__tab" :aria-selected="tab === 'countries'" @click="setTab('countries')">Countries</button>
        <button type="button" role="tab" class="cty__tab" :aria-selected="tab === 'communities'" @click="setTab('communities')">Communities</button>
      </div>
      <WallCommunities v-if="tab === 'communities'" :active="community" @pick="emit('community', $event)" />
      <template v-else>
      <p v-if="!table" class="cty__empty">Counting…</p>
      <p v-else-if="!table.known" class="cty__empty">No countries yet. <NuxtLink :to="buyLink()">Put yours first.</NuxtLink></p>
      <template v-else>
        <p class="cty__sum">
          <UiIcon icon="user" :size="24" class="cty__sum-icon" />
          <span>
            <b class="cty__sum-n">{{ fmt(table.known) }}</b> {{ table.known === 1 ? 'person' : 'people' }} from
            <b class="cty__sum-n">{{ fmt(table.countryCount) }}</b> {{ table.countryCount === 1 ? 'country' : 'countries' }}
          </span>
        </p>
        <div class="cty__search" role="combobox" :aria-expanded="!!query && hits.length > 0" aria-haspopup="listbox" aria-owns="countries-hits">
          <svg class="cty__mag" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path v-for="p in MAG" :key="p.fill" :d="p.d" :fill="p.fill" /></svg>
          <input
            ref="input"
            v-model="query"
            type="search"
            class="cty__input"
            placeholder="Find your country"
            aria-label="Find a country"
            aria-autocomplete="list"
            aria-controls="countries-hits"
            :aria-activedescendant="query && hits.length ? `cty-hit-${hits[cursor]}` : undefined"
            autocomplete="off"
            spellcheck="false"
            @keydown="onKey"
          >
          <button v-if="query" type="button" class="cty__x" aria-label="Clear search" @click="query = ''; input?.focus()">
            <UiIcon icon="close" :size="12" />
          </button>
        </div>

        <template v-if="query">
          <ul v-if="hits.length" id="countries-hits" class="cty__hits" role="listbox" aria-label="Countries found">
            <li
              v-for="(code, i) in hits"
              :id="`cty-hit-${code}`"
              :key="code"
              role="option"
              :aria-selected="i === cursor"
              :aria-disabled="!canPick(code)"
              class="cty__hit"
              :class="{ 'cty__hit--active': i === cursor, 'cty__hit--off': !canPick(code) }"
              @mousedown.prevent="canPick(code) && pick(code)"
              @mouseenter="cursor = i"
            >
              <span class="cty__fr"><span class="fi cty__flag" :class="`fi-${code.toLowerCase()}`" aria-hidden="true" /></span>
              <span class="cty__name">{{ placeOf(code)?.name }}</span>
              <span v-if="placeOf(code)?.rank" class="cty__hitmeta">
                {{ ordinal(placeOf(code)!.rank!) }}
                <b class="cty__pct">{{ pct(placeOf(code)!.share, table.known) }}</b>
              </span>
              <span v-else class="cty__hitmeta cty__hitmeta--none">No one yet</span>
              <PixelBar :segments="1" class="cty__bar cty__bar--hit" :share="shareOf(placeOf(code)?.count ?? 0)" aria-hidden="true" />
            </li>
          </ul>
          <p v-else class="cty__empty">No country called “{{ query.trim() }}”.</p>
        </template>

        <div v-else-if="place" class="cty__me" :class="{ 'cty__me--none': !place.rank, 'cty__me--lit': active === place.code }" role="status">
          <span class="cty__slot"><span class="cty__bevel"><span class="fi cty__flag" :class="`fi-${place.code.toLowerCase()}`" aria-hidden="true" /></span></span>
          <span class="cty__me-text">
            <span class="cty__me-label">{{ isMine ? 'Your country' : place.name }}</span>
            <template v-if="place.rank">
              <b class="cty__me-main">{{ isMine ? `${place.name} is ${ordinal(place.rank)}` : `${ordinal(place.rank)} of ${fmt(place.of)}` }}</b>
              <span class="cty__me-sub"><b class="cty__n">{{ fmt(place.count) }}</b> {{ place.count === 1 ? 'person' : 'people' }} · <b class="cty__n">{{ pct(place.share, table.known) }}</b></span>
            </template>
            <template v-else>
              <b class="cty__me-main">{{ isMine ? `No one from ${place.name} yet` : 'No one here yet' }}</b>
              <NuxtLink :to="buyLink()" class="cty__me-cta">Be the first →</NuxtLink>
            </template>
          </span>
          <button
            v-if="place.rank"
            type="button"
            class="cty__show"
            :class="{ 'cty__show--on': active === place.code }"
            :aria-pressed="active === place.code"
            :title="active === place.code ? 'Lit on the wall. Click to clear' : 'Light up on the wall'"
            @click="toggleCountry(place.code)"
          >
            <UiIcon :icon="active === place.code ? 'eye-off' : 'eye'" :size="12" />
            {{ active === place.code ? 'Hide' : 'Show' }}
          </button>
        </div>

        <ol v-show="!query" class="cty__list">
          <li v-for="(r, i) in table.top" :key="r.code">
            <button
              type="button"
              class="cty__row"
              :class="{ 'cty__row--me': r.code === shown, 'cty__row--lit': r.code === active }"
              :aria-pressed="r.code === active"
              :title="`${r.name}: ${fmt(r.count)} ${r.count === 1 ? 'frame' : 'frames'}. ${r.code === active ? 'Click to clear' : 'Click to light them up'}`"
              @click="toggleCountry(r.code)"
            >
              <span class="cty__rank">{{ i + 1 }}</span>
              <span class="cty__fr"><span class="fi cty__flag" :class="`fi-${r.code.toLowerCase()}`" aria-hidden="true" /></span>
              <span class="cty__name">{{ r.name }}</span>
              <b class="cty__pct">{{ pct(r.share, table.known) }}</b>
              <PixelBar :segments="1" class="cty__bar" :class="{ 'cty__bar--lead': i === 0 }" :share="shareOf(r.count)" aria-hidden="true" />
            </button>
          </li>
        </ol>
        <p v-if="table.rest && !query" class="cty__rest">
          <span>+{{ fmt(table.rest.countries) }} more {{ table.rest.countries === 1 ? 'country' : 'countries' }}</span>
          <b class="cty__n">{{ pct(table.rest.share, table.known) }}</b>
        </p>
        <NuxtLink v-if="table.rest && !query" :to="ranksLink('countries')" class="cty__more">Show more</NuxtLink>
      </template>
      </template>
    </div>
  </section>
</template>

<style scoped>
/* On the panel's page (WallPanel.vue, 21.12.2026): the folio's words in
   Pixelify Sans, numbers and people's words in Inter, flags in black frames,
   the shares as ribbons in grooves (PixelBar). */
.cty { width: 200px; display: flex; flex-direction: column; }
.cty--embedded { width: auto; }
/* A board of its own (no longer on the wall page): a header that folds it. */
.cty__head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.cty__globe { color: var(--accent-ink); flex: none; }
.cty__title { font-size: 13px; font-weight: 600; }
.cty__tabs { display: flex; gap: 2px; padding: 2px; clip-path: var(--px-soft); background: var(--line-soft); }
.cty__tab {
  flex: 1;
  min-height: 26px;
  padding: 0 8px;
  border: 0;
  clip-path: var(--px-soft);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.cty__tab:hover { color: var(--ink); }
.cty__tab[aria-selected='true'] { background: var(--paper); color: var(--ink); }
.cty__flags { display: inline-flex; gap: 3px; margin-left: 2px; }
.cty__flags .cty__flag { width: 16px; height: 12px; }
.cty__count { margin-left: auto; padding: 1px 7px; clip-path: var(--px-round); background: var(--line-soft); font-size: 11px; font-weight: 600; color: var(--ink-2); }
.cty__chev { color: var(--muted); flex: none; transition: transform 0.2s; transform: rotate(180deg); }
.cty__head[aria-expanded='false'] .cty__chev { transform: none; }

.cty__body { display: flex; flex-direction: column; gap: 14px; padding-top: 8px; }
.cty--embedded .cty__body { padding-top: 0; }
.cty__empty { margin: 0; font-size: 15px; color: #B3A3A7; }
.cty__empty a { color: #EE6A55; }
.cty__n { font: 600 13px var(--font); color: #EDE3E5; }
/* "1,800 people from 32 countries". */
.cty__sum { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 14px; color: #B3A3A7; }
.cty__sum-icon { flex: none; color: #EE6A55; }
.cty__sum-n { font: 600 15px var(--font); color: #EE6A55; }
/* The search: ink on the page over a dashed line, solid while typing. */
.cty__search { display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 2px 2px; border-bottom: 2px dashed rgba(238, 106, 85, 0.45); }
.cty__search:focus-within { border-bottom: 2px solid #EE6A55; }
.cty__mag { flex: none; display: block; }
.cty__input { flex: 1; min-width: 0; height: 34px; padding: 0; border: 0; outline: none; background: transparent; color: #EDE3E5; font: 500 15px var(--font); }
.cty__input::placeholder { color: #9C8A91; font-family: 'Pixelify Sans', var(--font); font-weight: 400; }
.cty__input::-webkit-search-cancel-button { display: none; }
.cty__x { flex: none; width: 28px; height: 28px; padding: 0; border: 0; display: grid; place-items: center; color: #B3A3A7; background: transparent; cursor: pointer; }
.cty__x:hover { color: #EDE3E5; }
.cty__x:focus-visible { outline: 2px solid #EE6A55; }
/* The visitor's own (or the picked) country: a plaque set into the page. */
.cty__me {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 10px 10px 12px;
  border: 2px solid #07050A;
  background: #170E12;
  box-shadow: inset 2px 2px 0 #0B0608, inset -2px -2px 0 #33232A;
}
.cty__me--lit { border-color: #CF312A; }
/* A picture in a frame: black, then a pewter bevel lit from the top left. */
.cty__slot { flex: none; display: flex; padding: 2px; background: #07050A; }
.cty__bevel { display: flex; padding: 2px; background: #3A2830; box-shadow: inset 2px 2px 0 #5E424B, inset -2px -2px 0 #22161B; }
.cty__me-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cty__me-label { font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; color: #B3A3A7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cty__me-main { font-size: 15px; font-weight: 600; color: #EDE3E5; overflow-wrap: anywhere; }
.cty__me-sub { font-size: 13px; color: #B3A3A7; }
.cty__me-cta { align-self: flex-start; font-size: 13px; font-weight: 600; color: #EE6A55; text-decoration: none; }
.cty__me-cta:hover { color: #FF8A75; }
/* Show on the wall: a chip of the book's, red while lit. */
.cty__show {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 10px 0 8px;
  border: 2px solid #07050A;
  font: inherit;
  font-size: 14px;
  color: #EDE3E5;
  background: linear-gradient(180deg, #4A333B 0 2px, #2C1D24 2px calc(100% - 4px), #170E12 calc(100% - 4px));
  cursor: pointer;
}
.cty__show:hover { filter: brightness(1.22); }
.cty__show:active { transform: translateY(1px); }
.cty__show:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.cty__show--on { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; background: linear-gradient(180deg, #E8564A 0 2px, #CF312A 2px calc(100% - 4px), #8E1F1A calc(100% - 4px)); }
/* The top five and the countries found: rank, flag, name, share, a ribbon under them. */
.cty__list, .cty__hits { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
.cty__row, .cty__hit {
  width: calc(100% + 16px);
  margin: 0 -8px;
  padding: 5px 8px;
  border: 2px solid transparent;
  display: grid;
  grid-template-columns: 16px 36px 1fr auto;
  grid-template-rows: auto 10px;
  align-items: center;
  column-gap: 10px;
  row-gap: 5px;
  font: inherit;
  color: #EDE3E5;
  text-align: left;
  background: transparent;
  cursor: pointer;
}
.cty__hit { grid-template-columns: 36px 1fr auto; }
.cty__row:hover, .cty__hit--active { background: #2C1D24; border-color: #CF312A; }
.cty__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
.cty__rank { grid-row: 1 / 3; font: 600 13px var(--font); color: #8F7D84; text-align: right; }
.cty__fr { grid-row: 1 / 3; display: flex; border: 2px solid #07050A; }
/* flag-icons draws a 4:3 flag as a background image. */
.cty__flag { width: 32px; height: 24px; display: block; flex: none; line-height: 1; background-size: cover; }
.cty__name { min-width: 0; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cty__pct { font: 600 14px var(--font); color: #EDE3E5; }
.cty__bar { grid-row: 2; grid-column: 3 / 5; }
.cty__bar.cty__bar--hit { grid-column: 2 / 4; }
.cty__row--me .cty__name { font-weight: 600; }
.cty__row--me .cty__rank, .cty__row--lit .cty__rank { color: #EE6A55; }
/* Lit on the wall: the row stays framed in red (the frames light up yellow). */
.cty__row--lit, .cty__row--lit:hover { border-color: #CF312A; background: rgba(207, 49, 42, 0.16); }
/* No one from there yet: shown, but nothing to light up. */
.cty__hit--off { cursor: default; }
.cty__hit--off.cty__hit--active { background: transparent; border-color: transparent; }
.cty__hit--off .cty__name, .cty__hit--off .cty__fr { opacity: 0.5; }
.cty__hitmeta { display: inline-flex; align-items: baseline; gap: 6px; font-size: 13px; color: #B3A3A7; white-space: nowrap; }
.cty__hitmeta .cty__pct { font-size: 13px; }
.cty__rest { margin: 0; display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: #B3A3A7; }
.cty__more { align-self: flex-start; padding: 0; border: 0; background: transparent; font: inherit; font-size: 14px; font-weight: 600; color: #EE6A55; cursor: pointer; }
.cty__more:hover { color: #FF8A75; }
.cty__more { text-decoration: none; }
.cty__more:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
@media (max-width: 720px) {
  .cty__input { font-size: 16px; } /* no zoom-in on focus on iOS */
  .cty__row, .cty__hit { padding: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .cty__chev { transition: none; }
}
</style>
