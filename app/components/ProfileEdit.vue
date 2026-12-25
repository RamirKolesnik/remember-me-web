<script setup lang="ts">
import { ApiError } from '~/composables/useApi'
import { PROFILE_ERRORS, profileFormErrors } from '~/shared/profileBook'
import { BIO_MAX, handleError, HANDLE_MAX, normalizeHandle, PROFILE_NAME_MAX } from '~/shared/profile'

// Edit the profile (behind Overview's "Edit"): the form on the right page,
// the charter as it will look on the left. The picture: a photo of one of
// your frames, or one of your own (moderated like a frame's). The handle is
// checked as it is typed. Every frame is always on the profile; there is no
// hiding one and no taking the profile down (the owner's call, 25.12.2026).
const props = defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const book = useProfileBook()
const ui = book.ui

const p = computed(() => me.profile.value)
const faces = computed(() => me.frames.value.filter((f) => f.photoUrl))

// The form starts from the profile as it is, once per visit to the page.
function start() {
  const now = p.value
  if (ui.form || !now) return
  ui.form = { handle: now.handle, name: now.name, bio: now.bio }
  ui.pic = { kind: 'keep' }
}
onMounted(start)
watch(p, start)
const form = computed(() => ui.form ?? { handle: p.value?.handle ?? '', name: p.value?.name ?? '', bio: p.value?.bio ?? '' })

// The picture as it will be, and which choice is on.
const upload = ref<{ key: string | null; url: string } | null>(null)
const picUrl = computed(() => {
  const pic = ui.pic
  if (pic.kind === 'own') return pic.url
  if (pic.kind === 'frame') return faces.value.find((f) => f.id === pic.id)?.photoUrl ?? faces.value[0]?.photoUrl ?? null
  return p.value?.photoUrl ?? null
})
const onFace = (id: number) => {
  const pic = ui.pic
  if (pic.kind === 'frame') return pic.id === id
  if (pic.kind === 'keep' && p.value && !p.value.ownPhoto) return (p.value.photoFrameId ?? faces.value[0]?.id) === id
  return false
}
const onOwn = computed(() => ui.pic.kind === 'own' || (ui.pic.kind === 'keep' && !!p.value?.ownPhoto))
const ownUrl = computed(() => (ui.pic.kind === 'own' ? ui.pic.url : upload.value?.url ?? (p.value?.ownPhoto ? p.value.photoUrl : null)))
function pickOwn() {
  if (upload.value) ui.pic = { kind: 'own', ...upload.value }
  else if (p.value?.ownPhoto) ui.pic = { kind: 'keep' }
}

const photoState = ref<'idle' | 'checking' | 'error'>('idle')
const photoError = ref('')
async function onPhoto(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  photoState.value = 'checking'
  photoError.value = ''
  try {
    upload.value = await me.uploadPhoto(file)
    ui.pic = { kind: 'own', ...upload.value }
    photoState.value = 'idle'
  } catch (err) {
    photoState.value = 'error'
    photoError.value = err instanceof Error ? err.message : "Couldn't upload the photo. Try again."
  }
}

// The handle: the rules as it is typed, then the API (your own counts as free).
const typed = computed(() => normalizeHandle(form.value.handle))
const check = ref<{ handle: string; ok: boolean; error?: string } | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
watch(typed, (h) => {
  if (timer) clearTimeout(timer)
  check.value = null
  if (!h || handleError(h) || h === p.value?.handle) return
  timer = setTimeout(async () => {
    const r = await me.handleFree(h)
    if (r && typed.value === h) check.value = { handle: h, ok: r.ok, error: r.error }
  }, 350)
})
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

const tried = ref(false)
const errors = computed(() => profileFormErrors(form.value))
const handleMsg = computed(() => {
  const h = typed.value
  if (!h) return tried.value ? PROFILE_ERRORS.handle_too_short! : ''
  const local = handleError(h)
  if (local && (local !== 'handle_too_short' || tried.value)) return PROFILE_ERRORS[local]!
  if (check.value?.handle === h && !check.value.ok) return PROFILE_ERRORS[check.value.error ?? 'handle_taken'] ?? PROFILE_ERRORS.handle_taken!
  return ''
})
const handleOk = computed(() => !!typed.value && typed.value !== p.value?.handle && check.value?.handle === typed.value && check.value.ok)

const busy = ref(false)
const error = ref('')
async function save() {
  tried.value = true
  error.value = ''
  const e = errors.value
  if (busy.value || e.handle || e.name || e.bio || handleMsg.value || photoState.value === 'checking') return
  busy.value = true
  try {
    await me.save({ ...form.value, pic: ui.pic })
    ui.form = null
    book.go('overview')
  } catch (err) {
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    error.value = PROFILE_ERRORS[code] ?? "Couldn't save. Try again in a minute."
    if (code === 'unknown_photo') upload.value = null
  } finally {
    busy.value = false
  }
}
function cancel() {
  ui.form = null
  book.go('overview')
}
const idOf = (s: string) => `pe-${props.side}-${s}`
</script>

