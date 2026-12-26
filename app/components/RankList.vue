<script setup lang="ts">
import { COMMUNITY_THRESHOLD } from '~/shared/community'
import { pointsLines, type RankLight, type RankPage } from '~/shared/ranks'
import { NOTHING_SOLD } from '~/shared/wall'

// The ledger of one page of the ranks: every country, or the first fifty
// communities or buyers. A phone has no left page: what the points are and
// the visitor's own line, when it is not among the first few, come here too.
const props = defineProps<{ page: RankPage; phone: boolean }>()
const emit = defineEmits<{ light: [l: RankLight] }>()

const ranks = useRanks()
const profile = useProfileBook()
watch(() => props.page, (p) => { void ranks.load(p) }, { immediate: true })

const WORDS: Record<RankPage, { title: string; unit: string }> = {
  countries: { title: 'Countries', unit: 'frames' },
  communities: { title: 'Communities', unit: 'members' },
  buyers: { title: 'Buyers', unit: 'points' },
}
const words = computed(() => WORDS[props.page])
const rows = computed(() => ranks.rows.value[props.page])
const total = computed(() => ranks.totals.value[props.page])
const own = computed(() => ranks.own.value[props.page])
/** Lines of the list a phone surely shows without scrolling. */
const IN_SIGHT = 6
const pinned = computed(() => (props.phone && !rows.value?.slice(0, IN_SIGHT).some((r) => r.mine) ? own.value : null))
// Back from somebody's profile, the list is where it was left (until the book closes).
const list = ref<HTMLElement | null>(null)
watch(list, (el) => { if (el) el.scrollTop = ranks.scroll[props.page] }, { flush: 'post' })
const onScroll = () => { if (list.value) ranks.scroll[props.page] = list.value.scrollTop }
const failed = computed(() => ranks.failed[props.page] && !rows.value?.length)
const zones = pointsLines(NOTHING_SOLD)
const fmt = (n: number) => n.toLocaleString('en-US')
</script>

<template>
  <div class="bk__row">
    <h2 class="bk__h2">{{ words.title }}</h2>
    <span class="bk__meta rt__meta"><span v-if="total" class="rt__total"><span class="bk__num">{{ fmt(total) }}</span> · </span><span class="rt__by">by </span>{{ words.unit }}</span>
  </div>
  <p v-if="phone && page === 'buyers'" class="bk__small rt__zones">
    <span v-for="z in zones" :key="z.id"><i :style="{ background: z.color }" aria-hidden="true" />{{ z.name }} <span class="bk__num">{{ z.each }}</span></span>
  </p>

  <p v-if="failed" class="bk__small bk__small--bad" role="alert">
    Couldn't open the ranks. <button type="button" class="bk__link" @click="ranks.load(page, true)">Try again</button>
  </p>
  <p v-else-if="!rows" class="bk__small" role="status">Counting…</p>
  <p v-else-if="!rows.length" class="bk__small">
    <template v-if="page === 'communities'">No communities yet. When more than <span class="bk__num">{{ COMMUNITY_THRESHOLD }}</span> people settle round one frame, its owner can name it.</template>
    <template v-else>Nobody yet. <button type="button" class="bk__link" @click="profile.toBuy('me')">Be the first</button></template>
  </p>
  <ol v-else :key="page" ref="list" class="bk__body rt__list" @scroll.passive="onScroll">
    <li v-for="r in rows" :key="r.key"><RankLine :row="r" :unit="words.unit" @light="emit('light', $event)" /></li>
    <li v-if="total > rows.length" class="bk__small rt__more">and <span class="bk__num">{{ fmt(total - rows.length) }}</span> more</li>
  </ol>
  <div v-if="pinned" class="rt__own"><RankLine :row="pinned" :unit="words.unit" @light="emit('light', $event)" /></div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.rt__meta { white-space: nowrap; }
@media (max-width: 374px) {
  .rt__total, .rt__by { display: none; }
}
.rt__list { margin-block: 0; padding-block: 0; list-style: none; gap: 0; }
.rt__more { padding: calc(2 * var(--p)) 0; text-align: center; }
.rt__own { flex: none; padding-top: var(--p); border-top: 2px dotted rgba(238, 106, 85, 0.3); }
.rt__zones { display: flex; flex-wrap: wrap; gap: 2px 12px; }
.rt__zones > span { white-space: nowrap; }
.rt__zones i { display: inline-block; width: 8px; height: 8px; margin-right: 5px; border: 1px solid #07050A; }
</style>
