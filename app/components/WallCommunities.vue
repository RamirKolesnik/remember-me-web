<script setup lang="ts">
// The top communities, most members first: the Communities tab of the wall
// panel. Laid out like the Countries tab (the total, the search, the plaque,
// then the top 5 rows; since 21.12.2026 on the leather folio's page, the
// ribbons in the communities' cyan). Picking one lights its whole outline on the wall in
// yellow, like a country; picking it again (or Hide) turns it off. `active`
// is the one lit now, `yours` the ones the visitor heads, biggest first.
// The plaque shows the lit community, else the biggest one the visitor
// heads, else how to start one.
import { COMMUNITY_THRESHOLD, searchCommunities } from '~/shared/community'
import { ordinal } from '~/shared/countries'
import type { CommunityTopRow } from '~/composables/useCommunities'
import { MAGNIFIER, spritePaths } from '~/canvas/folio'

const props = withDefaults(defineProps<{ active?: number | null; yours?: number[] }>(), { active: null, yours: () => [] })
const emit = defineEmits<{ filter: [id: number | null] }>()

const { top, info, search } = useCommunities()
const MAG = spritePaths(MAGNIFIER, { a: '#A08A96', d: '#56434C', b: '#2C1D24', g: '#E8DCE0', h: '#86707B' })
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
        <svg class="cm__mag" width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path v-for="p in MAG" :key="p.fill" :d="p.d" :fill="p.fill" /></svg>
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
          <UiIcon icon="close" :size="12" />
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
        <span class="cm__slot"><span class="cm__bevel"><span class="cm__pic">
          <img v-if="plaque.photoUrl" :src="plaque.photoUrl" alt="">
          <template v-else>{{ initials(plaque.headName) }}</template>
        </span></span></span>
        <span class="cm__me-text">
          <span class="cm__me-label">{{ isYours ? 'Your community' : plaque.name }}</span>
          <b class="cm__me-main">{{ isYours ? `${plaque.name} is ${ordinal(plaque.place)}` : `${ordinal(plaque.place)} of ${fmt(plaque.of)}` }}</b>
          <span class="cm__me-sub"><b class="cm__n cm__n--sm">{{ fmt(plaque.members) }}</b> {{ plaque.members === 1 ? 'member' : 'members' }}</span>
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
        <span class="cm__slot"><span class="cm__bevel"><span class="cm__pic cm__pic--none"><UiIcon icon="people" :size="24" /></span></span></span>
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
          <span><b class="cm__n cm__n--sm">{{ fmt(rest.people) }}</b> {{ rest.people === 1 ? 'person' : 'people' }}</span>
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
/* Mirrors the Countries tab (WallCountries.vue) on the panel's page
   (WallPanel.vue, 21.12.2026): the folio's words in Pixelify Sans, names and
   numbers in Inter, the members as cyan ribbons in grooves (PixelBar). */
