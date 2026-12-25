<script setup lang="ts">
// The gift link: /gift/?t=<token>. The recipient opens their gift here:
// photo, name and note, once, like any frame. A prerendered page, so the link
// answers 200 (old /gift/<token> links are sent here by gift/[token].vue).
import { containsLink, NAME_MAX, NOTE_MAX, zoneOfCell } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { squarePhoto } from '~/composables/useDraft'
import { ApiError } from '~/composables/useApi'
import { fromApi, type WallFrame } from '~/composables/useWall'
import { GIFT_TOKEN, parseGiftToken } from '~/shared/gifts'
import { rememberMine } from '~/shared/mine'
import { meLink } from '~/shared/profileBook'

useHead({ title: 'A gift for you — The Living Wall', meta: [{ name: 'referrer', content: 'no-referrer' }] })

const route = useRoute()
const api = useApi()
const { load: loadWall } = useWall()

const state = ref<'loading' | 'wrapped' | 'opened' | 'done' | 'missing' | 'demo'>('loading')
const frame = ref<WallFrame | null>(null)
const storyUrl = ref('')
const token = computed(() => parseGiftToken(String(route.query.t ?? '')) ?? '')

async function open(t: string) {
  if (!api.live) {
    state.value = 'demo'
    return
  }
  if (!GIFT_TOKEN.test(t)) {
    state.value = 'missing'
    return
  }
  try {
    const f = fromApi(await api.gifts.get(t))
    frame.value = f
    state.value = f.gift === 'wrapped' ? 'wrapped' : 'opened'
  } catch (err) {
    state.value = 'missing'
    if (!(err instanceof ApiError && err.status === 404)) console.error('Loading the gift failed', err)
  }
}
// On a direct load the prerendered page hydrates with the build-time route
// (no query) and only then moves to the real address: wait for the token.
let started = false
onMounted(() => {
  watch(token, (t) => {
    if (started || !t) return
    started = true
    open(t)
  }, { immediate: true })
  setTimeout(() => {
    if (started) return
    started = true
    open(token.value)
  }, 4000)
})

const zone = computed(() => frame.value ? tierOf(zoneOfCell(frame.value.x, frame.value.y).id) : null)
const numberText = computed(() => frame.value?.number ? `Heartbeat #${frame.value.number.toLocaleString('en-US')}` : '')

// The form: the same rules as buying a frame.
const name = ref('')
const note = ref('')
const photo = ref<string | null>(null)
const photoKey = ref<string | null>(null)
const photoState = ref<'empty' | 'checking' | 'ok' | 'error'>('empty')
const photoError = ref('')
const human = ref(false)
const touched = ref(false)
const busy = ref(false)
const error = ref('')

const nameError = computed(() => {
  const n = name.value.trim()
  if (!n) return 'Add a name'
  if (containsLink(n)) return "Links aren't allowed"
  return ''
})
const noteError = computed(() => (containsLink(note.value) ? "Links aren't allowed — an @handle is fine." : ''))
const ready = computed(() => photoState.value === 'ok' && !!photoKey.value && !nameError.value && !noteError.value && human.value)

const PHOTO_ERRORS: Record<string, string> = {
  rejected_by_moderation: "This photo didn't pass moderation. Try another one.",
  too_large: 'That image is too large.',
  not_an_image: "That file doesn't look like an image.",
}

async function onPhoto(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  photoError.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    photoState.value = 'error'
    photoError.value = 'Use a JPG, PNG or WebP image.'
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    photoState.value = 'error'
    photoError.value = 'The image is over 10 MB.'
    return
  }
  photoState.value = 'checking'
  photoKey.value = null
  try {
    const dataUrl = await squarePhoto(file)
    photo.value = dataUrl
    photoKey.value = (await api.uploadPhoto(dataUrl)).photoKey
    photoState.value = 'ok'
  } catch (err) {
    photoState.value = 'error'
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    photoError.value = PHOTO_ERRORS[code] ?? "Couldn't upload the photo. Try again."
  }
}

