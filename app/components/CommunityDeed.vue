<script setup lang="ts">
import type { ScrollLayout } from '~/canvas/scroll'
import { paintSealPlace, SEAL_ART } from '~/canvas/seal'
import type { Founding } from '~/composables/useFounding'
import { COMMUNITY_ABOUT_MAX, COMMUNITY_NAME_MAX, tidyName } from '~/shared/community'
import { FOUND_GAPS, type FoundGap } from '~/shared/found'

// What is written on a community's parchment (CommunityScroll.vue): how many
// have settled round the head's frame, the name, what it is about, its picture
// (the head's photo until there is one), the signature with the button under
// it, and the place of the seal. As plain as the purchase's deed
// (PurchaseDeed.vue), and with its words' styles. A community that has its name
// needs no signature: only what changes is saved.
const props = defineProps<{
  of: Founding
  /** The seal is on it. */
  sealed: boolean
  kind: ScrollLayout['kind']
  /** The sheet's width, art pixels, and one of them in CSS px. */
  w: number
  k: number
  /** How tall it was while it was filled in, CSS px: the sheet does not shrink when it is signed. */
  tall: number
}>()
const emit = defineEmits<{ pen: [] }>()
const { frame, was, editing, signed, name, about, picture, ownPhoto, picState, onPicture, useHead: useFramePhoto, signature, gaps, bad, changed, busy, error } = props.of

// ---- sizes that depend on the sheet, art pixels (as on the deed) ----
const size = computed(() => {
  const phone = props.kind === 'phone', margin = phone ? 9 : 13, inner = props.w - 2 * margin, gap = 9
  const photo = Math.round((phone ? 96 : 188) / props.k)
  return { margin, photo, gap, pad: phone ? inner : inner - photo - gap }
})
const vars = computed(() => ({
  '--m': size.value.margin, '--pad': size.value.pad, '--photo': size.value.photo, '--cell': size.value.pad, '--gap': size.value.gap,
  minHeight: signed.value && props.tall && props.kind !== 'phone' ? `${props.tall}px` : undefined,
}))

/** Everyone in it, the head counted. */
const people = computed(() => signed.value?.named.members ?? was.value?.members ?? (frame.value?.members ?? 0) + 1)
const lead = computed(() => (editing.value || signed.value
  ? `${people.value.toLocaleString('en-US')} hearts under one seal.`
  : `${(people.value - 1).toLocaleString('en-US')} people settled round your frame. Give them one name.`))

// ---- what is still missing ----
const nameEl = ref<HTMLInputElement | null>(null)
const aboutEl = ref<HTMLTextAreaElement | null>(null)
const pictureEl = ref<HTMLInputElement | null>(null)
const padEl = ref<{ focus: () => void; $el: HTMLElement } | null>(null)
const led = ref<FoundGap | null>(null)
let ledTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(ledTimer))
/** To what is missing: in view, blinking, ready to be filled in. */
async function show(g: FoundGap) {
  const el = g === 'name' ? nameEl.value : g === 'about' ? aboutEl.value : g === 'picture' ? pictureEl.value : null
  const box = g === 'picture' ? pictureEl.value?.parentElement : el ?? padEl.value?.$el
  box?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'auto' : 'smooth' })
  if (el) el.focus({ preventScroll: true })
  else padEl.value?.focus()
  clearTimeout(ledTimer)
  led.value = null
  await nextTick()
  led.value = g
  ledTimer = setTimeout(() => { led.value = null }, 1100)
}
const checking = computed(() => picState.value === 'checking')
const left = computed(() => gaps.value.filter((g) => !(g === 'picture' && checking.value)))