.cm { display: flex; flex-direction: column; gap: 14px; }
.cm__empty { margin: 0; font-size: 15px; line-height: 1.45; color: #B3A3A7; }
/* "12 communities on the wall". */
.cm__sum { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 14px; color: #B3A3A7; }
.cm__sum-icon { flex: none; color: #6FE0F0; }
.cm__sum-n { font: 600 15px var(--font); color: #EE6A55; }
.cm__n { font: 600 14px var(--font); color: #EDE3E5; }
.cm__n--sm { font-size: 13px; }
/* The search: ink on the page over a dashed line, solid while typing. */
.cm__search { display: flex; align-items: center; gap: 10px; height: 42px; padding: 0 2px 2px; border-bottom: 2px dashed rgba(238, 106, 85, 0.45); }
.cm__search:focus-within { border-bottom: 2px solid #EE6A55; }
.cm__mag { flex: none; display: block; }
.cm__input { flex: 1; min-width: 0; height: 34px; padding: 0; border: 0; outline: none; background: transparent; color: #EDE3E5; font: 500 15px var(--font); }
.cm__input::placeholder { color: #9C8A91; font-family: 'Pixelify Sans', var(--font); font-weight: 400; }
.cm__input::-webkit-search-cancel-button { display: none; }
.cm__x { flex: none; width: 28px; height: 28px; padding: 0; border: 0; display: grid; place-items: center; color: #B3A3A7; background: transparent; cursor: pointer; }
.cm__x:hover { color: #EDE3E5; }
.cm__x:focus-visible { outline: 2px solid #EE6A55; }
/* The head's photo or initials on a cyan tile, in a black frame. */
.cm__pic {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 2px solid #07050A;
  font: 600 12px var(--font);
  color: #BFF3FA;
  background: #183238;
  box-shadow: inset 2px 2px 0 #2B5158, inset -2px -2px 0 #0E1F23;
}
.cm__pic img { width: 100%; height: 100%; object-fit: cover; }
.cm__pic--none { color: #6FE0F0; }
/* The plaque: the lit community, the visitor's own, or how to start one. */
.cm__me {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 10px 10px 12px;
  border: 2px solid #07050A;
  background: #170E12;
  box-shadow: inset 2px 2px 0 #0B0608, inset -2px -2px 0 #33232A;
}
.cm__me--lit { border-color: #CF312A; }
.cm__slot { flex: none; display: flex; padding: 2px; background: #07050A; }
.cm__bevel { display: flex; padding: 2px; background: #3A2830; box-shadow: inset 2px 2px 0 #5E424B, inset -2px -2px 0 #22161B; }
.cm__me-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cm__me-label { font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; color: #B3A3A7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cm__me-main { font-size: 15px; font-weight: 600; color: #EDE3E5; overflow-wrap: anywhere; }
.cm__me-sub { font-size: 13px; color: #B3A3A7; }
.cm__me-cta { align-self: flex-start; padding: 0; border: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: #EE6A55; cursor: pointer; }
.cm__me-cta:hover { color: #FF8A75; }
/* Show on the wall: a chip of the book's, red while lit. */
.cm__show {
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
.cm__show:hover { filter: brightness(1.22); }
.cm__show:active { transform: translateY(1px); }
.cm__show:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.cm__show--on { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; background: linear-gradient(180deg, #E8564A 0 2px, #CF312A 2px calc(100% - 4px), #8E1F1A calc(100% - 4px)); }
/* The top and the communities found: place, picture, name, members, a ribbon under them. */
.cm__list, .cm__hits { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
.cm__row, .cm__hit {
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
.cm__hit { grid-template-columns: 36px 1fr auto; }
.cm__row:hover, .cm__hit--active { background: #2C1D24; border-color: #CF312A; }
.cm__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
.cm__rank { grid-row: 1 / 3; font: 600 13px var(--font); color: #8F7D84; text-align: right; }
.cm__row .cm__pic, .cm__hit .cm__pic { grid-row: 1 / 3; }
.cm__name { min-width: 0; font: 500 14px var(--font); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cm__bar { grid-row: 2; grid-column: 3 / 5; --bar-fill: #3FC6D6; }
.cm__bar.cm__bar--hit { grid-column: 2 / 4; }
.cm__row--me .cm__name { font-weight: 600; }
.cm__row--me .cm__rank, .cm__row--lit .cm__rank { color: #EE6A55; }
/* Lit on the wall: the row stays framed in red. */
.cm__row--lit, .cm__row--lit:hover { border-color: #CF312A; background: rgba(207, 49, 42, 0.16); }
.cm__hitmeta { display: inline-flex; align-items: baseline; gap: 6px; font-size: 13px; color: #B3A3A7; white-space: nowrap; }
.cm__hitmeta .cm__n { font-size: 13px; }
.cm__rest { margin: 0; display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: #B3A3A7; }
.cm__rule { width: 100%; margin: 0; border: 0; border-top: 2px solid #4E1D23; }
.cm__more { align-self: flex-start; padding: 0; border: 0; background: transparent; font: inherit; font-size: 14px; font-weight: 600; color: #EE6A55; cursor: pointer; }
.cm__more:hover { color: #FF8A75; }
.cm__more:focus-visible, .cm__me-cta:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
@media (max-width: 720px) {
  .cm__input { font-size: 16px; } /* no zoom-in on focus on iOS */
  .cm__row, .cm__hit { padding: 8px; }
}
</style>
