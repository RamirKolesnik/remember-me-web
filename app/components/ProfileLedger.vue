<script setup lang="ts">
import { daysOnWall, hashNum, SEAL_ORDER } from '~/shared/profileBook'
import { cellsToHeart } from '~/shared/wall'

// The ledger on a profile's Overview: how long it is on the wall, its
// heartbeats and seals (and the gifts given, for its owner's eyes only; on
// somebody else's, how close to the heart it gets), the seals earned, the
// latest frames.
const props = defineProps<{ given?: number }>()
const { own, profile, frames, seals, book } = useShownProfile()

const earned = computed(() => seals.value.filter((s) => s.count > 0))
const latest = computed(() => frames.value.slice(-3).reverse())
const first = computed(() => frames.value[0]?.beatAt ?? profile.value?.createdAt ?? null)
const now = ref<number | null>(null)
onMounted(() => { now.value = Date.now() })
const days = computed(() => (now.value === null ? 0 : daysOnWall(first.value, now.value)))
const closest = computed(() => Math.min(...frames.value.map((f) => cellsToHeart(f.x, f.y, f.size))))
</script>

<template>
  <div class="bk__row">
    <h2 class="bk__h2">Ledger</h2>
    <span class="bk__meta"><span class="bk__num">{{ days }}</span> {{ days === 1 ? 'day' : 'days' }} on the wall</span>
  </div>
  <dl class="bk__rows pl__rows">
    <div><dt>Heartbeats</dt><dd><b class="bk__num">{{ frames.length }}</b></dd></div>
    <div><dt>Seals</dt><dd><b class="bk__num">{{ earned.length }}</b><span class="bk__meta">of {{ SEAL_ORDER.length }}</span></dd></div>
    <div v-if="own"><dt>Gifts given</dt><dd><b class="bk__num">{{ props.given ?? 0 }}</b></dd></div>
    <div v-else-if="frames.length"><dt>To the heart</dt><dd><b class="bk__num">{{ closest }}</b><span class="bk__meta">{{ closest === 1 ? 'cell' : 'cells' }}</span></dd></div>
  </dl>

  <div class="bk__row">
    <span class="bk__label">Seals</span>
    <button type="button" class="bk__link" @click="book.go('medals')">All seals</button>
  </div>
  <div v-if="earned.length" class="pl__seals">
    <button v-for="s in earned" :key="s.id" type="button" class="pl__seal" :title="s.label" :aria-label="`${s.label} ×${s.count}`" @click="book.pickSeal(s.id)">
      <PixelSprite :sprite="{ kind: 'wax', id: s.id }" />
      <span class="bk__num pl__times">×{{ s.count }}</span>
    </button>
  </div>
  <p v-else class="bk__small">None yet.</p>

  <div class="bk__row">
    <span class="bk__label">Latest</span>
    <button type="button" class="bk__link" @click="book.go('frames')">All frames</button>
  </div>
  <div class="bk__mini-row">
    <button v-for="f in latest" :key="f.id" type="button" class="bk__mini" :title="f.name" @click="book.pickFrame(f.id)">
      <PewterPhoto mini :photo="11" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
      <span class="bk__mini-cap">{{ hashNum(f.number) }}</span>
    </button>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pl__rows > div { padding-block: calc(1.25 * var(--p)); align-items: baseline; }
.pl__rows dd { gap: 6px; align-items: baseline; }
.pl__rows dd .bk__num { font-size: max(15px, calc(4.5 * var(--p))); color: #EE6A55; }
.pl__seals { display: flex; flex-wrap: wrap; align-items: flex-end; gap: calc(4 * var(--p)); }
.pl__seal { display: flex; flex-direction: column; align-items: center; gap: var(--p); padding: 0; border: 0; background: none; cursor: pointer; }
.pl__seal:hover :deep(canvas) { filter: brightness(1.18); }
.pl__seal:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.pl__times { font-size: max(12px, calc(3.25 * var(--p))); color: #EDE3E5; }
</style>
