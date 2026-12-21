<script setup lang="ts">
import { countryName } from '~/shared/countries'
import type { WallFrame } from '~/composables/useWall'
import { isHeart, isFounder, luckyKind, tagsOf, type TagId } from '~/shared/wall'
import { frameAccent } from '~/shared/tags'
import { frameLink, shareText, storyFileName } from '~/shared/share'
import { beatStep, purchasesLastHour } from '~/shared/heartbeat'
import { profileRoute } from '~/shared/pulse'
import type { FrameProfile } from '~/composables/useProfile'
import type { CommunityInfo } from '~/composables/useCommunities'
import { canFound, COMMUNITY_THRESHOLD, membersToGo } from '~/shared/community'
import { buyLink } from '~/shared/buy'

const props = withDefaults(defineProps<{
  frame: WallFrame
  /** Bought by this visitor (remembered in the browser). */
  mine?: boolean
}>(), { mine: false })
const emit = defineEmits<{ close: []; report: [frame: WallFrame]; filter: [tag: TagId]; community: [id: number] }>()

const api = useApi()
const config = useRuntimeConfig()
// A frame of the wall comes without its note: it arrives a moment later.
const whole = useFrameDetail(() => props.frame)
const note = computed(() => whole.value.note)
const { frames } = useWall()
const { milestones } = usePricing()

// What makes this card special. The heart outranks the Founder's red rim,
// which outranks the zone colour.
const heart = computed(() => isHeart(props.frame.x, props.frame.y, props.frame.size))
const founder = computed(() => !heart.value && isFounder(props.frame.number))
const lucky = computed(() => luckyKind(props.frame.number) !== null)
const tags = computed(() => tagsOf(props.frame, milestones.value))
const neighbour = computed(() => tags.value.some((t) => t.id === 'heart-neighbour'))
// The card wears the frame's zone colour: rim, glow and a ring around the photo.
const accent = computed(() => frameAccent(props.frame))
// The more tags, the brighter it glows.
const glow = computed(() => {
  const n = tags.value.length
  return n >= 3 ? { mix: 60, k: 1 } : n === 2 ? { mix: 42, k: 0.5 } : { mix: 28, k: 0 }
})
// Heart neighbours pulse with the heart: the same pace as on the wall.
const beat = computed(() => `${beatStep(purchasesLastHour(frames.value, Date.now())).every}s`)

const numberText = computed(() => props.frame.number ? `Heartbeat #${props.frame.number.toLocaleString('en-US')}` : '')

// Share: the system sheet where there is one, otherwise the link is copied.
const toast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function say(text: string) {
  toast.value = text
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = null }, 2500)
}
const link = () => frameLink(window.location.origin, config.app.baseURL, props.frame)
async function share() {
  const url = link()
  const text = props.mine
    ? shareText({ number: props.frame.number, isHeart: heart.value })
    : `${props.frame.name} is on The Living Wall. Forever.`
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'The Living Wall', text, url })
    } catch { /* closed the sheet */ }
    return
  }
  try {
    await navigator.clipboard.writeText(url)
    say('Link copied')
  } catch {
    say(url)
  }
}

// Your own frame: its story card, again.
const downloading = ref(false)
async function downloadStory() {
  if (downloading.value) return
  downloading.value = true
  try {
    const res = await fetch(api.storyUrl(props.frame.id))
    if (!res.ok) throw new Error(String(res.status))
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = storyFileName(props.frame.id)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  } catch {
    say("Couldn't get the story card. Try again in a moment.")
  } finally {
    downloading.value = false
  }
}

// The owner's public profile, if they made one and show this frame on it.
const profile = ref<FrameProfile | null>(null)
watch(() => props.frame.id, async (id) => {
  profile.value = null
  if (!api.live || props.frame.gift === 'wrapped' || heart.value) return
  const p = await profileOf(api, id)
  if (props.frame.id === id) profile.value = p
}, { immediate: true })

const nearby = () => navigateTo(buyLink({ near: { x: props.frame.x, y: props.frame.y } }))

// The community this frame is in (as a member or its head): a line that opens its plate.
const { info } = useCommunities()
const community = ref<CommunityInfo | null>(null)
watch(() => [props.frame.id, props.frame.community] as const, async ([id, cid]) => {
  community.value = null
  if (!cid) return
  const c = await info(cid)
  if (props.frame.id === id) community.value = c
}, { immediate: true })
const isHead = computed(() => !!community.value && community.value.head.id === props.frame.id)

