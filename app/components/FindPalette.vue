<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import type { TagId } from '~/shared/wall'
import { FILTER_TAGS, framePills, TAG_STYLE } from '~/shared/tags'
import { parseFrameNumber } from '~/shared/share'
import { countryName, countryPlace, ordinal, searchCountries } from '~/shared/countries'
import {
  BOSS, DIAMOND, FOLIO, folioGeo, folioHeight, folioLayout, MAGNIFIER, MAGNIFIER_BIG, paintCover, paintFolioPages, spritePaths,
  type FolioLayout,
} from '~/canvas/folio'

// "Find" (⌘K or the strap in the header): one window for everything you can
// look for on the wall — a heartbeat by its number, a tag to light up, a
// country, a community. It replaces the tag bar and the countries search.
// Since 21.12.2026 it is a small leather folio like the book over the wall
// (canvas/folio.ts): a red tab sticks up where the strap was, a ribbon hangs
// below, close is the pewter boss on the corner. As tall as its words; on a
// phone it spans the top of the screen and longer words scroll inside it.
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
const { milestones } = usePricing()
const fmt = (n: number) => n.toLocaleString('en-US')

const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const busy = ref(false)
const missed = ref<number | null>(null)
watch(query, () => { missed.value = null; cursor.value = 0 })

const close = () => emit('update:open', false)

const n = computed(() => parseFrameNumber(query.value))
const match = computed(() => (n.value ? props.preview(n.value) : null))
const pills = computed(() => (match.value ? framePills(match.value, milestones.value) : []))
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

// ---- the folio: whole device pixels per art pixel, as tall as its words ----
const lay = ref<FolioLayout>({ k: 4, w: FOLIO.maxW, top: 44, maxH: 200 })
const vp = ref({ w: 1280, dpr: 1 })
const H = ref(FOLIO.top + FOLIO.bottom + 40)
const geo = computed(() => folioGeo(lay.value.w, H.value))
// The words: the ink line, then the list (it scrolls when the folio is at its tallest).
const GAP = 18
const inkEl = ref<HTMLElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
function measure() {
  const dpr = window.devicePixelRatio || 1
  vp.value = { w: window.innerWidth, dpr }
  lay.value = folioLayout(window.innerWidth, window.innerHeight, dpr, props.mobile)
  fit()
}
function fit() {
  if (!inkEl.value || !listEl.value) return
  H.value = folioHeight(inkEl.value.offsetHeight + GAP + listEl.value.offsetHeight, lay.value.k, lay.value.maxH)
}
const px = (artPx: number) => `${artPx * lay.value.k}px`
const viewStyle = computed(() => {
  const { k, w, top: y } = lay.value
  const { w: vw, dpr } = vp.value
  const left = Math.round(Math.max(0, (vw - w * k) / 2) * dpr) / dpr
  return { '--p': `${k}px`, left: `${left}px`, top: `calc(${y}px + env(safe-area-inset-top, 0px))`, width: px(w), height: px(H.value) }
})
const artStyle = computed(() => ({ width: px(geo.value.cw), height: px(geo.value.ch) }))
const wordsStyle = computed(() => ({
  left: px(FOLIO.side),
  top: px(FOLIO.top),
  width: px(lay.value.w - 2 * FOLIO.side),
  height: px(H.value - FOLIO.top - FOLIO.bottom),
}))
// The boss keeps a finger-sized button on a phone, the drawing where it belongs.
const bossStyle = computed(() => {
  const { k, w } = lay.value
  return { left: `${(w - 11) * k - Math.max(0, 44 - 11 * k) / 2}px`, top: px(-4) }
})

const coverEl = ref<HTMLCanvasElement | null>(null)
const pagesEl = ref<HTMLCanvasElement | null>(null)
function paintArt() {
  const g = geo.value
  const c = coverEl.value?.getContext('2d')
  const p = pagesEl.value?.getContext('2d')
  if (c) paintCover(c, g)
  if (p) paintFolioPages(p, g)
}
// A new height resizes the canvases, which clears them.
watch(geo, () => nextTick(paintArt))

