<script setup lang="ts">
import { containsLink, formatUsd, isOpenCell, NAME_MAX, NOTE_MAX, placementError, zoneOfCell, zonePrice } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { nextStepText, unlockText } from '~/shared/news'
import { squarePhoto } from '~/composables/useDraft'
import { ApiError } from '~/composables/useApi'
import { parseCell, parseId, spotQuery } from '~/shared/nearby'

const route = useRoute()

const draft = useDraft()
useHead({ title: () => draft.value.gift ? 'Gift a spot — The Living Wall' : 'Immortalize yourself — The Living Wall' })

// ?gift=1 (from "Gift this spot" or "Gift a spot") opens the form as a gift.
// The query is watched: on a direct load it only appears after hydration.
// The address is the one source: the switch below rewrites it.
watch(() => route.query.gift, (g) => { draft.value.gift = g === '1' }, { immediate: true })
const photoState = ref<'empty' | 'checking' | 'ok' | 'error'>(draft.value.photo ? 'ok' : 'empty')
const photoError = ref('')
const touched = reactive({ name: false, note: false })

const noteHasLink = computed(() => containsLink(draft.value.note))
const nameError = computed(() => {
  const n = draft.value.name.trim()
  if (!n) return 'Add a name'
  if (containsLink(n)) return "Links aren't allowed"
  return ''
})
const noteError = computed(() => (noteHasLink.value ? "Links aren't allowed — an @handle is fine." : ''))
// A gift needs nothing here: its recipient adds the photo, name and note.
const ready = computed(() => draft.value.gift || (photoState.value === 'ok' && (!api.live || !!draft.value.photoKey) &&
  !nameError.value && !noteError.value))

const MAX_BYTES = 10 * 1024 * 1024
const api = useApi()
const { pricing } = usePricing()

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
  if (file.size > MAX_BYTES) {
    photoState.value = 'error'
    photoError.value = 'The image is over 10 MB.'
    return
  }
  photoState.value = 'checking'
  draft.value.photoKey = null
  try {
    const dataUrl = await squarePhoto(file)
    draft.value.photo = dataUrl
    if (api.live) {
      const res = await api.post<{ photoKey: string }>('/photos', { dataUrl })
      draft.value.photoKey = res.photoKey
    } else {
      await new Promise((r) => setTimeout(r, 500)) // demo: every photo passes
    }
    photoState.value = 'ok'
  } catch (err) {
    photoState.value = 'error'
    const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
    photoError.value = PHOTO_ERRORS[code] ?? "Couldn't upload the photo. Try again."
  }
}

// A spot picked on the wall first ("Claim this spot", "Gift this spot"):
// the form is then the last step — details, captcha and pay, all here.
const at = computed(() => parseCell(route.query.at))
const { load: loadWall, isFree, status: wallStatus, frames } = useWall()
onMounted(() => { if (at.value) loadWall() })
watch(at, (c) => { if (c) loadWall() })
const atZone = computed(() => at.value ? zoneOfCell(at.value.x, at.value.y) : null)
const atNow = computed(() => atZone.value && pricing.value ? zonePrice(pricing.value, atZone.value.id) : null)
const atProblem = computed(() => {
  const c = at.value
  if (!c) return null
  const err = placementError(c.x, c.y)
  if (err === 'out_of_bounds') return 'That spot is off the wall.'
  if (err === 'heart_not_for_sale') return "The heart isn't sold on the site."
  if (pricing.value && !isOpenCell(c.x, c.y, pricing.value)) return `This ring isn't on sale yet. ${unlockText(pricing.value, zoneOfCell(c.x, c.y).wave)}.`
  // isFree reads an index that is not reactive: depend on the loaded frames too.
  void frames.value
  if (wallStatus.value === 'ready' && !isFree(c.x, c.y, 1)) return 'Someone took this spot meanwhile.'
  return null
})
const spotLink = computed(() => ({ path: '/immortalize/spot', query: spotQuery(route.query) }))
const human = ref(false)
const { reserve, busy, error: payError, code: payCode, heldCheckout, demoHeld } = useReserve()
const canPay = computed(() => ready.value && !!atNow.value && !atProblem.value && human.value)

function next() {
  touched.name = true
  touched.note = true
  if (!ready.value) return
  if (at.value) {
    if (canPay.value) reserve(at.value)
    return
  }
  navigateTo({ path: '/immortalize/spot', query: spotQuery(route.query) })
}

