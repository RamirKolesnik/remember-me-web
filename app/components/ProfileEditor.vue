<script setup lang="ts">
// "Your public profile" on My frames: make one, change it or take it down.
// Opt-in: until it is published, nothing ties this key's frames together.
import { ApiError } from '~/composables/useApi'
import { PROFILE_ERRORS, type MyProfile } from '~/composables/useProfile'
import type { WallFrame } from '~/composables/useWall'
import { BIO_MAX, handleError, HANDLE_MAX, normalizeHandle, PROFILE_NAME_MAX } from '~/shared/profile'
import { profileRoute } from '~/shared/pulse'
import { containsLink } from '~/shared/wall'

const props = defineProps<{ frames: WallFrame[] }>()
const api = useApi()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const published = ref<string | null>(null)
const handle = ref('')
const name = ref('')
const bio = ref('')
const photoFrame = ref<number | null>(null)
const hidden = ref<number[]>([])

async function load() {
  state.value = 'loading'
  try {
    const me = await api.get<MyProfile>('/me/profile', api.ownerIfAny())
    const p = me.profile
    published.value = p?.handle ?? null
    handle.value = p?.handle ?? ''
    name.value = p?.name ?? props.frames[props.frames.length - 1]?.name ?? ''
    bio.value = p?.bio ?? ''
    photoFrame.value = me.photoFrameId ?? null
    hidden.value = me.hiddenFrameIds ?? []
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
}
onMounted(load)

// The handle: checked as it is typed, against the rules and then the API.
const typed = computed(() => normalizeHandle(handle.value))
const check = ref<{ handle: string; ok: boolean; error?: string } | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
watch(typed, (h) => {
  if (timer) clearTimeout(timer)
  check.value = null
  if (!h || handleError(h) || h === published.value) return
  timer = setTimeout(async () => {
    try {
      const r = await api.get<{ handle: string; available: boolean; error?: string }>(`/handles/${h}`, api.ownerIfAny())
      if (r.handle === typed.value) check.value = { handle: r.handle, ok: r.available, error: r.error }
    } catch { /* the save will tell */ }
  }, 350)
})
const handleMsg = computed(() => {
  const h = typed.value
  if (!h) return ''
  const local = handleError(h)
  if (local && local !== 'handle_too_short') return PROFILE_ERRORS[local]
  if (check.value?.handle === h && !check.value.ok) return PROFILE_ERRORS[check.value.error ?? 'handle_taken']
  return ''
})
const handleOk = computed(() => !!typed.value && (typed.value === published.value || (check.value?.handle === typed.value && check.value.ok)))

const nameError = computed(() => (containsLink(name.value) ? PROFILE_ERRORS.links_not_allowed : ''))
const bioError = computed(() => (containsLink(bio.value) ? PROFILE_ERRORS.links_not_allowed : ''))
const shown = computed(() => props.frames.filter((f) => !hidden.value.includes(f.id)))
const faces = computed(() => shown.value.filter((f) => f.photoUrl))
const face = computed(() => faces.value.find((f) => f.id === photoFrame.value)?.id ?? faces.value[faces.value.length - 1]?.id ?? null)

function toggle(id: number) {
  hidden.value = hidden.value.includes(id) ? hidden.value.filter((x) => x !== id) : [...hidden.value, id]
}

const busy = ref(false)
const error = ref('')
const saved = ref(false)
const ready = computed(() => !!typed.value && !handleError(typed.value) && !!name.value.trim()
  && !nameError.value && !bioError.value && shown.value.length > 0 && !busy.value)

async function save() {
  if (!ready.value) return
  busy.value = true
  error.value = ''
  saved.value = false
  try {
    const res = await api.put<MyProfile>('/me/profile', {
      handle: typed.value,
      name: name.value.trim(),
      bio: bio.value.trim(),
      photoFrameId: face.value,
      hiddenFrameIds: hidden.value,
    }, api.owner())
    published.value = res.profile?.handle ?? null
    handle.value = published.value ?? handle.value
    saved.value = true
  } catch (err) {
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    error.value = PROFILE_ERRORS[code] ?? "Couldn't save. Try again in a minute."
  } finally {
    busy.value = false
  }
}

const confirming = ref(false)
async function takeDown() {
  if (!confirming.value) {
    confirming.value = true
    return
  }
  busy.value = true
  error.value = ''
  try {
    await api.del('/me/profile', api.owner())
    published.value = null
    saved.value = false
    confirming.value = false
  } catch {
    error.value = "Couldn't take it down. Try again in a minute."
  } finally {
    busy.value = false
  }
}

const num = (f: WallFrame) => f.number ? `#${f.number.toLocaleString('en-US')}` : ''
</script>

<template>
  <section id="profile" class="prof" aria-labelledby="prof-title">
    <div class="prof__head">
      <h2 id="prof-title">{{ published ? 'Your public profile' : 'Create your profile' }}</h2>
      <NuxtLink v-if="published" :to="profileRoute(published)" class="prof__view">View @{{ published }} →</NuxtLink>
    </div>
    <p class="muted">
      Anyone who opens one of the frames you show will see your profile and your other shown frames.
      Change it or take it down any time — your frames stay on the wall either way.
    </p>

    <p v-if="state === 'loading'" class="muted">Loading…</p>
    <p v-else-if="state === 'error'" class="muted">Couldn't load your profile. <button type="button" class="linkish" @click="load">Try again</button></p>

    <form v-else class="prof__form" @submit.prevent="save">
      <div class="prof__row">
        <div class="field">
          <label class="field__label" for="p-handle">Handle</label>
          <div class="handle" :class="{ 'handle--ok': handleOk, 'handle--bad': handleMsg }">
            <span aria-hidden="true">@</span>
            <input id="p-handle" v-model="handle" :maxlength="HANDLE_MAX + 1" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="yourname" aria-describedby="p-handle-hint">
          </div>
          <span v-if="handleMsg" id="p-handle-hint" class="field__error">{{ handleMsg }}</span>
          <span v-else-if="handleOk && typed !== published" id="p-handle-hint" class="field__hint ok">✓ @{{ typed }} is free</span>
          <span v-else id="p-handle-hint" class="field__hint">3–24 letters, digits or _.</span>
        </div>
        <div class="field">
          <label class="field__label" for="p-name">Name</label>
          <input id="p-name" v-model="name" class="input" :class="{ 'input--invalid': nameError }" :maxlength="PROFILE_NAME_MAX">
          <span v-if="nameError" class="field__error">{{ nameError }}</span>
        </div>
      </div>

      <div class="field">
        <div class="prof__label">
          <label class="field__label" for="p-bio">Bio</label>
          <span class="field__hint">{{ bio.length }} / {{ BIO_MAX }}</span>
        </div>
        <textarea id="p-bio" v-model="bio" class="input prof__bio" :class="{ 'input--invalid': bioError }" rows="3" :maxlength="BIO_MAX" placeholder="Who you are, in a line or two." />
        <span v-if="bioError" class="field__error">{{ bioError }}</span>
        <span v-else class="field__hint">No links — an @handle is fine.</span>
      </div>

      <fieldset v-if="faces.length > 1" class="prof__set">
        <legend class="field__label">Profile photo · from your frames</legend>
        <div class="faces">
          <label v-for="f in faces" :key="f.id" class="face" :class="{ 'face--on': f.id === face }">
            <input v-model="photoFrame" type="radio" name="p-face" :value="f.id" class="sr">
            <img :src="f.photoUrl!" :alt="`Heartbeat ${num(f)}`">
          </label>
        </div>
      </fieldset>

      <fieldset class="prof__set">
        <legend class="field__label">Frames on your profile</legend>
        <label v-for="f in frames" :key="f.id" class="fr" :class="{ 'fr--off': hidden.includes(f.id) }">
          <input type="checkbox" :checked="!hidden.includes(f.id)" @change="toggle(f.id)">
          <span class="fr__pic" :style="{ background: f.color, color: f.ink }">
            <img v-if="f.photoUrl" :src="f.photoUrl" alt="">
            <template v-else>{{ f.initials }}</template>
          </span>
          <span class="fr__main"><b>Heartbeat {{ num(f) }}</b><span>{{ f.name }}</span></span>
          <span class="fr__state">{{ hidden.includes(f.id) ? 'Hidden' : 'Shown' }}</span>
        </label>
        <span v-if="!shown.length" class="field__error">{{ PROFILE_ERRORS.no_frames_shown }}</span>
        <span v-else class="field__hint">A hidden frame stays on the wall, but its card won't link to your profile.</span>
      </fieldset>

      <p class="gifts">
        <b>Your gifts stay private.</b> The profile shows only how many you gave — never who opened them or where they are.
      </p>

      <p v-if="error" class="field__error" role="alert">{{ error }}</p>
      <p v-if="saved" class="pill pill--ok" role="status">Published · @{{ published }}</p>
      <div class="prof__actions">
        <button type="submit" class="btn btn--lg" :aria-disabled="!ready">{{ busy ? 'Saving…' : published ? 'Save changes' : 'Publish profile' }}</button>
        <button v-if="published" type="button" class="btn btn--ghost" :disabled="busy" @click="takeDown">
          {{ confirming ? 'Yes, take it down' : 'Take down profile' }}
        </button>
        <button v-if="confirming" type="button" class="linkish" @click="confirming = false">Keep it</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.prof {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: color-mix(in srgb, var(--amber-ink) 25%, transparent);
  background: linear-gradient(180deg, var(--amber-soft), transparent 160px), var(--paper);
}
.prof__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; }
h2 { margin: 0; font-size: 17px; font-weight: 600; }
.prof__view { font-size: 14px; color: var(--amber-ink); }
.prof__view:hover { color: var(--amber); }
.muted { margin: 0; color: var(--muted); line-height: 1.5; font-size: 14px; }
.linkish { border: 0; background: none; padding: 0; color: var(--accent); cursor: pointer; text-decoration: underline; font-size: 14px; min-height: 44px; }
.prof__form { display: flex; flex-direction: column; gap: 20px; }
.prof__row { display: flex; flex-wrap: wrap; gap: 16px; }
.prof__row .field { flex: 1 1 240px; min-width: 0; }
.prof__label { display: flex; justify-content: space-between; align-items: baseline; }
.prof__bio { min-height: 0; padding: 12px 14px; line-height: 1.5; resize: vertical; }
.handle {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 48px;
  padding: 0 14px;
  border-radius: 0;
  border: 0; box-shadow: inset 0 0 0 2px var(--line-strong);
  background: var(--ground);
}
.handle:focus-within { box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--accent); }
.handle span { color: var(--muted); font-size: 16px; }
.handle input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 16px; }
.handle--ok { border-color: color-mix(in srgb, var(--ok) 55%, transparent); }
.handle--bad { border-color: var(--danger); }
.ok { color: var(--ok); }
.prof__set { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.prof__set legend { margin-bottom: 10px; padding: 0; }
.faces { display: flex; flex-wrap: wrap; gap: 12px; }
.face { position: relative; cursor: pointer; border-radius: 0; clip-path: var(--px-soft); }
.face img { display: block; width: 64px; height: 64px; border-radius: 0; clip-path: var(--px-soft); object-fit: cover; }
.face--on img { box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--amber-ink); }
.face:focus-within img { box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--accent); }
.sr { position: absolute; opacity: 0; width: 1px; height: 1px; }
.fr {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 60px;
  padding: 8px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background: var(--paper-2);
  cursor: pointer;
}
.fr input { width: 20px; height: 20px; flex: none; accent-color: var(--accent); }
.fr--off { background: transparent; border-color: var(--line-soft); opacity: 0.6; }
.fr__pic { width: 40px; height: 40px; flex: none; border-radius: 0; clip-path: var(--px-soft); overflow: hidden; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 14px; }
.fr__pic img { width: 100%; height: 100%; object-fit: cover; }
.fr__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.fr__main b { font-size: 14px; }
.fr__main span { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fr__state { font-size: 12px; color: var(--muted); }
.gifts {
  margin: 0;
  padding: 12px 14px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: color-mix(in srgb, var(--accent-ink) 35%, transparent);
  background: color-mix(in srgb, var(--accent-ink) 7%, transparent);
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink-2);
}
.gifts b { color: var(--accent-ink); font-weight: 600; }
.prof__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.pill { align-self: flex-start; margin: 0; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.prof) { position: relative; }
.prof { isolation: isolate; }
.prof::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.fr) { position: relative; }
.fr { isolation: isolate; }
.fr::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.gifts) { position: relative; }
.gifts { isolation: isolate; }
.gifts::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
