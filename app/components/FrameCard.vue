<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import { isHeart, zoneOfFrame, type TagId } from '~/shared/wall'
import { cardSeals } from '~/shared/tags'
import { tierOf } from '~/shared/tiers'
import { profileRoute } from '~/shared/pulse'
import { buyLink } from '~/shared/buy'
import type { FrameProfile } from '~/composables/useProfile'
import type { CommunityInfo } from '~/composables/useCommunities'

// A frame's card, 22.12.2026: "the charter", the owner's pick of three demos,
// on the charter's folio (CardFolio: the leather, the pewter frame, the seals,
// the phone's sheet). The photo, the name and the note come first: the photo
// big in one pewter frame for every zone, the name in red ink, one grey line
// under it (number, zone, month). The tags are wax seals on ribbons that hang
// from under the page. Below: the community in one quiet line, "Claim a spot
// nearby" and the owner's profile, a small Report.
const props = withDefaults(defineProps<{
  frame: WallFrame
  /** Bought by this visitor (remembered in the browser). */
  mine?: boolean
  mobile: boolean
  /** Frames with each tag on the wall: a seal says how many it lights up. */
  counts?: Partial<Record<TagId, number>>
  /** The tag lit up on the wall now: its seal turns the light off. */
  activeTag?: TagId | null
  /** A word for this visitor under "This is you" (just bought). */
  notice?: string | null
  /** The report sent, or not: said in place of Report. */
  reported?: string | null
}>(), { mine: false, counts: () => ({}), activeTag: null, notice: null, reported: null })
const emit = defineEmits<{
  close: []
  report: [frame: WallFrame]
  filter: [tag: TagId | null]
  community: [id: number]
  /** A phone: the sheet, its seals counted, covers the screen from here down (CSS px). */
  sheet: [top: number]
}>()

const api = useApi()
// A frame of the wall comes without its note: it arrives a moment later.
const whole = useFrameDetail(() => props.frame)
const note = computed(() => whole.value.note)
const { milestones } = usePricing()
const fmt = (n: number) => n.toLocaleString('en-US')

const heart = computed(() => isHeart(props.frame.x, props.frame.y, props.frame.size))
const caption = computed(() => {
  const f = props.frame
  if (heart.value) return 'The heart of the wall · one of one'
  const parts = [tierOf(zoneOfFrame(f.x, f.y, f.size).id).name]
  if (f.number !== null) parts.unshift(`Heartbeat #${fmt(f.number)}`)
  if (f.placedAt) parts.push(f.placedAt)
  return parts.join(' · ')
})

// The owner's public profile: every key with a live frame has one (25.12.2026).
const profile = ref<FrameProfile | null>(null)
watch(() => props.frame.id, async (id) => {
  profile.value = null
  if (!api.live || props.frame.gift === 'wrapped' || heart.value) return
  const p = await profileOf(api, id)
  if (props.frame.id === id) profile.value = p
}, { immediate: true })

// The community this frame is in (as a member or its head): a line that opens its plate.
const { info } = useCommunities()
const community = ref<CommunityInfo | null>(null)
watch(() => [props.frame.id, props.frame.community] as const, async ([id, cid]) => {
  community.value = null
  if (!cid) return
  const c = await info(cid)
  if (props.frame.id === id) community.value = c
}, { immediate: true })

const nearby = () => navigateTo(buyLink({ near: { x: props.frame.x, y: props.frame.y } }))

// The tags, as wax seals (CardFolio hangs them under the folio).
const seals = computed(() => cardSeals(props.frame, milestones.value))
</script>

<template>
  <CardFolio
    :id="frame.id"
    :mobile="mobile"
    :label="`Frame of ${frame.name}`"
    :seals="seals"
    :counts="counts"
    :active-tag="activeTag"
    @close="emit('close')"
    @filter="emit('filter', $event)"
    @sheet="emit('sheet', $event)"
  >
    <template #above>
      <template v-if="mine || notice">
        <p class="fc__you"><TagGlyph glyph="mine" color="#FFD27A" />This is you</p>
        <p v-if="notice" class="fc__notice" role="status">{{ notice }}</p>
      </template>
    </template>
    <template #picture="{ style }">
      <img v-if="frame.photoUrl" class="fc__photo" :src="frame.photoUrl" :alt="`Photo of ${frame.name}`" :style="style">
      <span v-else class="fc__photo fc__initials" :style="[style, { background: frame.color, color: frame.ink }]">{{ frame.initials }}</span>
    </template>
    <h2 class="fc__name">{{ frame.name }}</h2>
    <p class="fc__cap"><NumText :text="caption" /></p>
    <svg class="fc__rule" width="84" height="10" viewBox="0 0 42 5" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
      <path d="M0 2h17v1H0zM25 2h17v1H25zM20 0h2v1h1v1h1v1h-1v1h-1v1h-2V4h-1V3h-1V2h1V1h1z" fill="#6B262C" />
    </svg>
    <p v-if="note" class="fc__note">{{ note }}</p>
    <button v-if="community" type="button" class="fc__comm" title="Open the community" @click="emit('community', community.id)">
      <UiIcon icon="people" :size="12" />
      <b>{{ community.name }}</b>
      <span>· <NumText :text="`${fmt(community.members)} ${community.members === 1 ? 'member' : 'members'}`" /></span>
    </button>
    <div class="fc__acts">
      <button type="button" class="fc__cta" @click="nearby">
        <UiIcon icon="plus" :size="12" />
        Claim a spot nearby
      </button>
      <NuxtLink v-if="profile" class="fc__who" :to="profileRoute(profile.handle)" title="Public profile">
        <UiIcon icon="user" :size="12" />
        <span>@{{ profile.handle }}</span>
      </NuxtLink>
    </div>
    <p v-if="reported" class="fc__reported" role="status">{{ reported }}</p>
    <button v-else type="button" class="fc__quiet" @click="emit('report', frame)">
      <UiIcon icon="flag" :size="12" />
      Report
    </button>
  </CardFolio>
</template>

<script lang="ts">
// Profiles a card has looked up, by frame id (null: none), for a minute.
const profiles = new Map<number, { at: number; p: Promise<FrameProfile | null> }>()
function profileOf(api: ReturnType<typeof useApi>, id: number): Promise<FrameProfile | null> {
  const hit = profiles.get(id)
  if (hit && Date.now() - hit.at < 60_000) return hit.p
  const p = api.frames.profile(id).catch(() => null)
  profiles.set(id, { at: Date.now(), p })
  return p
}
</script>

<style scoped src="../assets/charter.css"></style>

<style scoped>
.fc__initials { display: flex; align-items: center; justify-content: center; font: 600 calc(8 * var(--p)) var(--font-display); }

/* The community: one quiet line that opens its plate. */
.fc__comm {
  margin-top: 12px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 4px 6px;
  border: 0;
  background: none;
  font: 400 14px/18px 'Pixelify Sans', var(--font);
  color: #B3A3A7;
  cursor: pointer;
}
.fc__comm svg { flex: none; color: var(--community); }
.fc__comm b { font: 600 14px var(--font); color: #EDE3E5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fc__comm > span { white-space: nowrap; }
.fc__comm :deep(.num) { font-weight: 500; font-size: 13px; }
.fc__comm:hover b { color: #FFFFFF; text-decoration: underline; text-underline-offset: 3px; }
.fc__comm:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }

.fc__reported { align-self: stretch; margin: 10px 0 0; font: 400 13px/1.4 var(--font); color: #B3A3A7; text-align: right; }
</style>
