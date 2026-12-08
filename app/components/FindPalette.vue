<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import type { TagId } from '~/shared/wall'
import { FILTER_TAGS, TAG_STYLE } from '~/shared/tags'
import { parseFrameNumber } from '~/shared/share'
import { countryName, countryPlace, ordinal, searchCountries } from '~/shared/countries'

// "Find" (⌘K or the search in the header): one window for everything you can
// look for on the wall — a heartbeat by its number, a tag to light up, a
// country, a community. It replaces the tag bar and the countries search.
// A dialog under the header on wide screens, the whole screen on phones.
const props = defineProps<{
  open: boolean
  mobile: boolean
  counts: Record<TagId, number>
  /** Frames of this visitor (My). */
  mine: number
  activeTag: TagId | null
  activeCountry: string | null
  mineOn: boolean
  /** Frame #n if the loaded wall has it: shown as you type. */
  preview: (n: number) => WallFrame | null
  /** Flies to frame #n; false if there is no such frame. */
  find: (n: number) => Promise<boolean>
}>()
const emit = defineEmits<{
  'update:open': [open: boolean]
  tag: [id: TagId | null]
  mine: [on: boolean]
  country: [code: string | null]
  community: [id: number]
}>()

const { stats, mine: myCountry } = useCountries()
const { top } = useCommunities()
const fmt = (n: number) => n.toLocaleString('en-US')

const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const busy = ref(false)
const missed = ref<number | null>(null)
watch(query, () => { missed.value = null; cursor.value = 0 })

const close = () => emit('update:open', false)
watch(() => props.open, (o) => {
  if (o) {
    query.value = ''
    nextTick(() => input.value?.focus())
  }
})

const n = computed(() => parseFrameNumber(query.value))
const match = computed(() => (n.value ? props.preview(n.value) : null))
const q = computed(() => query.value.trim().toLowerCase())

function place(code: string) {
  const s = stats.value
  return s ? countryPlace(s, code) : { code, name: countryName(code), rank: null, count: 0, share: 0, of: 0 }
}
const countries = computed(() => {
  if (n.value) return []
  if (!q.value) return myCountry.value ? [place(myCountry.value)] : []
  return searchCountries(q.value, 4).map(place)
})
const tags = computed(() => {
  if (n.value) return []
  return FILTER_TAGS.filter((id) => !q.value || TAG_STYLE[id].plural.toLowerCase().includes(q.value))
})
const showMine = computed(() => !n.value && (!q.value || 'my frames'.includes(q.value) || 'mine'.includes(q.value)))
const communities = computed(() => {
  if (n.value) return []
  const list = top.value?.communities ?? []
  return (q.value ? list.filter((c) => c.name.toLowerCase().includes(q.value)) : list).slice(0, 3)
})

async function go() {
  if (!n.value || busy.value) return
  busy.value = true
  try {
    if (await props.find(n.value)) close()
    else missed.value = n.value
  } finally {
    busy.value = false
  }
}
function pickTag(id: TagId) {
  if (!props.counts[id]) return
  emit('tag', props.activeTag === id ? null : id)
  close()
}
function pickMine() {
  if (!props.mine) return
  emit('mine', !props.mineOn)
  close()
}
function pickCountry(code: string, count: number) {
  if (!count) return
  emit('country', props.activeCountry === code ? null : code)
  close()
}
function pickCommunity(id: number) {
  emit('community', id)
  close()
}

// Arrow keys walk over every row and chip in order; Enter picks.
const cursor = ref(0)
const actions = computed<(() => void)[]>(() => {
  if (n.value) return [go]
  return [
    ...(showMine.value ? [pickMine] : []),
    ...tags.value.map((id) => () => pickTag(id)),
    ...countries.value.map((c) => () => pickCountry(c.code, c.count)),
    ...communities.value.map((c) => () => pickCommunity(c.id)),
  ]
})
const at = (i: number) => cursor.value === i
const offset = computed(() => ({
  tags: showMine.value ? 1 : 0,
  countries: (showMine.value ? 1 : 0) + tags.value.length,
  communities: (showMine.value ? 1 : 0) + tags.value.length + countries.value.length,
}))
function onKey(e: KeyboardEvent) {
  const len = actions.value.length
  if (e.key === 'Escape') { e.preventDefault(); if (query.value) query.value = ''; else close() }
  else if (e.key === 'ArrowDown' && len) { e.preventDefault(); cursor.value = (cursor.value + 1) % len }
  else if (e.key === 'ArrowUp' && len) { e.preventDefault(); cursor.value = (cursor.value - 1 + len) % len }
  else if (e.key === 'Enter') { e.preventDefault(); actions.value[cursor.value]?.() }
}

