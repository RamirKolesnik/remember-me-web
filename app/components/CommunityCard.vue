<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import type { CommunityInfo } from '~/composables/useCommunities'
import { COMMUNITY_PHOTO, COMMUNITY_ROOMY, type FolioSeal } from '~/canvas/frameCard'
import type { Room } from '~/canvas/camera'
import { communityLink } from '~/shared/share'
import { guestLink, hashNum, meLink } from '~/shared/profileBook'
import { ordinal } from '~/shared/countries'
import { buyLink } from '~/shared/buy'

// A community's card, 27.12.2026: "the community's charter", the owner's pick
// of three. The charter's folio as a frame's card (CardFolio): its picture (its
// own, else its head's photo) in the pewter frame, under the folio one big wax
// seal with two hearts linked, the one that landed on it when it was named. The
// name in red ink, one grey line (its hearts, its place), what it is about,
// its head in a row of their own (a click opens their frame's card), the
// book's red button to join and a dark chip to share it, always in sight at the
// foot of the page. While the words are on
// their way the picture is there already: the wall has it.
const props = defineProps<{ id: number; mobile: boolean }>()
const emit = defineEmits<{
  close: []
  head: [frame: WallFrame]
  /** What the card leaves of the screen (CSS px): the community belongs in it. */
  room: [room: Partial<Room>]
}>()
const config = useRuntimeConfig()
const { info, shapes } = useCommunities()
const me = useMe()

const c = ref<CommunityInfo | null>(null)
const state = ref<'loading' | 'ok' | 'missing'>('loading')
watch(() => props.id, async (id) => {
  state.value = 'loading'
  c.value = null
  const got = await info(id)
  if (props.id !== id) return
  c.value = got
  state.value = got ? 'ok' : 'missing'
}, { immediate: true })

const fmt = (n: number) => n.toLocaleString('en-US')
const caption = computed(() => {
  const v = c.value
  return v ? `${fmt(v.members)} ${v.members === 1 ? 'heart' : 'hearts'} · ${ordinal(v.place)} of ${fmt(v.of)} on the wall` : ''
})
const shape = computed(() => shapes.value.find((s) => s.id === props.id) ?? null)
const photo = computed(() => c.value?.photoUrl ?? shape.value?.photoUrl ?? null)
/** Without a picture: its head's initials on their colour, as on the wall. */
const face = computed(() => c.value?.head ?? shape.value)

/** Whose it is, when it is the visitor's too. */
const yours = computed(() => {
  if (me.communities.value.some((x) => x.id === props.id)) return 'You lead it'
  return me.groups.value.some((g) => g.id === props.id) ? 'You are in it' : ''
})
/** The head's profile in the book; the visitor's own at their Profile tab. */
const headProfile = computed(() => {
  const h = c.value?.headHandle
  return !h ? null : me.profile.value?.handle === h ? meLink() : guestLink(h)
})

const seals = computed<FolioSeal[]>(() => {
  if (state.value === 'missing') return []
  const at = c.value && new Date(c.value.createdAt)
  const since = at ? at.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''
  return [{ id: 'community', label: 'A community', title: since ? `Sealed on ${since}` : 'Hearts linked on the wall', filter: null }]
})

const link = computed(() => (c.value && import.meta.client ? communityLink(window.location.origin, config.app.baseURL, c.value.id) : ''))
const { state: shared, copy } = useCopyLink(() => link.value)
/** A phone has its own share sheet; elsewhere the link is copied. */
async function share() {
  if (!c.value) return
  if (!props.mobile || typeof navigator.share !== 'function') return copy()
  try {
    await navigator.share({ title: c.value.name, text: `${c.value.name} — a community on The Living Wall. Join us.`, url: link.value })
  } catch { /* closed the sheet */ }
}
</script>

