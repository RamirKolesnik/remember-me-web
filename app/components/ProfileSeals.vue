<script setup lang="ts">
import type { ShownFrame } from '~/composables/useShownProfile'
import { hashNum, type Seal } from '~/shared/profileBook'
import type { TagId } from '~/shared/wall'

// The seals of the profile shown (the visitor's own or somebody's,
// useShownProfile): every tag its frames carry, as the wax seals of the
// frames' cards, hanging from two pewter rods, three on each, how many of
// each under it; one not earned yet hangs dark. The one picked shows big on
// the left page with the frames that carry it. Seeing your own puts out the
// header's red dot (useMe.seeSeals).
defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const shown = useShownProfile()
const { own, seals, book } = shown
const ui = book.ui

/** Each seal's ribbon, art pixels: they hang a little differently. */
const RIBBON: Record<TagId, number> = { 'founder': 5, 'lucky': 8, 'heart-neighbour': 6, 'first-wave': 7, 'first-in-zone': 5, 'last-spot': 8 }

const rows = computed(() => [seals.value.slice(0, 3), seals.value.slice(3)])
const earned = computed(() => seals.value.filter((s) => s.count > 0))
const total = computed(() => seals.value.reduce((n, s) => n + s.count, 0))
const sel = computed<Seal>(() => seals.value.find((s) => s.id === ui.seal) ?? earned.value[0] ?? seals.value[0]!)
const byId = computed(() => new Map(shown.frames.value.map((f) => [f.id, f])))
const on = computed(() => sel.value.frames.map((id) => byId.value.get(id)).filter((f): f is ShownFrame => !!f))
const times = (s: Seal) => (s.count ? `×${s.count}` : 'Not yet')

if (own) {
  onMounted(() => me.seeSeals())
  watch(total, () => me.seeSeals())
}
</script>

<template>
  <!-- The seal picked. -->
  <template v-if="side === 'left'">
    <span class="bk__label">Seal</span>
    <div class="bk__show ps__one">
      <PixelSprite :sprite="{ kind: 'seal', id: sel.id, len: 4, dim: !sel.count }" :scale="2" />
      <b class="bk__title">{{ sel.label }}<span v-if="sel.count > 1" class="bk__num ps__count">×{{ sel.count }}</span></b>
      <p class="bk__small ps__line">{{ sel.title }}</p>
      <template v-if="on.length">
        <span class="bk__label">{{ own ? 'On your frames' : 'On their frames' }}</span>
        <div class="bk__mini-row ps__frames">
          <button v-for="f in on.slice(0, 4)" :key="f.id" type="button" class="bk__mini" :title="f.name" @click="book.pickFrame(f.id)">
            <PewterPhoto mini :photo="11" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
            <span class="bk__mini-cap">{{ hashNum(f.number) }}</span>
          </button>
        </div>
        <span v-if="on.length > 4" class="bk__small">and <span class="bk__num">{{ on.length - 4 }}</span> more</span>
      </template>
      <span v-else class="bk__small ps__not">Not yet</span>
    </div>
  </template>

  <div v-else class="bk__body">
    <div class="bk__row">
      <h2 class="bk__h2">Seals</h2>
      <span class="bk__meta"><span class="bk__num">{{ earned.length }}</span> of <span class="bk__num">{{ seals.length }}</span><template v-if="side === 'right'"> · <span class="bk__num">{{ total }}</span> in all</template></span>
    </div>
    <div class="ps__board">
      <div v-for="(row, r) in rows" :key="r" class="ps__row">
        <PixelSprite class="ps__rod" :sprite="{ kind: 'rod', w: 89 }" />
        <button
          v-for="s in row"
          :key="s.id"
          type="button"
          class="ps__seal"
          :class="{ 'ps__seal--on': s.id === sel.id, 'ps__seal--miss': !s.count }"
          :aria-pressed="s.id === sel.id"
          @click="ui.seal = s.id"
        >
          <span class="ps__box"><PixelSprite :sprite="{ kind: 'seal', id: s.id, len: RIBBON[s.id], dim: !s.count }" /></span>
          <span class="ps__name">{{ s.label }}</span>
          <span class="ps__times" :class="{ 'bk__num': s.count > 0 }">{{ times(s) }}</span>
        </button>
      </div>
    </div>

    <!-- A phone has no left page: the seal picked comes under the board. -->
    <div v-if="side === 'phone'" class="bk__col ps__under">
      <b class="bk__title ps__title-s">{{ sel.label }}<span v-if="sel.count > 1" class="bk__num ps__count">×{{ sel.count }}</span></b>
      <p class="bk__small">{{ sel.title }}</p>
      <div v-if="on.length" class="bk__mini-row">
        <button v-for="f in on.slice(0, 4)" :key="f.id" type="button" class="bk__mini" :title="f.name" @click="book.pickFrame(f.id)">
          <PewterPhoto mini :photo="9" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
          <span class="bk__mini-cap">{{ hashNum(f.number) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.ps__one { gap: calc(2.5 * var(--p)); }
/* Vue drops the space before it: the gap is a margin. */
.ps__count { margin-left: 0.3em; font-size: 0.6em; color: #FFD27A; }
.ps__line { max-width: calc(80 * var(--p)); }
.ps__frames { justify-content: center; }
.ps__not { color: #8A7880; }

.ps__board { position: relative; display: flex; flex-direction: column; gap: calc(2 * var(--p)); }
.ps__row { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding-top: calc(2 * var(--p)); }
.ps__rod { position: absolute; left: 0; top: 0; }
.ps__seal {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--p);
  padding: 0 0 calc(1.5 * var(--p));
  border: 0;
  font: inherit;
  font-size: max(12px, calc(3.25 * var(--p)));
  line-height: 1.15;
  text-align: center;
  color: #EDE3E5;
  background: none;
  cursor: pointer;
}
.ps__seal:hover :deep(canvas) { filter: brightness(1.18); }
.ps__seal:focus-visible { outline: 2px solid #EE6A55; outline-offset: 1px; }
.ps__box { display: flex; justify-content: center; align-items: flex-start; height: calc(27 * var(--p)); }
.ps__name { min-height: 2.3em; display: flex; align-items: center; }
.ps__seal--miss .ps__name { color: #8A7880; }
.ps__times { font-size: max(12px, calc(3.25 * var(--p))); color: #B3A3A7; }
.ps__times.bk__num { color: #EDE3E5; }
.ps__seal--miss .ps__times { opacity: 0.55; }
.ps__seal--on::after { content: ''; position: absolute; left: calc(3 * var(--p)); right: calc(3 * var(--p)); bottom: 0; height: var(--p); background: #EE6A55; }
.ps__under { gap: calc(2 * var(--p)); padding-top: calc(2 * var(--p)); border-top: 2px dotted rgba(238, 106, 85, 0.3); }
.ps__title-s { font-size: max(22px, calc(7.5 * var(--p))); }
</style>