// Your own frame with no community yet: how many people settled round it.
const { groups } = useMyGroups()
const group = computed(() => (props.mine && !props.frame.community ? groups.value.get(props.frame.id) ?? null : null))
const groupLine = computed(() => {
  const g = group.value
  if (!g || g.inGroup || g.members === 0) return null
  if (canFound(g.members)) return { ready: true, text: `${g.members} people settled round you. Name your community →` }
  const left = membersToGo(g.members)
  return { ready: false, text: `${g.members} of ${COMMUNITY_THRESHOLD + 1} neighbours settled round you · ${left} more and it becomes a community` }
})
</script>

<template>
  <section
    class="card px-box"
    :class="{
      'card--heart': heart,
      'card--founder': founder,
      'card--neighbour': neighbour,
      'card--mine': mine,
    }"
    :style="{ '--zone': accent, '--glow': `${glow.mix}%`, '--glow-k': glow.k, '--beat': beat }"
    :aria-label="`Frame of ${frame.name}`"
  >
    <button type="button" class="card__close icon-btn" aria-label="Close" @click="emit('close')">
      <UiIcon icon="close" />
    </button>
    <p v-if="mine" class="card__you">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.3 2.4h2c.7-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" /></svg>
      This is you
    </p>
    <div class="card__top">
      <div class="card__face">
        <div class="card__avatar" :style="{ background: frame.color, color: frame.ink }">
          <img v-if="frame.photoUrl" :src="frame.photoUrl" :alt="`Photo of ${frame.name}`">
          <template v-else>{{ frame.initials }}</template>
        </div>
        <span v-if="founder" class="card__star" title="Founder: one of the first 1,000 frames" aria-hidden="true">★</span>
      </div>
      <div class="card__who">
        <span class="card__name">{{ frame.name }}</span>
        <span v-if="frame.country" class="card__from">
          <span class="fi card__flag" :class="`fi-${frame.country.toLowerCase()}`" aria-hidden="true" />
          {{ countryName(frame.country) }}
        </span>
        <span v-if="lucky" class="card__lucky">{{ numberText }}</span>
        <span v-if="numberText && !lucky" class="card__num num">{{ numberText }}</span>
        <span class="card__meta">{{ frame.placedAt }}</span>
      </div>
    </div>
    <NuxtLink v-if="profile" class="card__profile px-box" :to="profileRoute(profile.handle)">
      <svg class="card__pulse" width="44" height="20" viewBox="0 0 44 20" aria-hidden="true"><path d="M0,12 L8,12 L11,15 L14,2 L17,18 L20,12 L26,12 L28,14 L30,4 L32,16 L34,12 L44,12" /></svg>
      <span class="card__prof">
        <b>@{{ profile.handle }}</b>
        <span>{{ profile.frames }} {{ profile.frames === 1 ? 'heartbeat' : 'heartbeats' }}<template v-if="profile.giftsGiven"> · {{ profile.giftsGiven }} {{ profile.giftsGiven === 1 ? 'gift' : 'gifts' }} given</template></span>
      </span>
      <span class="card__go">Profile<UiIcon icon="chevron" :size="12" /></span>
    </NuxtLink>
    <button v-if="community" type="button" class="card__comm px-box" @click="emit('community', community.id)">
      <UiIcon icon="people" class="card__comm-icon" />
      <span class="card__comm-text">
        <b>{{ community.name }}</b>
        <span>{{ isHead ? 'Head of the community' : `Head: ${community.head.name}` }} · {{ community.members.toLocaleString('en-US') }} members</span>
      </span>
      <span class="card__comm-go">Community<UiIcon icon="chevron" :size="12" /></span>
    </button>
    <NuxtLink v-else-if="groupLine?.ready" class="card__grow card__grow--ready" :to="{ path: '/me', hash: `#community-${frame.id}` }">{{ groupLine.text }}</NuxtLink>
    <p v-else-if="groupLine" class="card__grow">{{ groupLine.text }}</p>
    <FrameTags :frame="frame" clickable @filter="emit('filter', $event)" />
    <p v-if="note" class="card__note">{{ note }}</p>
    <div class="card__actions">
      <button type="button" class="act" @click="share">
        <UiIcon icon="share" :size="12" />
        Share
      </button>
      <button v-if="mine && api.live && !heart" type="button" class="act" :disabled="downloading" @click="downloadStory">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
        {{ downloading ? 'Preparing…' : 'Story card' }}
      </button>
      <button type="button" class="act act--main" @click="nearby">
        <UiIcon icon="plus" :size="12" />
        Claim a spot nearby
      </button>
    </div>
    <p v-if="toast" class="card__toast" role="status">{{ toast }}</p>
    <div class="card__foot">
      <span>Cell ({{ frame.x }}, {{ frame.y }})</span>
      <button type="button" class="card__report" @click="emit('report', frame)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-1.5 4L16 12H5" /></svg>
        Report
      </button>
    </div>
  </section>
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

