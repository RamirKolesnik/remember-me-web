<script setup lang="ts">
// My frames: the group round one of your frames. Under the threshold, how far
// it is; past it, a form to name the community; once named, to rename it.
import type { WallFrame } from '~/composables/useWall'
import { ApiError } from '~/composables/useApi'
import {
  canFound, COMMUNITY_ABOUT_MAX, COMMUNITY_NAME_MAX, COMMUNITY_THRESHOLD, communityTextError, membersToGo, tidyName,
} from '~/shared/community'

export interface OwnCommunity { id: number; headFrameId: number; name: string; description: string }

const props = defineProps<{
  frame: WallFrame
  /** People who settled round the frame, the frame not counted. */
  members: number
  community: OwnCommunity | null
}>()
const emit = defineEmits<{ saved: [c: OwnCommunity] }>()

const api = useApi()
const { info } = useCommunities()
const name = ref(props.community?.name ?? '')
const about = ref(props.community?.description ?? '')
const busy = ref(false)
const error = ref<string | null>(null)
const done = ref(false)
watch(() => props.community, (c) => {
  name.value = c?.name ?? ''
  about.value = c?.description ?? ''
})

const ready = computed(() => !!props.community || canFound(props.members))
const left = computed(() => membersToGo(props.members))
const num = computed(() => props.frame.number ? `#${props.frame.number.toLocaleString('en-US')}` : '')
const changed = computed(() => !props.community || tidyName(name.value) !== props.community.name || about.value.trim() !== props.community.description)

const ERRORS: Record<string, string> = {
  name_required: 'Give it a name.',
  name_too_long: `At most ${COMMUNITY_NAME_MAX} characters.`,
  about_too_long: `At most ${COMMUNITY_ABOUT_MAX} characters.`,
  links_not_allowed: "Links aren't allowed — an @handle is fine.",
  community_name_taken: 'Another community already has this name.',
  too_few_members: `It needs more than ${COMMUNITY_THRESHOLD} people round your frame first.`,
  in_a_community: 'This frame is already part of another community.',
  not_your_frame: "This frame isn't yours on this key.",
}

async function save() {
  if (busy.value) return
  error.value = null
  done.value = false
  const n = tidyName(name.value), a = about.value.trim()
  const local = communityTextError(n, a)
  if (local) {
    error.value = ERRORS[local] ?? null
    return
  }
  busy.value = true
  try {
    const res = await api.put<{ id: number; name: string; description: string }>(
      '/me/communities', { frameId: props.frame.id, name: n, description: a }, api.owner(),
    )
    // The plate on the wall shows the new name right away.
    void info(res.id, true)
    done.value = true
    emit('saved', { id: res.id, headFrameId: props.frame.id, name: res.name, description: res.description })
  } catch (err) {
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    error.value = ERRORS[code] ?? "Couldn't save. Try again."
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section :id="`community-${frame.id}`" class="ce" :class="{ 'ce--ready': ready }" :aria-label="`Community round heartbeat ${num}`">
    <div class="ce__top">
      <span class="ce__pic" :style="{ background: frame.color, color: frame.ink }">
        <img v-if="frame.photoUrl" :src="frame.photoUrl" alt="">
        <template v-else>{{ frame.initials }}</template>
      </span>
      <div class="ce__who">
        <b>{{ community ? community.name : ready ? 'Name your community' : 'Growing a community' }}</b>
        <span>Round {{ frame.name }} {{ num }} · {{ members.toLocaleString('en-US') }} {{ members === 1 ? 'person' : 'people' }} settled round it</span>
      </div>
      <NuxtLink v-if="community" :to="{ path: '/', query: { community: String(community.id) } }" class="ce__view">On the wall →</NuxtLink>
    </div>

    <template v-if="!ready">
      <div class="ce__meter" role="meter" :aria-valuenow="members" aria-valuemin="0" :aria-valuemax="COMMUNITY_THRESHOLD + 1" :aria-label="`${members} of ${COMMUNITY_THRESHOLD + 1}`">
        <i v-for="k in COMMUNITY_THRESHOLD + 1" :key="k" :class="{ on: k <= members }" />
      </div>
      <p class="muted">
        {{ left }} more {{ left === 1 ? 'person' : 'people' }} and it becomes a community you can name.
        People join when they buy with “Claim a spot nearby” on your frame or on one of theirs, right by the group.
        Share your frame's link to bring them.
      </p>
    </template>

    <form v-else class="ce__form" @submit.prevent="save">
      <p v-if="!community" class="muted">
        More than {{ COMMUNITY_THRESHOLD }} people settled round your frame. Give the group a name: its outline lights up on the wall,
        it shows in the top communities, and anyone can join by taking a spot by its edge. You can change the name later.
      </p>
      <div class="field">
        <label class="field__label" :for="`ce-name-${frame.id}`">Name</label>
        <input :id="`ce-name-${frame.id}`" v-model="name" class="input" :maxlength="COMMUNITY_NAME_MAX" placeholder="Night Owls" autocomplete="off">
      </div>
      <div class="field">
        <div class="ce__label">
          <label class="field__label" :for="`ce-about-${frame.id}`">What it's about</label>
          <span class="field__hint">{{ about.length }} / {{ COMMUNITY_ABOUT_MAX }}</span>
        </div>
        <textarea :id="`ce-about-${frame.id}`" v-model="about" class="input ce__about" rows="3" :maxlength="COMMUNITY_ABOUT_MAX" placeholder="Who you are together, in a line or two." />
        <span class="field__hint">No links — an @handle is fine.</span>
      </div>
      <p v-if="error" class="field__error" role="alert">{{ error }}</p>
      <p v-else-if="done" class="ce__ok" role="status">Saved.</p>
      <button type="submit" class="btn ce__save" :aria-disabled="busy || !changed">
        {{ busy ? 'Saving…' : community ? 'Save changes' : 'Create the community' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.ce {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: color-mix(in srgb, var(--community) 40%, transparent);
  background: var(--paper);
  scroll-margin-top: 80px;
}
.ce--ready {
  border-style: solid;
  background: linear-gradient(180deg, var(--community-soft), transparent 140px), var(--paper);
}
.ce__top { display: flex; align-items: center; gap: 12px; }
.ce__pic {
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--community);
}
.ce__pic img { width: 100%; height: 100%; object-fit: cover; }
.ce__who { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ce__who b { font-size: 15px; color: var(--community); overflow-wrap: anywhere; }
.ce__who span { font-size: 13px; color: var(--muted); }
.ce__view { font-size: 14px; color: var(--community); white-space: nowrap; }
.ce__meter { display: grid; grid-template-columns: repeat(9, 1fr); gap: 4px; }
.ce__meter i { height: 8px; border-radius: 0; background: var(--line-soft); }
.ce__meter i.on { background: var(--community); box-shadow: 0 0 6px color-mix(in srgb, var(--community) 60%, transparent); }
.muted { margin: 0; color: var(--muted); line-height: 1.5; font-size: 14px; }
.ce__form { display: flex; flex-direction: column; gap: 14px; }
.ce__label { display: flex; justify-content: space-between; align-items: baseline; }
.ce__about { min-height: 0; padding: 12px 14px; line-height: 1.5; resize: vertical; }
.ce__ok { margin: 0; font-size: 13px; color: var(--ok); }
.ce__save { align-self: flex-start; background: var(--community); color: #062A30; }
.ce__save:hover { background: color-mix(in srgb, var(--community) 85%, #fff); color: #062A30; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.ce) { position: relative; }
.ce { isolation: isolate; }
.ce::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