const placeEl = ref<HTMLElement | null>(null)
defineExpose({
  place: () => placeEl.value,
  /** The sheet lies open: the pen waits in the empty name (not on a phone, whose keyboard would cover it). */
  begin() {
    if (name.value || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    nameEl.value?.focus({ preventScroll: true })
  },
})
</script>

<template>
  <div class="deed" :class="[`deed--${kind}`, 'deed--charter', { 'deed--signed': signed }]" :style="vars" :inert="!!signed || undefined">
    <header class="deed__head">
      <h2 id="charter-title" class="deed__title">Charter of a Community</h2>
      <p class="cd__lead"><NumText :text="lead" /></p>
    </header>

    <!-- Its name, what it is about, its picture. -->
    <section class="deed__who" aria-label="About the community">
      <div class="deed__name">
        <div class="deed__bar"><label for="charter-name" class="deed__label">Name</label></div>
        <p v-if="signed" class="deed__said deed__said--name">{{ tidyName(name) }}</p>
        <input
          v-else
          id="charter-name"
          ref="nameEl"
          v-model="name"
          class="deed__field deed__field--name"
          :class="{ 'deed__led': led === 'name' }"
          type="text"
          :maxlength="COMMUNITY_NAME_MAX"
          autocomplete="off"
          placeholder="Night Owls"
        >
      </div>
      <div v-if="!signed || about.trim()" class="deed__note">
        <div class="deed__bar">
          <label for="charter-about" class="deed__label">What it is about<small v-if="!signed"> optional</small></label>
          <span v-if="!signed && about" class="deed__small"><NumText :text="`${about.length} / ${COMMUNITY_ABOUT_MAX}`" /></span>
        </div>
        <p v-if="signed" class="deed__said">{{ about.trim() }}</p>
        <textarea
          v-else
          id="charter-about"
          ref="aboutEl"
          v-model="about"
          class="deed__field deed__field--note"
          :class="{ 'deed__led': led === 'about' }"
          rows="4"
          :maxlength="COMMUNITY_ABOUT_MAX"
          placeholder="Who you are together, in a line or two"
        />
      </div>
      <div class="deed__photo">
        <div class="deed__bar">
          <span class="deed__label">Picture</span>
          <button v-if="!signed && ownPhoto" type="button" class="deed__link" @click="useFramePhoto">Remove</button>
        </div>
        <component :is="signed ? 'span' : 'label'" :for="signed ? undefined : 'charter-picture'" class="deed__pic" :class="{ 'deed__pic--pick deed__pic--full': !signed, 'deed__field--bad': picState === 'error', 'deed__led': led === 'picture' }">
          <img v-if="picture" :src="picture" alt="">
          <span v-else-if="frame" class="deed__nobody" :style="{ background: frame.color, color: frame.ink }">{{ frame.initials }}</span>
          <template v-if="!signed">
            <span v-if="checking" class="deed__checking" role="status">Checking…</span>
            <span v-else class="deed__checking cd__change">{{ ownPhoto ? 'Change it' : 'Add a picture' }}</span>
          </template>
        </component>
        <input v-if="!signed" id="charter-picture" ref="pictureEl" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="onPicture">
      </div>
      <p v-if="bad && !signed" class="deed__small deed__small--bad deed__oops" role="alert">{{ bad }}</p>
    </section>

    <!-- The signature, and the button under it. -->
    <section class="deed__sign" :aria-label="editing ? 'Save' : 'Signature'">
      <SignaturePad v-if="!editing" ref="padEl" :model-value="signed ? signed.signature : signature" :w="size.pad" :fixed="!!signed" :led="led === 'signature'" @update:model-value="signature = $event" @pen="emit('pen')">
        <h3 class="deed__label">Signature</h3>
      </SignaturePad>
      <p v-if="signed" class="deed__sealed" :class="{ 'deed__sealed--on': sealed }" role="status">Sealed. As one.</p>
      <div v-else class="deed__do">
        <p class="cd__what">
          From afar your frames become this one picture on the wall. Anyone who settles at your edge can join.
        </p>
        <button type="button" class="deed__cta" :class="{ 'deed__cta--busy': busy }" :disabled="!!gaps.length || !changed || busy" aria-describedby="charter-left" @click="of.save()">
          <span>{{ busy ? (editing ? 'Saving…' : 'Signing…') : editing ? 'Save changes' : 'Found the community' }}</span>
        </button>
        <p v-if="error" id="charter-left" class="deed__small deed__small--bad" role="alert"><NumText :text="error" /></p>
        <p v-else id="charter-left" class="deed__small">
          <template v-if="left.length">Still needed: <template v-for="(g, i) in left" :key="g"><template v-if="i">, </template><button type="button" class="deed__link" @click="show(g)">{{ FOUND_GAPS[g] }}</button></template></template>
          <template v-else-if="checking">Checking your picture…</template>
        </p>
      </div>
    </section>

    <!-- The place of the seal. -->
    <section class="deed__seal" aria-label="The seal">
      <div ref="placeEl" class="deed__place">
        <ArtCanvas :w="SEAL_ART.place" :h="SEAL_ART.place" :paint="(c) => paintSealPlace(c, 'hearts')" />
      </div>
      <p v-if="!editing" class="deed__small deed__held">Two hearts, one seal: signed, you beat together.</p>
    </section>
  </div>
</template>

<style scoped src="../assets/deed.css"></style>
<style scoped>
/* One column with the picture and the seal beside it; no cell on this one. */
.deed--charter.deed--tall { grid-template: 'head head' auto 'who who' auto 'sign seal' auto / calc(var(--pad) * var(--p)) minmax(0, 1fr); }
.deed--charter.deed--phone { grid-template: 'head' auto 'who' auto 'sign' auto 'seal' auto / minmax(0, 1fr); }
.deed--charter .deed__head { padding-top: calc(2 * var(--p)); min-height: 0; gap: calc(1.5 * var(--p)); }
.deed--charter.deed--phone .deed__head { padding-top: calc(5 * var(--p)); }
.cd__lead { text-wrap: balance; color: var(--soft); }
.cd__what { font-size: max(14px, calc(3.6 * var(--p))); line-height: 1.4; color: var(--soft); text-wrap: pretty; }
.cd__change { opacity: 0.92; }
.deed__pic--pick:hover .cd__change { background: #8E1F1A; opacity: 1; }
#charter-picture:focus-visible { outline: none; }
.deed__photo:focus-within .deed__pic--pick { outline: 2px solid var(--red); outline-offset: 2px; }
</style>