const sprites = {
  tab: spritePaths(MAGNIFIER, { a: '#FFFFFF', d: '#F4C9C3', b: '#B93429', g: '#FFFFFF', h: '#FFFFFF' }),
  ink: spritePaths(MAGNIFIER_BIG, { a: '#A08A96', d: '#56434C', b: '#2C1D24', g: '#E8DCE0', h: '#86707B' }),
  boss: spritePaths(BOSS, { o: '#07050A', A: '#A08A96', a: '#6E5A64', m: '#56434C', d: '#3A2D34', S: 'rgba(7, 5, 10, 0.55)', X: 'currentColor' }),
  diamond: spritePaths(DIAMOND, { '#': '#6B262C' }),
}

// The list grows and shrinks as you type: the folio follows.
let ro: ResizeObserver | null = null
watch(listEl, (el, old) => {
  if (old) ro?.unobserve(old)
  if (el) ro?.observe(el)
})

function calm() {
  return document.documentElement.classList.contains('rm-calm')
    || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
const duration = ref<number | { enter: number; leave: number }>({ enter: 340, leave: 160 })
watch(() => props.open, (o) => {
  if (!o) return
  query.value = ''
  duration.value = calm() ? 0 : { enter: 340, leave: 160 }
  measure()
  nextTick(() => {
    fit()
    paintArt()
    input.value?.focus()
  })
})
watch(() => props.mobile, () => { if (props.open) measure() })

// ⌘K / Ctrl+K from anywhere opens it. The keys work but are not shown
// anywhere on the site (09.12.2026).
function onGlobal(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    emit('update:open', !props.open)
  }
}
function onResize() {
  if (props.open) measure()
}
onMounted(() => {
  ro = new ResizeObserver(fit)
  if (listEl.value) ro.observe(listEl.value)
  window.addEventListener('keydown', onGlobal)
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('keydown', onGlobal)
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fo" :duration="duration">
      <div v-if="open" class="fo">
        <div class="fo__scrim" aria-hidden="true" @click="close" />
        <div class="fo__view" :style="viewStyle" role="dialog" aria-modal="true" aria-label="Find on the wall" @keydown="onKey">
          <canvas ref="coverEl" class="fo__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

          <span class="fo__tab" aria-hidden="true">
            <span class="fo__tab-face">
              <svg class="fo__tab-mag" width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" focusable="false">
                <path v-for="p in sprites.tab" :key="p.fill" :d="p.d" :fill="p.fill" />
              </svg>
              Find
            </span>
          </span>

          <canvas ref="pagesEl" class="fo__art" :width="geo.cw" :height="geo.ch" :style="artStyle" aria-hidden="true" />

          <div class="fo__words" :style="wordsStyle">
            <label ref="inkEl" class="fo__ink">
              <svg class="fo__ink-mag" width="27" height="27" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
                <path v-for="p in sprites.ink" :key="p.fill" :d="p.d" :fill="p.fill" />
              </svg>
              <input
                ref="input"
                v-model="query"
                type="search"
                autocomplete="off"
                spellcheck="false"
                enterkeyhint="go"
                placeholder="Heartbeat #, country, tag or community"
                aria-label="Find on the wall"
              >
            </label>

            <div class="fo__body">
              <div ref="listEl" class="fo__list">
                <!-- A number: the frame with that number. -->
                <section v-if="n" class="fo__sec">
                  <h3 class="fo__h">
                    Heartbeat
                    <span class="fo__rule" aria-hidden="true"><i /><svg width="10" height="10" viewBox="0 0 5 5" shape-rendering="crispEdges" focusable="false"><path v-for="p in sprites.diamond" :key="p.fill" :d="p.d" :fill="p.fill" /></svg></span>
                  </h3>
                  <p v-if="missed === n" class="fo__hint">No frame <b class="fo__num fo__num--ink">#{{ fmt(n) }}</b> on the wall yet.</p>
                  <button v-else type="button" class="fo__row fo__row--frame" :class="{ 'fo__row--at': at(0) }" :disabled="busy" @click="go" @mouseenter="cursor = 0">
                    <span class="fo__slot"><span class="fo__bevel">
                      <span class="fo__pic" :style="match ? { background: match.color, color: match.ink } : {}">
                        <GiftBox v-if="match?.gift === 'wrapped'" class="fo__gift" />
                        <img v-else-if="match?.photoUrl" :src="match.photoUrl" alt="">
                        <template v-else-if="match">{{ match.initials }}</template>
                        <TagGlyph v-else glyph="heart" color="#EE6A55" />
                      </span>
                    </span></span>
                    <span class="fo__text">
                      <span class="fo__title fo__title--frame">{{ match ? match.name || 'A gift' : busy ? 'Looking…' : `Go to heartbeat #${fmt(n)}` }}</span>
                      <span class="fo__sub fo__sub--tags">
                        <b class="fo__num fo__num--hot">#{{ fmt(n) }}</b>
                        <span v-for="p in pills" :key="p.key" class="fo__tag" :title="p.title">
                          <span class="fo__dot" aria-hidden="true">·</span>
                          <TagGlyph v-if="p.tag" :glyph="p.tag" :color="p.color" />
                          <i v-else class="fo__zone" :style="{ background: p.color }" />
                          {{ p.label }}
                        </span>
                      </span>
                    </span>
                    <span class="fo__act">{{ match ? 'Fly to it' : 'Go' }}</span>
                  </button>
                </section>

                <template v-else>
                  <section v-if="showMine || tags.length" class="fo__sec">
                    <h3 class="fo__h">
                      Light up on the wall
                      <span class="fo__rule" aria-hidden="true"><i /><svg width="10" height="10" viewBox="0 0 5 5" shape-rendering="crispEdges" focusable="false"><path v-for="p in sprites.diamond" :key="p.fill" :d="p.d" :fill="p.fill" /></svg></span>
                    </h3>
                    <div class="fo__chips">
                      <button
                        v-if="showMine"
                        type="button"
                        class="fo__chip"
                        :class="{ 'fo__chip--on': mineOn, 'fo__chip--off': !mine, 'fo__chip--at': at(0) }"
                        :aria-pressed="mineOn"
                        :aria-disabled="!mine"
                        @click="pickMine"
                        @mouseenter="cursor = 0"
                      >
                        <TagGlyph glyph="mine" :color="mineOn ? '#FFFFFF' : '#FFD27A'" :shade="mineOn ? '#8E1F1A' : '#07050A'" />
                        My <b class="fo__n">{{ fmt(mine) }}</b>
                      </button>
                      <button
                        v-for="(id, i) in tags"
                        :key="id"
                        type="button"
                        class="fo__chip"
                        :class="{ 'fo__chip--on': activeTag === id, 'fo__chip--off': !counts[id], 'fo__chip--at': at(offset.tags + i) }"
                        :aria-pressed="activeTag === id"
                        :aria-disabled="!counts[id]"
                        @click="pickTag(id)"
                        @mouseenter="cursor = offset.tags + i"
                      >
                        <TagGlyph :glyph="id" :color="activeTag === id ? '#FFFFFF' : TAG_STYLE[id].color" :shade="activeTag === id ? '#8E1F1A' : '#07050A'" />
                        {{ TAG_STYLE[id].plural }} <b class="fo__n">{{ fmt(counts[id] ?? 0) }}</b>
                      </button>
                    </div>
                  </section>

                  <section v-if="countries.length" class="fo__sec">
                    <h3 class="fo__h">
                      {{ q ? 'Countries' : 'Your country' }}
                      <span class="fo__rule" aria-hidden="true"><i /><svg width="10" height="10" viewBox="0 0 5 5" shape-rendering="crispEdges" focusable="false"><path v-for="p in sprites.diamond" :key="p.fill" :d="p.d" :fill="p.fill" /></svg></span>
                    </h3>
                    <div class="fo__rows">
                      <button
                        v-for="(c, i) in countries"
                        :key="c.code"
                        type="button"
                        class="fo__row"
                        :class="{ 'fo__row--at': at(offset.countries + i) && c.count, 'fo__row--on': activeCountry === c.code }"
                        :disabled="!c.count"
                        @click="pickCountry(c.code, c.count)"
                        @mouseenter="cursor = offset.countries + i"
                      >
                        <span class="fo__slot fo__slot--thin"><span class="fo__bevel fo__bevel--thin"><span class="fi fo__flag" :class="`fi-${c.code.toLowerCase()}`" aria-hidden="true" /></span></span>
                        <span class="fo__text">
                          <span class="fo__title">{{ c.name }}</span>
                          <span class="fo__sub">
                            <template v-if="c.rank"><b class="fo__num">{{ ordinal(c.rank) }}</b> of <b class="fo__num">{{ c.of }}</b> · <b class="fo__num">{{ fmt(c.count) }}</b> {{ c.count === 1 ? 'person' : 'people' }}</template>
                            <template v-else>No one yet</template>
                          </span>
                        </span>
                        <span v-if="c.count" class="fo__act">{{ activeCountry === c.code ? 'Lit · clear' : 'Light up' }}</span>
                      </button>
                    </div>
                  </section>

                  <section v-if="communities.length" class="fo__sec">
                    <h3 class="fo__h">
                      Communities
                      <span class="fo__rule" aria-hidden="true"><i /><svg width="10" height="10" viewBox="0 0 5 5" shape-rendering="crispEdges" focusable="false"><path v-for="p in sprites.diamond" :key="p.fill" :d="p.d" :fill="p.fill" /></svg></span>
                    </h3>
                    <div class="fo__rows">
                      <button
                        v-for="(c, i) in communities"
                        :key="c.id"
                        type="button"
                        class="fo__row"
                        :class="{ 'fo__row--at': at(offset.communities + i) }"
                        @click="pickCommunity(c.id)"
                        @mouseenter="cursor = offset.communities + i"
                      >
                        <span class="fo__slot fo__slot--thin"><span class="fo__comm"><UiIcon icon="people" :size="24" /></span></span>
                        <span class="fo__text">
                          <span class="fo__title fo__title--people">{{ c.name }}</span>
                          <span class="fo__sub"><b class="fo__num">{{ fmt(c.members) }}</b> members · <b class="fo__num">{{ ordinal(c.place) }}</b> on the wall</span>
                        </span>
                        <UiIcon icon="chevron" :size="24" class="fo__chev" />
                      </button>
                    </div>
                  </section>

                  <p v-if="!q" class="fo__hint">Type a number to fly to a heartbeat, like <b class="fo__num fo__num--ink">#4812</b>.</p>
                  <p v-else-if="!tags.length && !countries.length && !communities.length && !showMine" class="fo__hint">Nothing found for “<span class="fo__q">{{ query }}</span>”.</p>
                </template>
              </div>
            </div>
          </div>

          <button type="button" class="fo__boss" :style="bossStyle" aria-label="Close" title="Close (Esc)" @click="close">
            <svg class="fo__boss-art" viewBox="0 0 11 12" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
              <path v-for="p in sprites.boss" :key="p.fill" :d="p.d" :fill="p.fill" />
            </svg>
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Everything around the words is measured in art pixels: --p is one of them
   in CSS px (whole device pixels, canvas/folio.ts folioLayout). */
.fo { position: fixed; inset: 0; z-index: 40; pointer-events: none; }
.fo__scrim { position: absolute; inset: 0; background: rgba(7, 5, 10, 0.64); pointer-events: auto; transition: opacity 0.2s var(--ease); }
.fo__view {
  position: absolute;
  font-family: 'Pixelify Sans', var(--font);
  font-size: 15px;
  color: #EDE3E5;
  pointer-events: auto;
  transform-origin: 50% 0;
  transition: transform 0.34s cubic-bezier(0.3, 1.25, 0.4, 1), opacity 0.2s var(--ease);
}
.fo__art {
  position: absolute;
  left: calc(-1 * var(--p));
  top: calc(-1 * var(--p));
  image-rendering: pixelated;
  pointer-events: none;
}

/* The tab: red cloth from behind the pages, where the strap was. */
.fo__tab {
  position: absolute;
  left: calc(16 * var(--p));
  top: calc(-9 * var(--p));
  width: calc(31 * var(--p));
  height: calc(18 * var(--p));
  background: #07050A;
  clip-path: polygon(0 calc(2 * var(--p)), var(--p) calc(2 * var(--p)), var(--p) var(--p), calc(2 * var(--p)) var(--p), calc(2 * var(--p)) 0, calc(100% - 2 * var(--p)) 0, calc(100% - 2 * var(--p)) var(--p), calc(100% - var(--p)) var(--p), calc(100% - var(--p)) calc(2 * var(--p)), 100% calc(2 * var(--p)), 100% 100%, 0 100%);
  transition: transform 0.3s steps(4, end) 0.1s;
}
.fo__tab-face {
  position: absolute;
  inset: var(--p) var(--p) 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  gap: 8px;
  padding-top: calc(2.25 * var(--p));
  font-size: 17px;
  line-height: 18px;
  font-weight: 600;
  color: #FFFFFF;
  text-shadow: 0 2px 0 #8E1F1A;
  background:
    linear-gradient(90deg, transparent calc(100% - var(--p)), #B02A22 calc(100% - var(--p))),
    linear-gradient(180deg, #E8564A 0 var(--p), #CF312A var(--p) calc(7 * var(--p)), #B93429 calc(7 * var(--p)) calc(8 * var(--p)), #9E261E calc(8 * var(--p)));
  clip-path: polygon(0 var(--p), var(--p) var(--p), var(--p) 0, calc(100% - var(--p)) 0, calc(100% - var(--p)) var(--p), 100% var(--p), 100% 100%, 0 100%);
}
.fo__tab-mag { flex: none; margin-top: 2px; filter: drop-shadow(0 2px 0 #8E1F1A); }

/* The words on the page. */
.fo__words { position: absolute; display: flex; flex-direction: column; gap: 18px; }
.fo__ink {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 44px;
  padding: 0 2px 2px;
  border-bottom: 2px dashed rgba(238, 106, 85, 0.45);
  cursor: text;
}
.fo__ink:focus-within { border-bottom: 2px solid #EE6A55; }
.fo__ink-mag { flex: none; }
.fo__ink input {
  flex: 1;
  min-width: 0;
  height: 40px;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #EDE3E5;
  font: 500 17px var(--font);
}
.fo__ink input::placeholder { color: #9C8A91; font-family: 'Pixelify Sans', var(--font); font-weight: 400; font-size: 16px; }
.fo__ink input::-webkit-search-cancel-button { display: none; }
.fo__body { flex: 1; min-height: 0; margin: 0 -12px; padding: 0 12px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #4E1D23 transparent; }
.fo__list { display: flex; flex-direction: column; gap: 18px; padding-bottom: 2px; }
.fo__sec { display: flex; flex-direction: column; gap: 10px; }
.fo__h {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  font: 400 26px/1 'Jacquard 12', var(--font);
  color: #EE6A55;
}
.fo__rule { flex: 1; min-width: 24px; display: flex; align-items: center; transform: translateY(2px); }
.fo__rule i { flex: 1; height: 2px; background: #4E1D23; }
.fo__rule svg { flex: none; }

/* Chips: the book's, a red face when lit. */
.fo__chips { display: flex; flex-wrap: wrap; gap: 10px 8px; }
.fo__chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 12px;
  border: 2px solid #07050A;
  font: inherit;
  color: #EDE3E5;
  white-space: nowrap;
  background: linear-gradient(180deg, #4A333B 0 2px, #2C1D24 2px calc(100% - 4px), #170E12 calc(100% - 4px));
  cursor: pointer;
}
.fo__chip:hover { filter: brightness(1.22); }
.fo__chip:active { transform: translateY(1px); }
.fo__chip:focus-visible, .fo__chip--at { outline: 2px solid #EE6A55; outline-offset: 2px; }
.fo__chip--on { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; background: linear-gradient(180deg, #E8564A 0 2px, #CF312A 2px calc(100% - 4px), #8E1F1A calc(100% - 4px)); }
.fo__chip--off { opacity: 0.45; cursor: default; }
.fo__chip--off:hover { filter: none; }
.fo__n { font: 500 14px var(--font); color: #C9BABE; }
.fo__chip--on .fo__n { color: #FFFFFF; }

/* Rows: a country, a community, the frame with that number. */
.fo__rows { display: flex; flex-direction: column; gap: 2px; }
.fo__row {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 56px;
  margin: 0 -10px;
  padding: 6px 10px;
  border: 2px solid transparent;
  font: inherit;
  color: #EDE3E5;
  text-align: left;
  background: transparent;
  cursor: pointer;
}
.fo__row--frame { min-height: 68px; padding: 8px 10px; }
.fo__row--at { background: #2C1D24; border-color: #CF312A; }
.fo__row--on .fo__act { color: #FFD27A; }
.fo__row:disabled { opacity: 0.55; cursor: default; }
.fo__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: 0; }
/* A picture in a bevelled frame: black, then a pewter bevel lit from the top left. */
.fo__slot { flex: none; display: flex; padding: 3px; background: #07050A; }
.fo__slot--thin { padding: 2px; }
.fo__bevel { display: flex; padding: 3px; background: #3A2830; box-shadow: inset 3px 3px 0 #5E424B, inset -3px -3px 0 #22161B; }
.fo__bevel--thin { padding: 2px; box-shadow: inset 2px 2px 0 #5E424B, inset -2px -2px 0 #22161B; }
.fo__pic {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 2px solid #07050A;
  background: #2C1D24;
  color: #B3A3A7;
  font: 900 20px var(--font-pixel);
}
.fo__pic img, .fo__gift { width: 100%; height: 100%; object-fit: cover; display: block; }
.fo__flag { width: 32px; height: 24px; display: block; }
.fo__comm { width: 32px; height: 32px; display: grid; place-items: center; color: #6FE0F0; background: #183238; box-shadow: inset 2px 2px 0 #2B5158, inset -2px -2px 0 #0E1F23; }
.fo__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.fo__title { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fo__title--people { font: 500 16px var(--font); }
.fo__title--frame { font: 600 17px var(--font); color: #EE6A55; }
.fo__sub { font-size: 13px; color: #B3A3A7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fo__sub--tags { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; white-space: normal; }
.fo__tag { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.fo__dot { margin-right: 2px; }
.fo__zone { width: 10px; height: 10px; border: 2px solid #07050A; }
.fo__num { font: 500 13px var(--font); color: #C9BABE; }
.fo__num--hot { font: 600 14px var(--font); color: #FFD27A; }
.fo__num--ink { font: 600 15px var(--font); color: #EDE3E5; }
.fo__act { flex: none; font-size: 15px; font-weight: 600; color: #EE6A55; }
.fo__chev { flex: none; color: #B3A3A7; }
.fo__hint { margin: 0; font-size: 15px; line-height: 1.45; color: #B3A3A7; }
.fo__q { font-family: var(--font); color: #EDE3E5; }

/* Close: a pewter boss on the top-right corner. */
.fo__boss {
  position: absolute;
  width: calc(11 * var(--p));
  height: calc(12 * var(--p));
  min-width: 44px;
  min-height: 44px;
  display: grid;
  place-items: start center;
  padding: 0;
  border: 0;
  color: #241A1F;
  background: transparent;
  cursor: pointer;
}
.fo__boss-art { width: calc(11 * var(--p)); height: calc(12 * var(--p)); }
.fo__boss:hover { color: #CF312A; }
.fo__boss:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; color: #CF312A; }

/* Opening and closing: the folio drops in, the tab pops up from behind the pages. */
.fo-enter-from .fo__scrim, .fo-leave-to .fo__scrim { opacity: 0; }
.fo-enter-from .fo__view { opacity: 0; transform: translateY(-22px) scale(0.96); }
.fo-enter-from .fo__tab { transform: translateY(calc(10 * var(--p))); }
.fo-leave-active .fo__view { transition: transform 0.16s ease-in, opacity 0.16s ease-in; }
.fo-leave-to .fo__view { opacity: 0; transform: translateY(-14px) scale(0.98); }

/* Effects off or less motion asked for: it simply appears. */
:global(.rm-calm) .fo__scrim, :global(.rm-calm) .fo__view, :global(.rm-calm) .fo__tab { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .fo__scrim, .fo__view, .fo__tab { transition: none; }
}
</style>