const UNWRAP_ERRORS: Record<string, string> = {
  gift_unwrapped: 'This gift was just opened.',
  gift_not_found: "This gift link doesn't work any more.",
  links_not_allowed: "Links aren't allowed in the name or note.",
  unknown_photo: 'Your photo expired. Upload it again.',
  captcha_failed: 'Captcha check failed. Try again.',
}

const me = useMe()
async function unwrap() {
  touched.value = true
  if (!ready.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    // The recipient's owner key: the frame is theirs from now on.
    const f = await api.gifts.unwrap(token.value, {
      name: name.value.trim(), note: note.value.trim(), photoKey: photoKey.value ?? undefined,
    })
    frame.value = fromApi(f)
    storyUrl.value = f.storyUrl || api.storyUrl(f.id)
    rememberMine(f.id)
    loadWall(true)
    // The frame is theirs: their profile is made from it (the header's button shows it).
    void me.load(true)
    state.value = 'done'
  } catch (err) {
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    error.value = UNWRAP_ERRORS[code] ?? "Couldn't open the gift. Try again."
    if (code === 'gift_unwrapped') open(token.value)
  } finally {
    busy.value = false
  }
}

const initials = computed(() => name.value.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?')
</script>

<template>
  <div class="page">
    <SiteHeader />
    <main class="main">
      <template v-if="state === 'loading'">
        <h1>Opening your gift…</h1>
      </template>

      <template v-else-if="state === 'demo'">
        <h1>A gift for you</h1>
        <p class="muted">This is the demo wall: gifts can't be opened here.</p>
      </template>

      <template v-else-if="state === 'missing'">
        <h1>We couldn't find this gift</h1>
        <p class="muted">Check that the link is complete. If it was just bought, the payment may take a moment — try again in a minute.</p>
        <NuxtLink to="/" class="btn btn--lg">See the wall</NuxtLink>
      </template>

      <template v-else-if="state === 'opened' && frame">
        <h1>This gift was already opened</h1>
        <p class="muted">{{ numberText }} belongs to {{ frame.name }} now. A gift can only be opened once.</p>
        <NuxtLink :to="frame.number ? `/?n=${frame.number}` : '/'" class="btn btn--lg">See it on the wall</NuxtLink>
      </template>

      <template v-else-if="state === 'done' && frame">
        <span class="pill pill--ok">Gift opened</span>
        <h1>You're on the wall. Forever.</h1>
        <ShareStory :frame="frame" :story-url="storyUrl" />
        <div class="actions">
          <NuxtLink :to="frame.number ? `/?n=${frame.number}&mine=1&unwrapped=1` : `/?frame=${frame.id}&mine=1&unwrapped=1`" class="btn btn--ghost btn--lg">See it on the wall</NuxtLink>
          <NuxtLink :to="meLink()" class="btn btn--ghost btn--lg">Your profile</NuxtLink>
        </div>
        <SaveKey />
      </template>

      <form v-else-if="state === 'wrapped' && frame" class="form" novalidate @submit.prevent="unwrap">
        <div class="hero">
          <GiftBox class="hero__box" />
          <div class="hero__text">
            <span class="hero__tag">A gift for you</span>
            <h1>Someone gave you a spot on the wall. Forever.</h1>
            <p class="muted">
              {{ numberText }} · {{ zone?.name }} · cell ({{ frame.x }}, {{ frame.y }}). It's wrapped on the wall right now.
              Add your photo, name and note to open it — then it's yours, and it can't be changed later.
            </p>
          </div>
        </div>

        <div class="field">
          <label class="field__label" for="photo">Photo</label>
          <div class="photo">
            <div class="photo__preview">
              <img v-if="photo" :src="photo" alt="Your photo, cropped to a square">
              <span v-else aria-hidden="true">{{ initials }}</span>
            </div>
            <div class="photo__side">
              <span v-if="photoState === 'ok'" class="pill pill--ok">Passed moderation</span>
              <span v-else-if="photoState === 'checking'" class="pill pill--wait" role="status">Checking…</span>
              <span v-else-if="photoState === 'error'" class="pill pill--danger" role="alert">{{ photoError }}</span>
              <span class="field__hint">Square crop, JPG, PNG or WebP. Checked the moment you upload.</span>
              <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" class="photo__input sr-only" @change="onPhoto">
              <label for="photo" class="btn btn--ghost photo__pick"><UiIcon icon="plus" :size="12" />{{ photoState === 'ok' ? 'Change photo' : 'Choose a photo' }}</label>
            </div>
          </div>
          <span v-if="touched && photoState !== 'ok'" class="field__error">Add a photo to open the gift.</span>
        </div>

        <div class="field">
          <label class="field__label" for="name">Name</label>
          <input id="name" v-model="name" class="input" :class="{ 'input--invalid': touched && nameError }" type="text" :maxlength="NAME_MAX" autocomplete="name">
          <span v-if="touched && nameError" class="field__error">{{ nameError }}</span>
        </div>

        <div class="field">
          <div class="field__row">
            <label class="field__label" for="note">Note</label>
            <span class="field__hint">{{ note.length }} / {{ NOTE_MAX }}</span>
          </div>
          <textarea id="note" v-model="note" class="input" :class="{ 'input--invalid': noteError }" rows="4" :maxlength="NOTE_MAX" />
          <span v-if="noteError" class="field__error">{{ noteError }}</span>
          <span v-else class="field__hint">A quote, a hello, your @handle. Links aren't allowed.</span>
        </div>

        <label class="captcha">
          <input v-model="human" type="checkbox">
          <span>Verify you're human</span>
          <small>captcha</small>
        </label>

        <button type="submit" class="btn btn--lg next" :aria-disabled="!ready || busy">{{ busy ? 'Opening…' : 'Open my gift' }}</button>
        <p v-if="error" class="pill pill--danger" role="alert">{{ error }}</p>
      </form>
    </main>
  </div>
</template>

<style scoped>
.main {
  max-width: 680px;
  margin: 0 auto;
  padding: 40px 24px 64px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}
h1 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 32px); }
.muted { margin: 0; color: var(--muted); line-height: 1.5; }
.form { width: 100%; display: flex; flex-direction: column; gap: 24px; }
.hero { display: flex; gap: 20px; align-items: flex-start; }
.hero__box { width: 104px; height: 104px; flex: none; }
.hero__text { display: flex; flex-direction: column; gap: 8px; }
.hero__tag { font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #FFD27A; }
.field__row { display: flex; justify-content: space-between; align-items: baseline; }
.photo {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  padding: 16px;
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--paper);
}
.photo__preview {
  width: 96px;
  height: 96px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--accent-soft);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 600;
  overflow: hidden;
  flex-shrink: 0;
}
.photo__preview img { width: 100%; height: 100%; object-fit: cover; }
.photo__side { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; flex: 1; min-width: 200px; }
.photo__pick { min-height: 40px; padding: 0 14px; font-size: 14px; cursor: pointer; }
.photo__input:focus-visible + .photo__pick { box-shadow: inset 0 0 0 2px var(--accent); }
.captcha {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 0; box-shadow: inset 0 0 0 2px var(--line-strong);
  border-radius: 0;
  background: var(--paper-2);
  font-size: 14px;
  cursor: pointer;
}
.captcha input { width: 22px; height: 22px; margin: 0; accent-color: var(--accent); }
.captcha span { flex: 1; }
.captcha small { font-size: 11px; color: var(--muted); }
.next { align-self: flex-start; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; padding-top: 8px; border-top: 1px solid var(--line-soft); width: 100%; }
@media (max-width: 640px) {
  .main { padding: 28px 16px 48px; }
  h1 { font-size: 26px; }
  .hero { flex-direction: column; }
  .next { align-self: stretch; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.photo) { position: relative; }
.photo { isolation: isolate; }
.photo::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