// ⌘K / Ctrl+K from anywhere opens it.
const shortcut = ref('Ctrl K')
function onGlobal(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    emit('update:open', !props.open)
  }
}
onMounted(() => {
  window.addEventListener('keydown', onGlobal)
  if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) shortcut.value = '⌘K'
})
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobal))
defineExpose({ shortcut })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="find-scrim" aria-hidden="true" @click="close" />
    <div v-if="open" class="find" :class="mobile ? 'find--full' : 'find--drop surface'" role="dialog" aria-modal="true" aria-label="Find on the wall" @keydown="onKey">
      <div class="find__bar">
        <label class="find__input px-box">
          <UiIcon icon="search" :size="12" />
          <input
            ref="input"
            v-model="query"
            type="search"
            autocomplete="off"
            enterkeyhint="go"
            placeholder="Heartbeat #, country, tag or community"
            aria-label="Find on the wall"
          >
          <kbd v-if="!mobile" class="kbd">Esc</kbd>
        </label>
        <button v-if="mobile" type="button" class="find__cancel" @click="close">Cancel</button>
      </div>

      <div class="find__body">
        <!-- A number: the frame with that number. -->
        <section v-if="n" class="find__sec">
          <h3 class="overline">Heartbeat</h3>
          <p v-if="missed === n" class="find__hint">No frame #{{ fmt(n) }} on the wall yet.</p>
          <button v-else type="button" class="find__row" :class="{ 'find__row--at': at(0) }" :disabled="busy" @click="go" @mouseenter="cursor = 0">
            <span class="find__pic" :style="match ? { background: match.color, color: match.ink } : {}">
              <GiftBox v-if="match?.gift === 'wrapped'" class="find__gift" />
              <img v-else-if="match?.photoUrl" :src="match.photoUrl" alt="">
              <template v-else-if="match">{{ match.initials }}</template>
              <UiIcon v-else icon="heart" :size="12" />
            </span>
            <span class="find__text">
              <span class="find__title">{{ match ? match.name || 'A gift' : busy ? 'Looking…' : `Go to heartbeat #${fmt(n)}` }}</span>
              <span class="find__sub"><span class="num">#{{ fmt(n) }}</span><FrameTags v-if="match" :frame="match" compact /></span>
            </span>
            <span class="find__go" aria-hidden="true">↵</span>
          </button>
        </section>

        <template v-else>
          <section v-if="showMine || tags.length" class="find__sec">
            <h3 class="overline">Light up on the wall</h3>
            <div class="find__chips">
              <button
                v-if="showMine"
                type="button"
                class="chip chip--lg"
                :class="{ 'find__chip--at': at(0) }"
                :style="{ '--c': 'var(--mine)' }"
                :aria-pressed="mineOn"
                :aria-disabled="!mine"
                @click="pickMine"
              >● My <span class="num find__n">{{ fmt(mine) }}</span></button>
              <button
                v-for="(id, i) in tags"
                :key="id"
                type="button"
                class="chip chip--lg"
                :class="{ 'find__chip--at': at(offset.tags + i) }"
                :style="{ '--c': TAG_STYLE[id].color }"
                :aria-pressed="activeTag === id"
                :aria-disabled="!counts[id]"
                @click="pickTag(id)"
              >{{ TAG_STYLE[id].icon }} {{ TAG_STYLE[id].plural }} <span class="num find__n">{{ fmt(counts[id] ?? 0) }}</span></button>
            </div>
          </section>

          <section v-if="countries.length" class="find__sec">
            <h3 class="overline">{{ q ? 'Countries' : 'Your country' }}</h3>
            <button
              v-for="(c, i) in countries"
              :key="c.code"
              type="button"
              class="find__row"
              :class="{ 'find__row--at': at(offset.countries + i), 'find__row--on': activeCountry === c.code }"
              :disabled="!c.count"
              @click="pickCountry(c.code, c.count)"
              @mouseenter="cursor = offset.countries + i"
            >
              <span class="fi find__flag" :class="`fi-${c.code.toLowerCase()}`" aria-hidden="true" />
              <span class="find__text">
                <span class="find__title">{{ c.name }}</span>
                <span class="find__sub">{{ c.rank ? `${ordinal(c.rank)} of ${c.of} · ${fmt(c.count)} ${c.count === 1 ? 'person' : 'people'}` : 'No one yet' }}</span>
              </span>
              <span v-if="c.count" class="find__act">{{ activeCountry === c.code ? 'Lit · clear' : 'Light up' }}</span>
            </button>
          </section>

          <section v-if="communities.length" class="find__sec">
            <h3 class="overline">Communities</h3>
            <button
              v-for="(c, i) in communities"
              :key="c.id"
              type="button"
              class="find__row"
              :class="{ 'find__row--at': at(offset.communities + i) }"
              @click="pickCommunity(c.id)"
              @mouseenter="cursor = offset.communities + i"
            >
              <span class="find__pic find__pic--comm"><UiIcon icon="people" :size="12" /></span>
              <span class="find__text">
                <span class="find__title">{{ c.name }}</span>
                <span class="find__sub">{{ fmt(c.members) }} members · {{ ordinal(c.place) }} on the wall</span>
              </span>
              <UiIcon icon="chevron" :size="12" class="find__chev" />
            </button>
          </section>

          <p v-if="!q" class="find__hint">Type a number to fly to a heartbeat, like <b class="num">#4812</b>.</p>
          <p v-else-if="!tags.length && !countries.length && !communities.length && !showMine" class="find__hint">Nothing found for “{{ query }}”.</p>
        </template>
      </div>
      <footer v-if="!mobile" class="find__foot"><span>↑ ↓ move</span><span>Enter pick</span><span>Esc close</span></footer>
    </div>
  </Teleport>
