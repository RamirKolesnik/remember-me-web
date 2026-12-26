<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import { zoneOfFrame, type TagId } from '~/shared/wall'
import { cardSeals } from '~/shared/tags'
import { tierOf } from '~/shared/tiers'
import { copyText } from '~/shared/clipboard'
import { giftLink, readGifts } from '~/shared/gifts'
import { buyLink } from '~/shared/buy'
import { meLink } from '~/shared/profileBook'

// A wrapped gift's card, 23.12.2026: the charter's folio, as a frame's card
// (CardFolio), with the chest under its wax seal where the photo goes (the
// owner's pick: the chest in place of the box with a bow). "A gift" in red,
// one grey line (number, zone, month), what happens when it is opened. Its
// tags hang as seals, as a frame's do. Anyone can gift a spot nearby; the
// giver (the gift link remembered in this browser, or known by their key) sees
// "Your gift" and the link, to send or copy: it opens right after the payment,
// when the finale is over.
const props = withDefaults(defineProps<{
  frame: WallFrame
  mobile: boolean
  /** Frames with each tag on the wall: a seal says how many it lights up. */
  counts?: Partial<Record<TagId, number>>
  /** The tag lit up on the wall now: its seal turns the light off. */
  activeTag?: TagId | null
}>(), { counts: () => ({}), activeTag: null })
const emit = defineEmits<{
  close: []
  filter: [tag: TagId | null]
  /** A phone: the sheet covers the screen from here down (CSS px). */
  sheet: [top: number]
}>()
const config = useRuntimeConfig()
const { milestones } = usePricing()
const fmt = (n: number) => n.toLocaleString('en-US')

const caption = computed(() => {
  const f = props.frame
  const parts = [tierOf(zoneOfFrame(f.x, f.y, f.size).id).name]
  if (f.number !== null) parts.unshift(`Heartbeat #${fmt(f.number)}`)
  if (f.placedAt) parts.push(f.placedAt)
  return parts.join(' · ')
})
const seals = computed(() => cardSeals(props.frame, milestones.value))

// The giver's browser remembers the link (shared/gifts.ts); on another device their key knows it.
const me = useMe()
const token = ref<string | null>(null)
onMounted(() => { token.value = readGifts()[props.frame.id] ?? null })
watch(() => props.frame.id, (id) => {
  token.value = readGifts()[id] ?? null
  copied.value = null
})
const url = computed(() => (token.value
  ? giftLink(window.location.origin, config.app.baseURL, token.value)
  : me.gifts.value.find((g) => g.id === props.frame.id)?.link ?? ''))
const copied = ref<'yes' | 'no' | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | null = null
async function copy() {
  if (!url.value) return
  copied.value = (await copyText(url.value)) ? 'yes' : 'no'
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = null }, 3000)
}
onBeforeUnmount(() => { if (copiedTimer) clearTimeout(copiedTimer) })
// The device's own share sheet, where it has one: straight to a messenger.
const canSend = ref(false)
onMounted(() => { canSend.value = typeof navigator.share === 'function' })
async function send() {
  try {
    await navigator.share({ title: 'A gift for you', text: "You've got a spot on The Living Wall. Forever. Open your gift:", url: url.value })
  } catch (err) {
    if ((err as DOMException).name !== 'AbortError') void copy()
  }
}

const nearby = () => navigateTo(buyLink({ near: { x: props.frame.x, y: props.frame.y }, gift: true }))
</script>

<template>
  <CardFolio
    :id="frame.id"
    :mobile="mobile"
    label="A gift, still sealed"
    :seals="seals"
    :counts="counts"
    :active-tag="activeTag"
    @close="emit('close')"
    @filter="emit('filter', $event)"
    @sheet="emit('sheet', $event)"
  >
    <template #above>
      <p v-if="url" class="fc__you"><TagGlyph glyph="mine" color="#FFD27A" />Your gift</p>
    </template>
    <template #picture="{ art, style }">
      <GiftBox class="fc__photo gc__chest" :art="art" :style="style" />
    </template>
    <h2 class="gc__title">A gift</h2>
    <p class="fc__cap"><NumText :text="caption" /></p>
    <svg class="fc__rule" width="84" height="10" viewBox="0 0 42 5" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
      <path d="M0 2h17v1H0zM25 2h17v1H25zM20 0h2v1h1v1h1v1h-1v1h-1v1h-2V4h-1V3h-1V2h1V1h1z" fill="#6B262C" />
    </svg>
    <p class="gc__words">
      Someone gave this spot as a gift. It stays sealed until its new owner opens the gift link and adds a photo, a name and a note.
    </p>

    <!-- The giver: the link again, to copy and send. -->
    <template v-if="url">
      <div class="fc__acts">
        <button v-if="canSend" type="button" class="fc__cta" @click="send">
          <UiIcon icon="share" :size="12" />
          Send the gift
        </button>
        <button type="button" :class="canSend ? 'fc__who' : 'fc__cta'" @click="copy">
          <UiIcon v-if="!canSend" icon="share" :size="12" />
          {{ copied === 'yes' ? 'Link copied' : canSend ? 'Copy link' : 'Copy the gift link' }}
        </button>
      </div>
      <label class="gc__ink">
        <span class="gc__ink-label">Gift link</span>
        <input class="gc__link" :value="url" readonly @focus="($event.target as HTMLInputElement).select()">
      </label>
      <p class="gc__hint" :class="{ 'gc__hint--warn': copied === 'no' }" role="status">
        {{ copied === 'no' ? "Couldn't copy: select the link above and copy it." : 'Send it to whoever the gift is for: the link opens it. Only people with the link can.' }}
        <NuxtLink :to="meLink('gifts')" class="gc__more">It stays in your profile, under Gifts.</NuxtLink>
      </p>
      <button type="button" class="fc__quiet" @click="nearby">
        <UiIcon icon="plus" :size="12" />
        Gift another spot nearby
      </button>
    </template>
    <div v-else class="fc__acts">
      <button type="button" class="fc__cta" @click="nearby">
        <UiIcon icon="plus" :size="12" />
        Gift a spot nearby
      </button>
    </div>
  </CardFolio>
</template>

<style scoped src="../assets/charter.css"></style>

<style scoped>
/* "A gift": our own word, in the book's heading face, red ink. */
.gc__title { margin: 12px 0 0; font: 400 36px/1 'Jacquard 12', var(--font); color: #EE6A55; }
.gc__words { margin: 0; font: 400 15px/1.45 'Pixelify Sans', var(--font); color: #C9B9BE; }

/* The link: an ink line on the page, as Find's. */
.gc__ink {
  margin-top: 14px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 2px 2px;
  border-bottom: 2px dashed rgba(238, 106, 85, 0.45);
  cursor: text;
}
.gc__ink:focus-within { border-bottom: 2px solid #EE6A55; }
.gc__ink-label { flex: none; font: 400 13px 'Pixelify Sans', var(--font); color: #9C8A91; }
.gc__link {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #EDE3E5;
  font: 500 13px var(--font);
  text-overflow: ellipsis;
}
.gc__hint { margin: 8px 0 0; font: 400 13px/1.4 'Pixelify Sans', var(--font); color: #9C8A91; text-align: left; align-self: stretch; }
.gc__hint--warn { color: #E8C987; }
.gc__more { color: #C9B9BE; text-underline-offset: 3px; }
.gc__more:hover { color: #EE6A55; }
</style>
