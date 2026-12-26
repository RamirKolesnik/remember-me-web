<script setup lang="ts">
import type { ShownFrame } from '~/composables/useShownProfile'
import { hashNum, shortDay } from '~/shared/profileBook'
import { cardSeals } from '~/shared/tags'
import { tierOf } from '~/shared/tiers'
import { zoneOfCell, type TagId } from '~/shared/wall'

// Every frame of the profile shown (the visitor's own or somebody's,
// useShownProfile), newest first, each with its seals' glyphs; the one picked
// on the right page in its pewter frame, its note and seals and a flight to it
// on the wall. On your own, also the community round it when it has people
// round it or heads one (CommunityEditor, from the old My frames page) and
// the postcard to share it (usePostcard), at any time; on somebody's, the
// flight through all of them. Every frame is always on the
// public profile too.
defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const { own, frames, flyThrough, book } = useShownProfile()
const { milestones } = usePricing()
const postcard = usePostcard()
const ui = book.ui

const list = computed(() => [...frames.value].reverse())
const sel = computed<ShownFrame | null>(() => frames.value.find((f) => f.id === ui.frame) ?? list.value[0] ?? null)
const zone = (f: ShownFrame) => tierOf(zoneOfCell(f.x, f.y).id).name
const sealsOf = (f: ShownFrame) => cardSeals(f, milestones.value).map((s) => s.id).filter((id): id is TagId => id !== 'heart')
const community = computed(() => {
  const f = sel.value
  if (!own || !f) return null
  const members = f.members ?? 0
  const headed = me.communities.value.find((c) => c.headFrameId === f.id) ?? null
  return headed || (members > 0 && !f.inGroup) ? { members, own: headed } : null
})
function pick(id: number) {
  ui.frame = id
  ui.community = false
}
</script>