<style scoped>
.card {
  --gold: #FFD27A;
  position: relative;
  width: 320px;
  max-width: 100%;
  --px-bg: linear-gradient(180deg, color-mix(in srgb, var(--zone) 16%, transparent), transparent 140px),
    #160D11;
  --px-line: color-mix(in srgb, var(--zone) 70%, #160D11);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  filter: drop-shadow(0 0 calc(8px + 14px * var(--glow-k, 0)) color-mix(in srgb, var(--zone) var(--glow), transparent));
}
.card__close { position: absolute; top: 8px; right: 8px; border: 0; z-index: 1; }
.card__top { display: flex; gap: 14px; align-items: center; padding-right: 40px; }
.card__face { position: relative; flex-shrink: 0; }
.card__avatar {
  width: 88px;
  height: 88px;
  border-radius: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 600;
  overflow: hidden;
  box-shadow: 0 0 0 2px #160D11, 0 0 0 4px var(--zone);
}
.card__avatar img { width: 100%; height: 100%; object-fit: cover; }
.card__who { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.card__name { font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }
.card__from { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ink-2); }
.card__flag {
  width: 20px;
  height: 15px;
  line-height: 1;
  border-radius: 0;
  flex: none;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
}
.card__meta { font-size: 12px; color: var(--muted); }
.card__num { font-size: 15px; color: var(--amber-ink); white-space: nowrap; }
.card__profile {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 6px 12px;
  --px-line: color-mix(in srgb, var(--amber-ink) 40%, #160D11);
  --px-bg: color-mix(in srgb, var(--amber) 12%, #160D11);
  color: var(--ink);
  text-decoration: none;
  transition: background 0.15s;
}
.card__profile:hover { color: var(--ink); --px-bg: color-mix(in srgb, var(--amber) 22%, #160D11); }
.card__pulse { flex: none; }
.card__pulse path { fill: none; stroke: var(--amber-ink); stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
.card__prof { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.card__prof b { font-size: 14px; color: var(--amber-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card__prof span { font-size: 12px; color: var(--ink-2); }
.card__go { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500; color: var(--amber-ink); }
.card__note { margin: 0; font-size: 15px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; }
/* The community the frame is in: opens its plate. */
.card__comm {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 6px 12px;
  --px-line: color-mix(in srgb, var(--community) 50%, #160D11);
  --px-bg: color-mix(in srgb, var(--community) 12%, #160D11);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s;
}
.card__comm:hover { --px-bg: color-mix(in srgb, var(--community) 22%, #160D11); }
.card__comm-icon { flex: none; color: var(--community); }
.card__comm-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.card__comm-text b { font-size: 14px; color: var(--community); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card__comm-text span { font-size: 12px; color: var(--ink-2); }
.card__comm-go { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500; color: var(--community); }
/* Your frame, growing a group: how far from a community. */
.card__grow {
  margin: 0;
  padding: 8px 12px;
  border: 0;
  clip-path: var(--px-soft);
  --ring: color-mix(in srgb, var(--community) 35%, transparent);
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink-2);
}
.card__grow--ready { --ring: color-mix(in srgb, var(--community) 60%, transparent); background: var(--community-soft); color: var(--community); font-weight: 600; text-decoration: none; }
.card__grow--ready:hover { color: var(--community); background: color-mix(in srgb, var(--community) 22%, transparent); }

/* 1. Founder: the Founder tag's look on the whole card (its red, softly
   filled), with a sheen that runs slowly round the rim. */
.card--founder {
  --founder: #E5453A;
  --px-bg: linear-gradient(180deg, color-mix(in srgb, var(--founder) 14%, transparent), transparent 140px), #160D11;
  filter: drop-shadow(0 0 calc(8px + 14px * var(--glow-k, 0)) color-mix(in srgb, var(--founder) var(--glow), transparent));
}
/* The rim is the pixel box's border layer: the sheen runs round the steps. */
.card--founder::before {
  background: conic-gradient(
    from var(--spin),
    color-mix(in srgb, var(--founder) 35%, #160D11) 0deg,
    color-mix(in srgb, var(--founder) 35%, #160D11) 250deg,
    var(--founder) 300deg,
    #FFB3BD 320deg,
    var(--founder) 340deg,
    color-mix(in srgb, var(--founder) 35%, #160D11) 360deg
  );
  animation: rm-spin 5s linear infinite;
}
.card--founder .card__avatar { box-shadow: 0 0 0 2px #160D11, 0 0 0 4px color-mix(in srgb, var(--founder) 70%, transparent); }
/* The star, as on the tag: red on a soft red pill. */
.card__star {
  position: absolute;
  right: -6px;
  bottom: -6px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  clip-path: var(--px-small);
  --ring: color-mix(in srgb, #E5453A 45%, transparent);
  background: color-mix(in srgb, #E5453A 22%, var(--paper));
  color: #E5453A;
  font-size: 11px;
}

/* 2. Lucky numbers: the number, big and shining. */
.card__lucky {
  font-family: var(--font-pixel);
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0;
  white-space: nowrap;
  background: linear-gradient(100deg, #C98A1E 0%, var(--gold) 30%, #FFF8E1 45%, var(--gold) 60%, #C98A1E 100%) 0 0 / 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: rm-shine 3s linear infinite;
}

/* 3. Heart neighbours: the rim beats with the heart. */
.card--neighbour { animation: card-beat var(--beat, 6s) ease-out infinite; }
@keyframes card-beat {
  0%, 30%, 100% { filter: drop-shadow(0 0 8px color-mix(in srgb, var(--heart) 25%, transparent)); }
  6% { filter: drop-shadow(0 0 18px color-mix(in srgb, var(--heart) 75%, transparent)); }
  13% { filter: drop-shadow(0 0 10px color-mix(in srgb, var(--heart) 30%, transparent)); }
  19% { filter: drop-shadow(0 0 15px color-mix(in srgb, var(--heart) 55%, transparent)); }
}
.card--neighbour { --px-line: var(--heart); }

/* 4. The heart's owner: fire flows through the card, like the heart on the wall. */
.card--heart {
  --px-line: rgba(255, 181, 71, 0.9);
  filter: drop-shadow(0 0 18px rgba(255, 90, 60, 0.55));
}
/* The fire flows in the pixel box's fill layer. */
.card--heart::after {
  background:
    linear-gradient(180deg, rgba(24, 8, 10, 0.55), rgba(24, 8, 10, 0.88) 55%),
    linear-gradient(110deg, #FFB547, #FF5A3C, #E5453A, #C2183A, #FF5A3C, #FFB547) 0 0 / 300% 100%;
  animation: rm-flow 8s linear infinite;
}
.card--heart .card__avatar { box-shadow: 0 0 0 2px #160D11, 0 0 0 4px #FFB547; }

/* 5. The more tags, the brighter: --glow and --glow-k come from the tag count. */

/* 7. Your own frame. */
.card__you {
  margin: -4px 0 0;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 0; clip-path: var(--px-round);
  background: var(--mine);
  color: #3A2606;
  font-size: 12px;
  font-weight: 700;
}

/* 6. Share and "claim a spot nearby". */
.card__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.act {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 12px;
  border: 0;
  clip-path: var(--px-soft);
  --ring: var(--px-edge);
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.act:hover { background: var(--line); color: var(--ink); }
.act:focus-visible { outline: none; --ring: var(--accent); }
.act:disabled { cursor: progress; color: var(--muted); }
.act--main { margin-left: auto; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.22); background: var(--accent); color: #fff; }
.act--main:hover { background: var(--accent-hover); }
.card__toast { margin: -4px 0 0; font-size: 12px; color: var(--ok); overflow-wrap: anywhere; }

.card__foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-top: 2px solid var(--px-edge);
  padding-top: 8px;
  font-size: 12px;
  color: var(--muted);
}
.card__report {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 0 8px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  cursor: pointer;
}
.card__report:hover { color: var(--danger); }

@media (prefers-reduced-motion: reduce) {
  .card--founder::before, .card__lucky, .card--neighbour, .card--heart::after { animation: none; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.card__grow) { position: relative; }
.card__grow { isolation: isolate; }
.card__grow::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.card__star) { position: relative; }
.card__star { isolation: isolate; }
.card__star::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-small-ring); }
:where(.act) { position: relative; }
.act { isolation: isolate; }
.act::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