</template>

<style scoped>
.find-scrim { position: fixed; inset: 0; z-index: 40; background: rgba(11, 7, 9, 0.55); }
.find { position: fixed; z-index: 41; display: flex; flex-direction: column; color: var(--ink); }
.find--drop {
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  width: min(600px, calc(100vw - 32px));
  max-height: calc(100dvh - 28px);
  padding: var(--s-2);
}
.find--full {
  inset: 0;
  background: #0E080A;
  padding: max(var(--s-3), env(safe-area-inset-top)) 0 env(safe-area-inset-bottom);
}
.find__bar { display: flex; align-items: center; gap: var(--s-2); padding: 0 var(--s-1); }
.find--full .find__bar { padding: 0 var(--s-3); }
.find__input {
  --px-bg: #0E080A;
  --px-line: var(--accent);
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--s-3);
  height: 52px;
  padding: 0 var(--s-4);
  color: var(--muted);
}
.find__input input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ink);
  font-size: 16px;
}
.find__input input::-webkit-search-cancel-button { display: none; }
.find__cancel { min-height: var(--tap); padding: 0 var(--s-2); border: 0; background: transparent; color: var(--accent-ink); font-size: 15px; cursor: pointer; }
.find__body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: var(--s-5); padding: var(--s-4) var(--s-3) var(--s-3); }
.find--full .find__body { padding: var(--s-4); }
.find__sec { display: flex; flex-direction: column; gap: var(--s-2); }
.find__chips { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.find__n { font-size: 15px; opacity: 0.85; }
.find__chip--at { --px-line: var(--c); }
.find__row {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  width: 100%;
  min-height: 56px;
  padding: var(--s-2) var(--s-3);
  border: 0;
  clip-path: var(--px-soft);
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}
.find__row--at { background: rgba(255, 255, 255, 0.06); }
.find__row--on { background: rgba(255, 225, 77, 0.1); }
.find__row:disabled { cursor: default; opacity: 0.6; }
.find__pic {
  width: 40px;
  height: 40px;
  flex: none;
  clip-path: var(--px-small);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--paper-2);
  color: var(--heart);
  font-family: var(--font-display);
  font-weight: 600;
}
.find__pic img, .find__gift { width: 100%; height: 100%; object-fit: cover; display: block; }
.find__pic--comm { background: var(--community-soft); color: var(--community); }
.find__flag { width: 28px; height: 21px; flex: none; }
.find__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.find__title { font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.find__sub { display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); color: var(--muted); }
.find__sub .num { font-size: 15px; color: var(--amber-ink); }
.find__act { flex: none; font-size: var(--fs-md); color: var(--spot); }
.find__go, .find__chev { flex: none; color: var(--muted); }
.find__hint { margin: 0; padding: 0 var(--s-3); font-size: var(--fs-md); color: var(--muted); }
.find__hint .num { font-size: 15px; color: var(--ink); }
.find__foot { display: flex; gap: var(--s-4); padding: var(--s-2) var(--s-4) var(--s-1); border-top: 2px solid var(--px-edge); font-size: var(--fs-sm); color: var(--muted); }
</style>