const steps = computed(() => at.value ? ['Spot', 'Details', 'Pay'] : ['Details', 'Spot', 'Pay'])

// "Join this community": its name, so the buyer knows where they're headed.
const { info: communityInfo } = useCommunities()
const joining = ref<string | null>(null)
watch(() => parseId(route.query.join), async (id) => {
  joining.value = null
  if (id) joining.value = (await communityInfo(id))?.name ?? null
}, { immediate: true })

function setGift(on: boolean) {
  const { gift: _gift, ...rest } = route.query
  navigateTo({ query: on ? { ...rest, gift: '1' } : rest }, { replace: true })
}

const initials = computed(() => draft.value.name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?')
</script>

<template>
  <div class="page">
    <SiteHeader :step="at ? 2 : 1" :steps="steps" />
    <main class="main">
      <form class="form" novalidate @submit.prevent="next">
        <div class="mode" role="radiogroup" aria-label="Who is the frame for">
          <button type="button" role="radio" class="mode__opt" :aria-checked="!draft.gift" @click="setGift(false)">For me</button>
          <button type="button" role="radio" class="mode__opt" :aria-checked="draft.gift" @click="setGift(true)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zm0 0c1.5-3 5-4 5-1.5S14 8 12 8z" /></svg>
            As a gift
          </button>
        </div>

        <div v-if="draft.gift" class="intro">
          <h1>Gift a spot on the wall</h1>
          <p>
            You pick the spot and pay. It goes on the wall wrapped, as a gift box, with its own heartbeat number.
            You get a gift link to send — whoever opens it adds their photo, name and note, and the spot is theirs forever.
          </p>
        </div>
        <div v-else class="intro">
          <h1>Immortalize yourself</h1>
          <p>Your frame stays on the wall forever and can't be edited later — take a second to get it right.</p>
        </div>

        <p v-if="joining" class="joining" role="status">
          You're joining <b>{{ joining }}</b>. Next you pick a free spot touching its edge.<template v-if="draft.gift"> A gift doesn't join, though: whoever opens it chooses.</template>
        </p>

        <section v-if="at" class="chosen" :style="{ '--zone': atZone ? tierOf(atZone.id).accent : 'var(--line)' }" aria-label="The spot you picked">
          <div class="chosen__cell" aria-hidden="true" />
          <div class="chosen__info">
            <span class="chosen__label">{{ draft.gift ? "The gift's spot" : 'Your spot' }}</span>
            <b>Cell ({{ at.x }}, {{ at.y }}) · {{ atZone ? tierOf(atZone.id).name : '' }}</b>
            <span v-if="atProblem" class="chosen__problem">{{ atProblem }}</span>
            <span v-else-if="atNow" class="chosen__next">{{ nextStepText(atNow) }}</span>
          </div>
          <b v-if="atNow && !atProblem" class="chosen__price">{{ formatUsd(atNow.priceCents) }}</b>
          <NuxtLink :to="spotLink" class="chosen__change">{{ atProblem ? 'Pick another spot' : 'Change' }}</NuxtLink>
        </section>

        <template v-if="!draft.gift">
        <div class="field">
          <label class="field__label" for="photo">Photo</label>
          <div class="photo">
            <div class="photo__preview">
              <img v-if="draft.photo" :src="draft.photo" alt="Your photo, cropped to a square">
              <span v-else aria-hidden="true">{{ initials }}</span>
            </div>
            <div class="photo__side">
              <span v-if="photoState === 'ok'" class="pill pill--ok">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
                Passed moderation
              </span>
              <span v-else-if="photoState === 'checking'" class="pill pill--wait" role="status">Checking…</span>
              <span v-else-if="photoState === 'error'" class="pill pill--danger" role="alert">{{ photoError }}</span>
              <span class="field__hint">Square crop, JPG, PNG or WebP up to 5 MB. Checked the moment you upload.</span>
              <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" class="photo__input sr-only" @change="onPhoto">
              <label for="photo" class="btn btn--ghost photo__pick"><UiIcon icon="plus" :size="12" />{{ photoState === 'ok' ? 'Change photo' : 'Choose a photo' }}</label>
            </div>
          </div>
        </div>

        <div class="field">
          <label class="field__label" for="name">Name</label>
          <input
            id="name"
            v-model="draft.name"
            class="input"
            :class="{ 'input--invalid': touched.name && nameError }"
            type="text"
            :maxlength="NAME_MAX"
            autocomplete="name"
            @blur="touched.name = true"
          >
          <span v-if="touched.name && nameError" class="field__error">{{ nameError }}</span>
        </div>

        <div class="field">
          <div class="field__row">
            <label class="field__label" for="note">Note</label>
            <span class="field__hint">{{ draft.note.length }} / {{ NOTE_MAX }}</span>
          </div>
          <textarea
            id="note"
            v-model="draft.note"
            class="input"
            :class="{ 'input--invalid': noteError }"
            rows="4"
            :maxlength="NOTE_MAX"
            @blur="touched.note = true"
          />
          <span v-if="noteError" class="field__error">{{ noteError }}</span>
          <span v-else class="field__hint">A quote, a hello, your @handle. Links aren't allowed.</span>
        </div>
        </template>

        <div v-if="!at" class="field">
          <span class="field__label">Price</span>
          <ul v-if="pricing" class="prices">
            <li v-for="z in pricing.zones" :key="z.zone.id" class="price" :class="{ 'price--closed': !z.open }">
              <i class="price__swatch" :style="{ background: tierOf(z.zone.id).accent }" />
              <span class="price__name">{{ tierOf(z.zone.id).name }}</span>
              <template v-if="z.open">
                <span class="price__value">{{ formatUsd(z.priceCents) }}</span>
                <span class="price__next">{{ nextStepText(z) }}</span>
              </template>
              <template v-else>
                <span class="price__value price__value--soon">Soon</span>
                <span class="price__next">Opens in wave {{ z.zone.wave }}</span>
              </template>
            </li>
          </ul>
          <span class="field__hint">
            Every frame is one cell. Closer to the heart costs more, and each zone's price steps up as it fills —
            the earlier, the cheaper. The wall opens from the center out.
          </span>
          <span v-if="pricing && pricing.foundersLeft > 0" class="founders">
            ★ The first 1,000 frames get a Founder badge · {{ pricing.foundersLeft.toLocaleString('en-US') }} left
          </span>
        </div>

        <template v-if="at">
          <label class="captcha">
            <input v-model="human" type="checkbox">
            <span>Verify you're human</span>
            <small>captcha</small>
          </label>
          <button type="submit" class="btn btn--lg next" :aria-disabled="!canPay || busy">
            {{ busy ? 'Reserving…' : atNow && !atProblem ? `Reserve & pay ${formatUsd(atNow.priceCents)}` : 'Reserve & pay' }}
          </button>
          <p v-if="payError" class="pill pill--danger pay-error" role="alert">
            {{ payError }}
            <NuxtLink v-if="payCode === 'spot_taken' || payCode === 'zone_closed'" :to="spotLink">Pick another spot</NuxtLink>
          </p>
          <a v-if="heldCheckout" :href="heldCheckout" class="btn btn--ghost next">Go to my held spot</a>
          <p v-if="demoHeld" class="pill pill--wait" role="status">Demo: payments aren't live, so nothing is held.</p>
          <span class="field__hint">We hold the spot for 15 minutes while you pay.</span>
        </template>
        <button v-else type="submit" class="btn btn--lg next" :aria-disabled="!ready">
          {{ draft.gift ? 'Choose the spot' : 'Choose your spot' }}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
        <span v-if="!ready && !draft.gift && touched.name && photoState !== 'ok'" class="field__error">Add a photo to continue.</span>
      </form>

      <aside class="aside">
        <span class="aside__label">How people will see it</span>
        <div v-if="draft.gift" class="preview">
          <div class="preview__top">
            <GiftBox class="preview__avatar preview__avatar--gift" />
            <div class="preview__who">
              <span class="preview__name">A gift</span>
              <span class="preview__meta">Waiting to be unwrapped</span>
            </div>
          </div>
          <p class="preview__note">A gift box on the wall until its new owner opens the link. Then it shows their photo, name and note.</p>
        </div>
        <div v-else class="preview">
          <div class="preview__top">
            <div class="preview__avatar">
              <img v-if="draft.photo" :src="draft.photo" alt="">
              <span v-else>{{ initials }}</span>
            </div>
            <div class="preview__who">
              <span class="preview__name">{{ draft.name || 'Your name' }}</span>
              <span class="preview__meta">{{ atZone ? `${tierOf(atZone.id).name} · cell (${at!.x}, ${at!.y})` : 'Zone set in step 2' }}</span>
            </div>
          </div>
          <p class="preview__note">{{ draft.note || 'Your note will appear here.' }}</p>
        </div>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.main {
  max-width: 1120px;
  margin: 0 auto;
  padding: 40px 24px 64px;
  display: flex;
  flex-wrap: wrap;
  gap: 40px;
  align-items: flex-start;
}
.form { flex: 999 1 520px; min-width: 0; display: flex; flex-direction: column; gap: 28px; }
.intro h1 { margin: 0 0 8px; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: clamp(26px, 8vw, 36px); }
.intro p { margin: 0; color: var(--muted); font-size: 16px; line-height: 1.5; }
.joining {
  margin: 0;
  padding: 10px 14px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--community-soft);
  border: 0; --ring: color-mix(in srgb, var(--community) 40%, transparent);
  color: var(--ink-2);
  font-size: 14px;
  line-height: 1.5;
}
.joining b { color: var(--community); }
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
.photo__preview img, .preview__avatar img { width: 100%; height: 100%; object-fit: cover; }
.photo__side { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; flex: 1; min-width: 200px; }
.photo__pick { min-height: 40px; padding: 0 14px; font-size: 14px; cursor: pointer; }
.photo__input:focus-visible + .photo__pick { box-shadow: inset 0 0 0 2px var(--accent); }
.prices { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.price {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border: 0; --ring: var(--line-strong);
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--paper);
}
.price__swatch { width: 12px; height: 12px; border-radius: 0; }
.price__name { font-size: 13px; color: var(--muted); }
.price__value { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 18px; font-variant-numeric: tabular-nums; }
.price__value--soon { color: var(--muted); }
.price__next { font-size: 11px; line-height: 1.35; color: var(--muted); }
.price--closed {
  background-color: var(--ground);
  background-image: repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 6px);
}
.price--closed .price__swatch { opacity: 0.5; }
.founders { font-size: 13px; font-weight: 600; color: var(--heart); }
.next { align-self: flex-start; }
.chosen {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border: 0; --ring: color-mix(in srgb, var(--zone) 50%, var(--line));
  border-radius: 0; clip-path: var(--px-soft);
  background: color-mix(in srgb, var(--zone) 8%, var(--paper));
}
.chosen__cell { width: 40px; height: 40px; flex: none; border-radius: 0; clip-path: var(--px-soft); border: 2px dashed var(--zone); }
.chosen__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.chosen__label { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
.chosen__info b { font-size: 15px; }
.chosen__next { font-size: 12px; color: var(--muted); }
.chosen__problem { font-size: 13px; color: var(--danger, #E24B4A); }
.chosen__price { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 24px; }
.chosen__change { font-size: 14px; white-space: nowrap; }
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
  align-self: stretch;
  max-width: 420px;
}
.captcha input { width: 22px; height: 22px; margin: 0; accent-color: var(--accent); }
.captcha span { flex: 1; }
.captcha small { font-size: 11px; color: var(--muted); }
.pay-error { align-self: flex-start; margin: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.mode { display: inline-flex; align-self: flex-start; padding: 4px; gap: 4px; border-radius: 0; clip-path: var(--px-round); background: var(--line-soft); }
.mode__opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: 0; clip-path: var(--px-round);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.mode__opt[aria-checked='true'] { background: var(--paper); color: var(--ink); }
.preview__avatar--gift { background: none; }
.aside { flex: 1 1 300px; display: flex; flex-direction: column; gap: 12px; position: sticky; top: 24px; }
.aside__label { font-size: 13px; font-weight: 500; color: var(--muted); }
.preview {
  background: var(--paper);
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.preview__top { display: flex; gap: 12px; align-items: center; }
.preview__avatar {
  width: 72px;
  height: 72px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--accent-soft);
  color: var(--accent-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 600;
  overflow: hidden;
  flex-shrink: 0;
}
.preview__who { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.preview__name { font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.preview__meta { font-size: 12px; color: var(--muted); }
.preview__note { margin: 0; font-size: 14px; line-height: 1.5; color: var(--ink-2); overflow-wrap: anywhere; white-space: pre-line; }
@media (max-width: 720px) {
  .main { padding: 24px 16px 48px; gap: 28px; }
  .intro h1 { font-size: 28px; }
  .prices { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .next { align-self: stretch; }
  .aside { position: static; }
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.joining) { position: relative; }
.joining { isolation: isolate; }
.joining::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.photo) { position: relative; }
.photo { isolation: isolate; }
.photo::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.price) { position: relative; }
.price { isolation: isolate; }
.price::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.chosen) { position: relative; }
.chosen { isolation: isolate; }
.chosen::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.preview) { position: relative; }
.preview { isolation: isolate; }
.preview::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