<template>
  <CardFolio
    :id="id"
    :mobile="mobile"
    :label="c ? `Community ${c.name}` : 'Community'"
    :seals="seals"
    :photo="COMMUNITY_PHOTO"
    :roomy="COMMUNITY_ROOMY"
    @close="emit('close')"
    @room="emit('room', $event)"
  >
    <template #above>
      <p v-if="yours" class="fc__you"><TagGlyph glyph="mine" color="#FFD27A" />{{ yours }}</p>
    </template>
    <template #picture="{ style }">
      <img v-if="photo" class="fc__photo" :src="photo" :alt="c ? `Picture of ${c.name}` : ''" :style="style">
      <span v-else class="fc__photo fc__initials" :style="[style, { background: face?.color ?? '#1E0E14', color: face?.ink }]">{{ face?.initials }}</span>
    </template>

    <p v-if="state === 'loading'" class="cc__say" role="status">Reading its charter…</p>
    <p v-else-if="!c" class="cc__say" role="status">This community isn't on the wall any more.</p>
    <template v-else>
      <h2 class="fc__name">{{ c.name }}</h2>
      <p class="fc__cap"><NumText :text="caption" /></p>
      <svg v-if="c.description" class="fc__rule" width="84" height="10" viewBox="0 0 42 5" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
        <path d="M0 2h17v1H0zM25 2h17v1H25zM20 0h2v1h1v1h1v1h-1v1h-1v1h-2V4h-1V3h-1V2h1V1h1z" fill="#6B262C" />
      </svg>
      <p v-if="c.description" class="fc__note">{{ c.description }}</p>

      <!-- The head: whose frame it all began with. -->
      <div class="cc__head">
        <button type="button" class="cc__lead" :title="`Open ${c.head.name}'s frame`" @click="emit('head', c.head)">
          <PewterPhoto mini :photo="10" :src="c.head.photoUrl" :initials="c.head.initials" :color="c.head.color" :ink="c.head.ink" />
          <span class="cc__who">
            <b>{{ c.head.name }}</b>
            <span><NumText :text="c.head.number === null ? 'Its head' : `Its head · ${hashNum(c.head.number)}`" /></span>
          </span>
          <UiIcon v-if="!headProfile" icon="chevron" class="cc__go" />
        </button>
        <NuxtLink v-if="headProfile" class="cc__profile" :to="headProfile" :title="`@${c.headHandle}: the profile`" :aria-label="`The profile of ${c.head.name}, @${c.headHandle}`">
          <UiIcon icon="user" :size="24" />
        </NuxtLink>
      </div>
      <p v-if="!yours" class="cc__hint">Pick a free cell that touches it and you're in.</p>
    </template>

    <template v-if="c" #foot>
      <p v-if="shared === 'shown'" class="cc__link">{{ link }}</p>
      <div class="fc__acts cc__acts">
        <NuxtLink :to="buyLink({ join: c.id })" class="fc__cta">
          <UiIcon icon="plus" :size="12" />
          {{ yours ? 'Claim one more cell' : 'Join this community' }}
        </NuxtLink>
        <button type="button" class="fc__who cc__share" title="Share this community" aria-label="Share" @click="share">
          <UiIcon icon="share" :size="12" />
          <span>{{ shared === 'copied' ? 'Copied' : 'Share' }}</span>
        </button>
      </div>
    </template>
  </CardFolio>
</template>

<style scoped src="../assets/charter.css"></style>

<style scoped>
.cc__say { margin: 16px 0 4px; font-size: 15px; line-height: 21px; color: #C9B9BE; }

/* The head's row, between two dotted lines as in the book: a thumbnail in pewter, who they are, the way to their frame. */
.cc__head {
  align-self: stretch;
  margin-top: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  border-block: 2px dotted rgba(238, 106, 85, 0.3);
}
.cc__lead {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 6px;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  color: #EDE3E5;
  cursor: pointer;
}
.cc__lead:hover { background: #2C1D24; }
.cc__who { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cc__who b { font: 600 16px/20px var(--font); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cc__who span { font-size: 14px; line-height: 18px; color: #B3A3A7; }
.cc__who :deep(.num) { font-weight: 500; font-size: 13px; }
.cc__go { flex: none; color: #EE6A55; }
/* Their profile: a dark chip, as Share. */
.cc__profile {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: 6px;
  border: 2px solid #07050A;
  background: linear-gradient(180deg, #4A333B 0 2px, #2C1D24 2px calc(100% - 4px), #170E12 calc(100% - 4px));
  color: #EE6A55;
}
.cc__profile:hover { color: #FF8A75; background: linear-gradient(180deg, #5A3F48 0 2px, #3A2830 2px calc(100% - 4px), #1F1419 calc(100% - 4px)); }
.cc__profile:active { transform: translateY(1px); }

.fc__cta { text-decoration: none; }
.cc__share { flex: none; max-width: none; font: 500 15px/20px 'Pixelify Sans', var(--font); cursor: pointer; }
/* No room for the word beside the red button: the icon alone. */
@media (max-width: 380px) {
  .cc__share { width: 48px; padding: 0; justify-content: center; }
  .cc__share span { display: none; }
}
.cc__acts { margin-top: 12px; }
.cc__link { margin: 10px 0 0; font: 400 13px/1.4 var(--font); color: #EDE3E5; overflow-wrap: anywhere; user-select: all; }
.cc__hint { margin: 12px 0 0; font-size: 13px; line-height: 17px; color: #B3A3A7; }

.cc__lead:focus-visible, .cc__profile:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
</style>
