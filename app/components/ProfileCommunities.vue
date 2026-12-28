<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import { openFounding } from '~/composables/useFounding'
import { COMMUNITY_THRESHOLD, membersToGo } from '~/shared/community'
import { GROUP_KINDS, groupRows, type GroupKind, type GroupRow } from '~/shared/myGroups'
import { hashNum } from '~/shared/profileBook'
import type { RankLight } from '~/shared/ranks'

// The groups the visitor's frames are part of (the owner's idea, 27.12.2026):
// what waits for a name, the communities they lead, the ones they settled in,
// and the groups still growing round their frames. The one picked on the right
// page: its picture and words, its head's frame to fly to, the way to see it on
// the wall, and for their own the parchment that names or changes it
// (CommunityScroll.vue).
defineProps<{ side: 'left' | 'right' | 'phone' }>()
const emit = defineEmits<{ light: [l: RankLight] }>()
const me = useMe()
const book = useProfileBook()
const ui = book.ui
const postcard = usePostcard()
const route = useRoute()

const rows = computed(() => groupRows(me.frames.value, me.communities.value, me.groups.value))
const sel = computed<GroupRow | null>(() => rows.value.find((r) => r.head === ui.group) ?? rows.value[0] ?? null)
const HEADINGS: Record<GroupKind, string> = { name: 'Waiting for a name', lead: 'You lead', in: 'You are in', grow: 'Growing' }
const parts = computed(() => GROUP_KINDS.map((kind) => ({ kind, rows: rows.value.filter((r) => r.kind === kind) })).filter((p) => p.rows.length))