<template>
  <!-- The charter as it will look. -->
  <template v-if="side === 'left'">
    <span class="bk__label">As people will see it</span>
    <div class="bk__show pe__charter">
      <PewterPhoto :photo="30" :src="picUrl" :initials="me.frames.value[0]?.initials" :color="me.frames.value[0]?.color" :ink="me.frames.value[0]?.ink" />
      <b class="bk__who" :class="{ 'bk__who--empty': !form.name.trim() }">{{ form.name.trim() || 'Your name' }}</b>
      <span class="bk__meta bk__num">@{{ typed || 'handle' }}</span>
      <PixelSprite :sprite="{ kind: 'rule', w: 29 }" />
      <p class="bk__people pe__bio" :class="{ 'bk__words--empty': !form.bio.trim() }">{{ form.bio.trim() || 'A line about you' }}</p>
    </div>
  </template>

  <template v-else>
    <div class="bk__body">
      <h2 class="bk__h2">Edit profile</h2>

      <div class="bk__field">
        <span class="bk__label">Photo</span>
        <div v-if="ownUrl || faces.length" class="pe__pics">
          <button v-if="ownUrl" type="button" class="pe__pic" :class="{ 'pe__pic--on': onOwn }" :aria-pressed="onOwn" aria-label="Your own photo" @click="pickOwn">
            <PewterPhoto mini :photo="9" :src="ownUrl" />
          </button>
          <button v-for="f in faces" :key="f.id" type="button" class="pe__pic" :class="{ 'pe__pic--on': onFace(f.id) }" :aria-pressed="onFace(f.id)" :aria-label="`The photo of ${f.name}`" @click="ui.pic = { kind: 'frame', id: f.id }">
            <PewterPhoto mini :photo="9" :src="f.photoUrl" />
          </button>
        </div>
        <div class="pe__upload">
          <input :id="idOf('photo')" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="onPhoto">
          <label :for="idOf('photo')" class="bk__chip">+ Your own photo</label>
          <span v-if="photoState === 'checking'" class="bk__small" role="status">Checking…</span>
          <span v-else-if="photoState === 'error'" class="bk__small bk__small--bad" role="alert">{{ photoError }}</span>
          <span v-else-if="faces.length" class="bk__small">Or pick one of your frames.</span>
          <span v-else class="bk__small">JPG, PNG or WebP, up to 10 MB</span>
        </div>
      </div>

      <label v-if="ui.form" class="bk__field">
        <span class="bk__label">Name</span>
        <input v-model="ui.form.name" class="bk__ink" :class="{ 'bk__ink--bad': tried && errors.name }" type="text" :maxlength="PROFILE_NAME_MAX" autocomplete="name">
        <span v-if="tried && errors.name" class="bk__small bk__small--bad">{{ errors.name }}</span>
      </label>
      <label v-if="ui.form" class="bk__field">
        <span class="bk__label">Handle</span>
        <span class="pe__at">
          <span class="pe__at-sign" aria-hidden="true">@</span>
          <input v-model="ui.form.handle" class="bk__ink" :class="{ 'bk__ink--bad': !!handleMsg }" type="text" :maxlength="HANDLE_MAX + 1" autocomplete="off" autocapitalize="off" spellcheck="false">
        </span>
        <span v-if="handleMsg" class="bk__small bk__small--bad">{{ handleMsg }}</span>
        <span v-else-if="handleOk" class="bk__small bk__small--ok">@{{ typed }} is free.</span>
        <span v-else class="bk__small">Your page's address: letters, digits and _.</span>
      </label>
      <label v-if="ui.form" class="bk__field">
        <span class="bk__label">About · <NumText :text="`${ui.form.bio.length} / ${BIO_MAX}`" /></span>
        <textarea v-model="ui.form.bio" class="bk__ink bk__ink--lined" :class="{ 'bk__ink--bad': !!errors.bio }" rows="3" :maxlength="BIO_MAX" />
        <span v-if="errors.bio" class="bk__small bk__small--bad">{{ errors.bio }}</span>
      </label>
      <p v-if="error" class="bk__small bk__small--bad" role="alert">{{ error }}</p>
    </div>
    <div class="bk__foot">
      <button type="button" class="bk__nav" @click="cancel">← Back</button>
      <button type="button" class="bk__cta pe__save" :aria-disabled="busy" @click="save">{{ busy ? 'Saving…' : 'Save' }}</button>
    </div>
  </template>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pe__charter { gap: calc(2.5 * var(--p)); }
.pe__bio { text-align: center; }
.pe__pics { display: flex; flex-wrap: wrap; gap: calc(2 * var(--p)); }
.pe__pic { position: relative; padding: 0; border: 0; background: none; cursor: pointer; }
.pe__pic::after { content: ''; position: absolute; left: 0; right: var(--p); bottom: calc(-1.5 * var(--p)); height: var(--p); }
.pe__pic--on::after { background: #EE6A55; }
.pe__pic:hover :deep(canvas) { filter: brightness(1.18); }
.pe__pic:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.pe__upload { display: flex; flex-wrap: wrap; align-items: center; gap: calc(2 * var(--p)); margin-top: var(--p); }
.pe__upload input:focus-visible + .bk__chip { outline: 2px solid #EE6A55; outline-offset: 2px; }
.pe__at { display: flex; align-items: baseline; gap: 2px; }
.pe__at-sign { font-family: var(--font); font-size: max(16px, calc(4.25 * var(--p))); color: #B3A3A7; }
.pe__save { min-width: calc(30 * var(--p)); padding: 0 calc(4 * var(--p)); }
</style>
