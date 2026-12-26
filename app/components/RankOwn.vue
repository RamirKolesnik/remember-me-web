<script setup lang="ts">
import { COMMUNITY_THRESHOLD } from '~/shared/community'
import { countryName, ordinal } from '~/shared/countries'
import { pointsLines, type RankLight, type RankPage } from '~/shared/ranks'
import { formatShare } from '~/shared/stats'
import { NOTHING_SOLD } from '~/shared/wall'

// The left page of the ranks: where the visitor's country, the community they
// head, or they themselves stand, and for buyers what the points are made of.
// With no place yet: how to get one.
const props = defineProps<{ page: RankPage }>()
const emit = defineEmits<{ light: [l: RankLight] }>()

const ranks = useRanks()
const me = useMe()
const profile = useProfileBook()
const own = computed(() => ranks.own.value[props.page])
const total = computed(() => ranks.totals.value[props.page])
const loading = computed(() => !ranks.rows.value[props.page])
const LABEL: Record<RankPage, string> = { countries: 'Your country', communities: 'Your community', buyers: 'Your place' }
const fmt = (n: number) => n.toLocaleString('en-US')

const country = computed(() => ranks.myCountry.value)
const share = computed(() => {
  const s = ranks.stats.value
  return s && own.value ? formatShare(own.value.value, s.total - s.unknown) : ''
})
/** "32 · 396 frames · 22%": of how many, and its own numbers. */
const figures = computed(() => {
  const r = own.value
  if (!r) return ''
  const n = props.page === 'countries' ? `${fmt(r.value)} ${r.value === 1 ? 'frame' : 'frames'} · ${share.value}` : `${fmt(r.value)} members`
  return `${fmt(total.value)} · ${n}`
})
const lines = computed(() => pointsLines(ranks.myRank.value?.zones ?? NOTHING_SOLD))
</script>

<template>
  <span class="bk__label">{{ LABEL[page] }}</span>

  <!-- Buyers: the place and the sum it comes from, zone by zone. -->
  <template v-if="page === 'buyers'">
    <div class="bk__show ro__show">
      <template v-if="own">
        <PewterPhoto :photo="18" :src="own.photoUrl ?? null" :initials="own.initials" :color="own.color" />
        <b class="bk__num ro__place">{{ ordinal(own.place) }}</b>
        <span class="bk__meta">of <span class="bk__num">{{ fmt(total) }}</span> {{ total === 1 ? 'buyer' : 'buyers' }}</span>
      </template>
      <template v-else>
        <b class="bk__title">{{ loading ? 'One moment' : 'No place yet' }}</b>
        <p v-if="!loading" class="bk__small">Every frame you buy brings points: the closer to the heart, the more.</p>
      </template>
    </div>
    <dl class="bk__rows ro__sum">
      <div v-for="z in lines" :key="z.id" :class="{ 'ro__none': own && !z.frames }">
        <dt><i class="bk__dot" :style="{ background: z.color }" aria-hidden="true" />{{ z.name }}</dt>
        <dd v-if="own"><span class="bk__num ro__times">{{ fmt(z.frames) }} × {{ z.each }}</span><b class="bk__num">{{ fmt(z.points) }}</b></dd>
        <dd v-else><b class="bk__num">{{ z.each }}</b></dd>
      </div>
      <div v-if="own" class="ro__total"><dt>Points</dt><dd><b class="bk__num">{{ fmt(own.value) }}</b></dd></div>
    </dl>
    <p v-if="own" class="bk__small">Gifts don't count, given or opened.</p>
    <button v-else type="button" class="bk__cta" @click="profile.toBuy('me')"><BookIcon icon="heart" /> Immortalize yourself</button>
  </template>

  <!-- The country or the community: its place, its numbers, its light on the wall. -->
  <div v-else-if="own" class="bk__show">
    <PewterPhoto :photo="26" :src="own.photoUrl ?? null" :flag="own.flag" :initials="own.initials" :color="own.color" />
    <b class="bk__who">{{ own.name }}</b>
    <b class="bk__num ro__place">{{ ordinal(own.place) }}</b>
    <span class="bk__meta">of <NumText :text="figures" /></span>
    <button type="button" class="bk__chip" @click="emit('light', own.light!)"><BookIcon icon="eye" /> Show on the wall</button>
  </div>
  <div v-else-if="loading" class="bk__show"><b class="bk__title">One moment</b></div>
  <div v-else-if="page === 'countries'" class="bk__show">
    <template v-if="country">
      <PewterPhoto :photo="26" :src="null" :flag="country" />
      <b class="bk__who">{{ countryName(country) }}</b>
    </template>
    <p class="bk__small ro__words">{{ country ? 'No one from here is on the wall yet.' : 'Buy a frame and your country takes its place here.' }}</p>
    <button type="button" class="bk__chip" @click="profile.toBuy('me')"><BookIcon icon="heart" /> {{ country ? 'Be the first' : 'Immortalize yourself' }}</button>
  </div>
  <div v-else class="bk__show">
    <span class="ro__empty">
      <PixelSprite class="ro__ground" :sprite="{ kind: 'ground', photo: 26 }" />
      <PixelSprite class="ro__frame" :sprite="{ kind: 'frame', photo: 26 }" />
    </span>
    <b class="bk__title">None yet</b>
    <p class="bk__small ro__words">When more than <span class="bk__num">{{ COMMUNITY_THRESHOLD }}</span> people settle round your frame with “Claim a spot nearby”, you can name your community.</p>
    <button v-if="me.has.value.frames" type="button" class="bk__chip" @click="profile.go('frames')"><BookIcon icon="frame" /> Your frames</button>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.ro__show { gap: calc(1.5 * var(--p)); }
.ro__place { font-size: max(24px, calc(8 * var(--p))); line-height: 1.1; color: #EE6A55; }
.ro__empty { position: relative; flex: none; width: calc(40 * var(--p)); height: calc(41 * var(--p)); }
.ro__ground { position: absolute; left: calc(5 * var(--p)); top: calc(5 * var(--p)); }
.ro__frame { position: absolute; left: 0; top: 0; }
.ro__words { max-width: calc(78 * var(--p)); }
.ro__sum > div { padding-block: calc(1.25 * var(--p)); }
.ro__sum dt { display: flex; align-items: center; gap: calc(2 * var(--p)); }
.ro__sum dd { gap: calc(3 * var(--p)); }
.ro__sum dd b { min-width: calc(12 * var(--p)); text-align: right; color: #EE6A55; }
.ro__times { font-weight: 500; color: #B3A3A7; }
.ro__none { opacity: 0.45; }
.ro__total { border-bottom: 0 !important; }
.ro__total dt { color: #EDE3E5; }
.ro__total dd b { font-size: max(15px, calc(4.5 * var(--p))); }
</style>