/** The head's frame: one of theirs, or somebody else's. */
const headOf = (r: GroupRow): WallFrame | null => me.frames.value.find((f) => f.id === r.head) ?? me.groups.value.find((g) => g.head.id === r.head)?.head ?? null
const head = computed(() => (sel.value ? headOf(sel.value) : null))
const handle = computed(() => (sel.value?.kind === 'in' ? me.groups.value.find((g) => g.head.id === sel.value!.head)?.headHandle ?? null : null))
const titleOf = (r: GroupRow) => r.name || `Round ${headOf(r)?.name ?? 'a frame'}`
const hearts = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'heart' : 'hearts'}`
const lineOf = (r: GroupRow) => (r.kind === 'grow' ? `${r.members - 1} of ${COMMUNITY_THRESHOLD + 1} people` : hearts(r.members))
const pic = (r: GroupRow) => ({ src: r.photoUrl ?? headOf(r)?.photoUrl ?? null, initials: headOf(r)?.initials, color: headOf(r)?.color, ink: headOf(r)?.ink })
/** The visitor's own frames in somebody else's group. */
const mine = computed(() => (sel.value?.mine ?? []).flatMap((id) => me.frames.value.find((f) => f.id === id) ?? []))
const togo = computed(() => (sel.value ? membersToGo(sel.value.members - 1) : 0))

const write = () => { if (sel.value) void openFounding(sel.value.head, route.query, true) }
const show = () => { if (sel.value?.id) emit('light', { community: sel.value.id }) }
</script>

<template>
  <!-- The list; a phone has it over the one picked. -->
  <template v-if="side === 'left'">
    <div class="bk__row">
      <span class="bk__label">Your communities</span>
      <span v-if="rows.length" class="bk__meta bk__num">{{ rows.length }}</span>
    </div>
    <div v-if="rows.length" class="bk__body pc__list">
      <template v-for="p in parts" :key="p.kind">
        <span class="bk__label pc__part">{{ HEADINGS[p.kind] }}</span>
        <button v-for="r in p.rows" :key="r.head" type="button" class="pc__row" :class="{ 'pc__row--on': r.head === sel?.head }" :aria-pressed="r.head === sel?.head" @click="ui.group = r.head">
          <PewterPhoto mini :photo="9" v-bind="pic(r)" />
          <span class="bk__col pc__words">
            <b>{{ titleOf(r) }}</b>
            <span class="bk__meta"><NumText :text="lineOf(r)" /></span>
          </span>
          <span v-if="r.kind === 'name'" class="pc__bead" aria-hidden="true" />
        </button>
      </template>
    </div>
    <div v-else class="bk__show">
      <BookIcon icon="people" class="pc__nobody" />
      <b class="bk__title">None yet</b>
    </div>
  </template>

  <template v-else>
    <div class="bk__body pc__page">
      <template v-if="side === 'phone'">
        <h2 class="bk__h2">Communities</h2>
        <template v-for="p in parts" :key="p.kind">
          <span class="bk__label pc__part">{{ HEADINGS[p.kind] }}</span>
          <button v-for="r in p.rows" :key="r.head" type="button" class="pc__row" :class="{ 'pc__row--on': r.head === sel?.head }" :aria-pressed="r.head === sel?.head" @click="ui.group = r.head">
            <PewterPhoto mini :photo="9" v-bind="pic(r)" />
            <span class="bk__col pc__words">
              <b>{{ titleOf(r) }}</b>
              <span class="bk__meta"><NumText :text="lineOf(r)" /></span>
            </span>
            <span v-if="r.kind === 'name'" class="pc__bead" aria-hidden="true" />
          </button>
        </template>
      </template>

      <template v-if="sel && head">
        <div class="pc__one">
          <PewterPhoto :photo="24" v-bind="pic(sel)" />
          <b class="bk__who">{{ titleOf(sel) }}</b>
          <span class="bk__meta"><NumText :text="sel.kind === 'grow' ? lineOf(sel) : `${hearts(sel.members)}${sel.kind === 'in' && !sel.id ? ' · no name yet' : ''}`" /></span>
        </div>

        <p v-if="sel.about" class="bk__people pc__about">{{ sel.about }}</p>
        <p v-if="sel.kind === 'name'" class="bk__small pc__say"><NumText :text="`${(sel.members - 1).toLocaleString('en-US')} people settled round your frame: enough for a community. Give it a name and a picture.`" /></p>
        <template v-else-if="sel.kind === 'grow'">
          <div class="pc__meter" role="meter" :aria-valuenow="sel.members - 1" aria-valuemin="0" :aria-valuemax="COMMUNITY_THRESHOLD + 1" :aria-label="lineOf(sel)">
            <i v-for="k in COMMUNITY_THRESHOLD + 1" :key="k" :class="{ on: k < sel.members }" />
          </div>
          <p class="bk__small pc__say"><NumText :text="`${togo} more ${togo === 1 ? 'person' : 'people'} and it can have a name. They join by settling with you: share your frame to bring them.`" /></p>
        </template>

        <!-- The head: whose frame it all began with. -->
        <button v-if="sel.kind === 'in' || sel.kind === 'lead'" type="button" class="pc__row pc__head" :aria-label="`Fly to ${head.name}, the head of it`" @click="book.flyTo(head)">
          <PewterPhoto mini :photo="9" :src="head.photoUrl" :initials="head.initials" :color="head.color" :ink="head.ink" />
          <span class="bk__col pc__words">
            <b>{{ head.name }}</b>
            <span class="bk__meta">{{ sel.kind === 'lead' ? 'Your frame, its head' : 'Its head' }} · <span class="bk__num">{{ hashNum(head.number) }}</span></span>
          </span>
          <BookIcon icon="plane" class="pc__go" />
        </button>
        <p v-if="mine.length" class="bk__small pc__say">
          You are in it with <template v-for="(f, i) in mine.slice(0, 4)" :key="f.id"><template v-if="i">, </template><button type="button" class="bk__link bk__num" @click="book.pickFrame(f.id)">{{ hashNum(f.number) }}</button></template><template v-if="mine.length > 4"> and <span class="bk__num">{{ mine.length - 4 }}</span> more</template>.
        </p>
      </template>
      <template v-else>
        <h2 v-if="side === 'right'" class="bk__h2">Communities</h2>
        <p class="bk__lead"><NumText :text="`When more than ${COMMUNITY_THRESHOLD} people settle round one frame, its owner can give the group a name and a picture.`" /></p>
        <p class="bk__small">To join one, buy a cell that touches it and tick “Settle with”. To start one, share your frame and let people settle by it.</p>
      </template>
    </div>

    <div class="pc__acts">
      <template v-if="sel">
        <button v-if="sel.kind === 'name'" type="button" class="bk__cta pc__cta" @click="write"><BookIcon icon="pencil" /> Name the community</button>
        <button v-if="sel.kind === 'lead'" type="button" class="bk__chip" @click="write"><BookIcon icon="pencil" /> Edit</button>
        <button v-if="sel.id" type="button" class="bk__chip" @click="show"><BookIcon icon="eye" /> On the wall</button>
        <button v-if="sel.kind === 'grow' && head" type="button" class="bk__chip" @click="postcard.open(head)"><BookIcon icon="share" /> Share</button>
        <button v-if="sel.kind === 'grow' && head" type="button" class="bk__chip" @click="book.flyTo(head)"><BookIcon icon="plane" /> Fly to it</button>
        <NuxtLink v-if="handle" :to="{ path: '/', query: { who: handle } }" replace class="bk__chip"><BookIcon icon="bust" /> Profile</NuxtLink>
      </template>
      <button v-else-if="me.frames.value[0]" type="button" class="bk__chip" @click="postcard.open(me.frames.value[0])"><BookIcon icon="share" /> Share your frame</button>
    </div>
  </template>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pc__list { gap: calc(1.5 * var(--p)); }
.pc__part { margin-top: calc(1.5 * var(--p)); }
.pc__list > .pc__part:first-child { margin-top: 0; }
.pc__row {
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
.pc__row:hover { background: #1F1419; }
.pc__row--on, .pc__row--on:hover { background: #2C1D24; box-shadow: inset var(--p) 0 0 #CF312A; }
.pc__row:focus-visible { outline: 2px solid #EE6A55; outline-offset: -2px; }
.pc__words { flex: 1; }
.pc__words b { font-family: var(--font); font-weight: 600; font-size: max(13px, calc(3.6 * var(--p))); overflow-wrap: anywhere; }
/* It waits for the visitor: the same red as the dot on the profile's button. */
.pc__bead { flex: none; width: calc(2 * var(--p)); height: calc(2 * var(--p)); min-width: 7px; min-height: 7px; background: #FF3B52; }
.pc__page { gap: calc(2.5 * var(--p)); }
.pc__one { display: flex; flex-direction: column; align-items: center; gap: calc(1.5 * var(--p)); text-align: center; }
.pc__about { white-space: pre-line; text-align: center; }
.pc__say { text-align: center; text-wrap: pretty; }
.pc__head { border-block: 2px dotted rgba(238, 106, 85, 0.3); padding-block: calc(1.5 * var(--p)); }
.pc__go { flex: none; width: calc(4 * var(--p)); height: calc(4 * var(--p)); min-width: 14px; min-height: 14px; color: #EE6A55; }
.pc__meter { flex: none; display: grid; grid-template-columns: repeat(9, 1fr); gap: var(--p); }
.pc__meter i { height: calc(3 * var(--p)); border: 2px solid #07050A; background: #22161B; }
.pc__meter i.on { background: linear-gradient(180deg, #E8564A 0 2px, #CF312A 2px); }
.pc__acts { flex: none; display: flex; flex-wrap: wrap; justify-content: center; gap: calc(2 * var(--p)); }
.pc__cta { flex: 1; padding-inline: calc(3 * var(--p)); }
.pc__nobody { width: calc(24 * var(--p)); height: calc(24 * var(--p)); color: #3A2830; }
</style>
