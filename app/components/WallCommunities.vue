<script setup lang="ts">
// The top communities, most members first: the second tab of the Countries
// widget. Picking one flies to it and opens its plate; `active` is the one
// lit on the wall now.
import { COMMUNITY_THRESHOLD } from '~/shared/community'

withDefaults(defineProps<{ active?: number | null }>(), { active: null })
const emit = defineEmits<{ pick: [id: number] }>()

const api = useApi()
const { top } = useCommunities()
const SHORT = 5
const LONG = 10
const all = ref(false)
const rows = computed(() => (top.value?.communities ?? []).slice(0, all.value ? LONG : SHORT))
const fmt = (n: number) => n.toLocaleString('en-US')
// The bar is relative to the leader, so the top row is always full.
const barOf = (members: number) => {
  const lead = top.value?.communities[0]?.members ?? 0
  return lead > 0 ? `max(3px, ${(members / lead) * 100}%)` : '0'
}
const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'
</script>

<template>
  <div class="cm">
    <p v-if="!api.live" class="cm__empty">Communities live on the real wall.</p>
    <p v-else-if="!top" class="cm__empty">Counting…</p>
    <p v-else-if="!top.total" class="cm__empty">
      No communities yet. When more than {{ COMMUNITY_THRESHOLD }} people settle round one frame with “Claim a spot nearby”, its owner can name it.
    </p>
    <template v-else>
      <p class="cm__sum">{{ fmt(top.total) }} {{ top.total === 1 ? 'community' : 'communities' }} on the wall</p>
      <ol class="cm__list">
        <li v-for="(c, i) in rows" :key="c.id">
          <button
            type="button"
            class="cm__row"
            :class="{ 'cm__row--lit': c.id === active }"
            :title="`${c.name}: ${fmt(c.members)} members. Click to fly there`"
            @click="emit('pick', c.id)"
          >
            <span class="cm__rank">{{ c.place }}</span>
            <span class="cm__pic">
              <img v-if="c.head.photoUrl" :src="c.head.photoUrl" alt="">
              <template v-else>{{ initials(c.head.name) }}</template>
            </span>
            <span class="cm__name">{{ c.name }}</span>
            <b class="cm__n">{{ fmt(c.members) }}</b>
            <span class="cm__bar" aria-hidden="true"><i :style="{ width: barOf(c.members) }" :class="{ 'cm__bar--lead': i === 0 }" /></span>
          </button>
        </li>
      </ol>
      <button v-if="top.communities.length > SHORT" type="button" class="cm__more" @click="all = !all">
        {{ all ? `Show top ${SHORT}` : `Show top ${LONG}` }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.cm { display: flex; flex-direction: column; gap: 8px; }
.cm__sum, .cm__empty { margin: 0; font-size: 11px; color: var(--muted); line-height: 1.45; }
.cm__list { margin: 0 -6px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.cm__row {
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: 0; clip-path: var(--px-soft);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, box-shadow 0.15s;
  display: grid;
  grid-template-columns: 12px 18px 1fr auto;
  grid-template-rows: auto 3px;
  align-items: center;
  column-gap: 6px;
  row-gap: 3px;
}
.cm__row:hover, .cm__row:focus-visible { background: var(--line-soft); outline: none; }
/* Lit on the wall: the same colour as its outline. */
.cm__row--lit, .cm__row--lit:hover { background: var(--community-soft); --ring: color-mix(in srgb, var(--community) 55%, transparent); }
.cm__row--lit .cm__name { color: var(--community); font-weight: 600; }
.cm__rank { font-size: 10px; color: var(--muted); text-align: right; font-variant-numeric: tabular-nums; }
.cm__pic {
  width: 18px;
  height: 18px;
  border-radius: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--community-soft);
  color: var(--community);
  font-size: 8px;
  font-weight: 700;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--community) 40%, transparent);
}
.cm__pic img { width: 100%; height: 100%; object-fit: cover; }
.cm__name { font-size: 12px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cm__n { font-family: var(--font-pixel); font-size: 15px; font-weight: 800; letter-spacing: 0.02em; color: var(--ink); font-variant-numeric: tabular-nums; }
.cm__bar { grid-column: 3 / 5; height: 3px; border-radius: 0; background: var(--line-soft); overflow: hidden; }
.cm__bar i { display: block; height: 100%; border-radius: inherit; background: var(--community); opacity: 0.55; }
.cm__bar i.cm__bar--lead { opacity: 1; box-shadow: 0 0 6px var(--community); }
.cm__more {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--community);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.cm__more:hover { text-decoration: underline; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.cm__row) { position: relative; }
.cm__row { isolation: isolate; }
.cm__row::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