<template>
  <!-- The list. -->
  <template v-if="side === 'left'">
    <div class="bk__row">
      <span class="bk__label">{{ own ? 'Your frames' : 'Their frames' }}</span>
      <span class="bk__meta"><span class="bk__num">{{ list.length }}</span> {{ list.length === 1 ? 'heartbeat' : 'heartbeats' }}</span>
    </div>
    <div class="bk__body pf__list">
      <button v-for="f in list" :key="f.id" type="button" class="pf__row" :class="{ 'pf__row--on': f.id === sel?.id }" :aria-pressed="f.id === sel?.id" @click="pick(f.id)">
        <PewterPhoto mini :photo="9" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
        <span class="bk__col pf__words">
          <b>{{ f.name }}</b>
          <span class="bk__meta"><span class="bk__num">{{ hashNum(f.number) }}</span> · {{ zone(f) }}<template v-if="f.beatAt"> · <span class="bk__num">{{ shortDay(f.beatAt) }}</span></template></span>
          <span v-if="sealsOf(f).length" class="pf__glyphs"><PixelSprite v-for="t in sealsOf(f)" :key="t" :sprite="{ kind: 'glyph', id: t }" /></span>
        </span>
      </button>
    </div>
    <p v-if="own" class="bk__small">Every frame bought with your key is here, and on your public profile.</p>
  </template>

  <!-- The frame picked, or its community. -->
  <template v-else-if="sel">
    <template v-if="side === 'phone'">
      <div class="bk__body">
        <div class="bk__row">
          <h2 class="bk__h2">Frames</h2>
          <span class="bk__meta"><span class="bk__num">{{ list.length }}</span> {{ list.length === 1 ? 'heartbeat' : 'heartbeats' }}</span>
        </div>
        <div class="bk__col pf__list pf__list--phone">
          <button v-for="f in list" :key="f.id" type="button" class="pf__row" :class="{ 'pf__row--on': f.id === sel.id }" :aria-pressed="f.id === sel.id" @click="pick(f.id)">
            <PewterPhoto mini :photo="9" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
            <span class="bk__col pf__words">
              <b>{{ f.name }}</b>
              <span class="bk__meta"><span class="bk__num">{{ hashNum(f.number) }}</span> · {{ zone(f) }}</span>
              <span v-if="sealsOf(f).length" class="pf__glyphs"><PixelSprite v-for="t in sealsOf(f)" :key="t" :sprite="{ kind: 'glyph', id: t }" /></span>
            </span>
          </button>
        </div>
        <template v-if="ui.community && community">
          <button type="button" class="bk__link pf__back" @click="ui.community = false">← Back to the frame</button>
          <CommunityEditor :frame="sel" :members="community.members" :community="community.own" @saved="me.setCommunity" />
        </template>
        <template v-else>
          <span class="bk__label pf__head">Heartbeat <span class="bk__num">{{ hashNum(sel.number) }}</span></span>
          <p v-if="sel.note" class="bk__people">{{ sel.note }}</p>
        </template>
      </div>
      <!-- Under the list, however long it is. -->
      <div v-if="!(ui.community && community)" class="pf__acts">
        <button v-if="own" type="button" class="bk__chip" @click="postcard.open(sel)"><BookIcon icon="share" /> Share</button>
        <button type="button" class="bk__chip" @click="book.flyTo(sel)"><BookIcon icon="plane" /> Fly to it</button>
        <button v-if="flyThrough && list.length > 1" type="button" class="bk__chip" @click="flyThrough">Fly to all</button>
        <button v-if="community" type="button" class="bk__chip" @click="ui.community = true"><BookIcon icon="people" /> {{ community.own ? community.own.name : 'Community' }}</button>
      </div>
    </template>

    <template v-else>
      <div class="bk__row">
        <span class="bk__label">Heartbeat <span class="bk__num">{{ hashNum(sel.number) }}</span></span>
        <span class="bk__meta">{{ zone(sel) }}<template v-if="sel.beatAt"> · <span class="bk__num">{{ shortDay(sel.beatAt) }}</span></template></span>
      </div>
      <div v-if="ui.community && community" class="bk__body">
        <button type="button" class="bk__link pf__back" @click="ui.community = false">← Back to the frame</button>
        <CommunityEditor :frame="sel" :members="community.members" :community="community.own" @saved="me.setCommunity" />
      </div>
      <template v-else>
        <div class="bk__body pf__one">
          <PewterPhoto :photo="24" :src="sel.photoUrl" :initials="sel.initials" :color="sel.color" :ink="sel.ink" />
          <b class="bk__who">{{ sel.name }}</b>
          <p v-if="sel.note" class="bk__people pf__note">{{ sel.note }}</p>
          <div v-if="sealsOf(sel).length" class="pf__waxes">
            <PixelSprite v-for="t in sealsOf(sel)" :key="t" :sprite="{ kind: 'wax', id: t }" />
          </div>
        </div>
        <div class="pf__acts">
          <button v-if="own" type="button" class="bk__chip" @click="postcard.open(sel)"><BookIcon icon="share" /> Share</button>
          <button type="button" class="bk__chip" @click="book.flyTo(sel)"><BookIcon icon="plane" /> Fly to it</button>
          <button v-if="flyThrough && list.length > 1" type="button" class="bk__chip" @click="flyThrough">Fly through all</button>
          <button v-if="community" type="button" class="bk__chip" @click="ui.community = true"><BookIcon icon="people" /> {{ community.own ? community.own.name : 'Community' }}</button>
        </div>
      </template>
    </template>
  </template>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pf__list { gap: calc(1.5 * var(--p)); }
.pf__list--phone { overflow: visible; }
.pf__row {
  display: flex;
  align-items: center;
  gap: calc(3 * var(--p));
  padding: var(--p) calc(1.5 * var(--p));
  border: 0;
  font: inherit;
  text-align: left;
  color: #EDE3E5;
  background: none;
  cursor: pointer;
}
.pf__row:hover { background: #1F1419; }
.pf__row--on, .pf__row--on:hover { background: #2C1D24; box-shadow: inset var(--p) 0 0 #CF312A; }
.pf__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: -2px; }
.pf__words { flex: 1; }
.pf__words b { font-family: var(--font); font-weight: 600; font-size: max(13px, calc(3.6 * var(--p))); overflow-wrap: anywhere; }
.pf__glyphs { display: flex; gap: calc(1.5 * var(--p)); }
.pf__one { align-items: center; text-align: center; gap: calc(2 * var(--p)); }
.pf__note { white-space: pre-line; }
.pf__waxes { display: flex; gap: calc(4 * var(--p)); justify-content: center; }
.pf__acts { flex: none; display: flex; flex-wrap: wrap; gap: calc(2 * var(--p)); }
.pf__back { align-self: flex-start; }
.pf__head { margin-top: calc(2 * var(--p)); }
</style>
