<script setup lang="ts">
import { paintRibbon, RIBBON } from '~/canvas/deedArt'
import type { ScrollLayout } from '~/canvas/scroll'
import { paintSealPlace, SEAL_ART } from '~/canvas/seal'
import type { BuyMode } from '~/shared/buy'
import { GAP_NAMES, type DeedGap } from '~/shared/deed'
import { initialsOf } from '~/shared/draft'
import { tierOf } from '~/shared/tiers'
import { formatUsd, NAME_MAX, NOTE_MAX, ZONES, zoneOfCell, type ZoneId } from '~/shared/wall'
import type { Purchase } from '~/composables/usePurchase'
import type { SignedDeed } from '~/composables/useDeed'

// What is written on the parchment (PurchaseScroll.vue): the purchase as an old
// contract, as plain as a form can be (the owner, 27.12.2026: "not a second's
// thought about where to press"). Three parts from the top: who (a name, a
// description, a photo; a gift only says how it works), the cell, the signature
// with "Pay" under it, and beside them the place of the seal with how long the
// cell is held. Whatever is filled in or pressed is a slip of lighter paper.
// "Pay" is off until nothing is missing; the line under it says what is, and
// leads there. A cell clicked on the wall is only shown; whoever came without
// one picks a ring here or the cell on the wall. Two ribbons at the top turn it
// into the deed of a gift and back. Once it is paid for (`signed`) the same
// sheet only shows what was agreed, and the scroll puts the seal on it.
const props = defineProps<{
  buy: Purchase
  signed: SignedDeed | null
  /** The seal is on it. */
  sealed: boolean
  kind: ScrollLayout['kind']
  /** The sheet's width, art pixels, and one of them in CSS px. */
  w: number
  k: number
  /** The ribbon just pulled, while the sheet turns to its deed. */
  turning: BuyMode | null
  /** How tall it was while it was filled in, CSS px: the sheet does not shrink when it is paid for. */
  tall: number
}>()
const emit = defineEmits<{ side: [mode: BuyMode]; pen: [] }>()
const buy = props.buy
const {
  asked, open, mode, draft, photo, nameError, noteError, signature,
  spot, zone, problem, price, pricing, choice, lost, suggestions,
  nearFrame, joinId, community, joins, gaps, busy, payError, heldCheckout, demoHeld, wallReady,
} = buy
const { state: photoState, error: photoError, onPhoto } = photo

/** What the sheet says: the deed being filled in, or the one paid for. */
const says = computed(() => {
  const s = props.signed
  if (s) {
    const { name, note, x, y } = s.frame
    return { gift: s.gift, name, note, photo: s.photo, spot: { x, y }, zone: zoneOfCell(x, y).id, price: s.price }
  }
  return {
    gift: mode.value === 'gift', name: draft.value.name, note: draft.value.note, photo: draft.value.photo,
    spot: problem.value ? null : spot.value, zone: problem.value ? null : zone.value?.id ?? null, price: price.value,
  }
})
const SIDES: readonly { id: BuyMode; label: string; icon: 'bust' | 'gift' }[] = [{ id: 'me', label: 'For me', icon: 'bust' }, { id: 'gift', label: 'Gift', icon: 'gift' }]
const side = computed<BuyMode>(() => props.turning ?? (says.value.gift ? 'gift' : 'me'))

// ---- sizes that depend on the sheet, art pixels ----
const size = computed(() => {
  const phone = props.kind === 'phone', wide = props.kind === 'wide'
  const margin = phone ? 9 : 13, inner = props.w - 2 * margin, gap = 9
  // As tall as the name and the description beside it.
  const photo = Math.round((phone ? 96 : 174) / props.k)
  // What is written is one column: the name, the description, the signature and "Pay"; the photo and the seal stand to its right. Wide: the cell is a column of its own.
  const cell = wide ? Math.round(inner * 0.4) : inner
  const pad = phone ? inner : inner - photo - gap - (wide ? cell + 14 : 0)
  return { margin, photo, pad, cell, gap, ribbon: phone ? 32 : wide ? 28 : 25 }
})
const vars = computed(() => ({
  '--m': size.value.margin, '--pad': size.value.pad, '--photo': size.value.photo, '--cell': size.value.cell, '--gap': size.value.gap,
  minHeight: props.signed && props.tall && props.kind !== 'phone' ? `${props.tall}px` : undefined,
}))

// ---- who ----
const nameLeft = ref(false)
watch([mode, () => props.signed], () => { nameLeft.value = false })
const nameBad = computed(() => nameLeft.value && !!draft.value.name.trim() && !!nameError.value)
/** What is wrong with what has been filled in; what is still empty is the line under "Pay". */
const whoBad = computed(() => (nameBad.value ? `${nameError.value} in the name.` : noteError.value || (photoState.value === 'error' ? photoError.value : '')))

// ---- the cell ----
/** The rings can be picked here: the buyer came without a cell of their own. */
const free = computed(() => !props.signed && choice.value === 'open')
/** The cell can be chosen on the wall. Paid for, the button leaves its room behind: nothing on the sheet moves. */
const choosable = ref(false)
watch([choice, () => props.signed], ([c, s]) => { if (!s) choosable.value = c !== 'set' }, { immediate: true })
const rows = computed(() => ZONES.map((z) => {
  const now = pricing.value?.zones[z.id - 1]
  const on = says.value.zone === z.id
  const paid = props.signed && on ? props.signed.price : null
  const shut = now ? !now.open : z.wave > 1
  return {
    id: z.id,
    name: tierOf(z.id).name,
    color: tierOf(z.id).accent,
    shut,
    pick: free.value && !shut,
    price: paid !== null ? formatUsd(paid) : !now ? '…' : now.open ? formatUsd(now.priceCents) : `Wave ${z.wave}`,
    on,
  }
}))
const ringNote = ref('')
watch(spot, () => { ringNote.value = '' })
function pickRing(id: ZoneId) {
  if (!wallReady.value) ringNote.value = 'The wall is still loading — one moment.'
  else if (buy.pickRing(id)) emit('pen')
  else ringNote.value = `No free cells in the ${tierOf(id).name} right now.`
}
const cellBad = computed(() => (props.signed ? '' : ringNote.value || problem.value || ''))
/** What the cell is next to, when a frame or a community brought the buyer. */
const beside = computed<string>((last) => {
  const s = says.value.spot, c = community.value?.name ?? 'the community'
  if (props.signed || !s) return ''
  // Rolling up: as it was.
  if (!open.value) return last ?? ''
  if (joins.value !== null) {
    if (says.value.gift) return joinId.value ? `a gift doesn't join ${c}` : ''
    if (joins.value) return `you'll join ${c}`
    if (joinId.value) return `it doesn't touch ${c}`
  }
  const n = nearFrame.value
  return n && suggestions.value.some((q) => q.x === s.x && q.y === s.y) ? `next to ${n.name}` : ''
})

// ---- paying ----
const ready = computed(() => !gaps.value.length)
const checking = computed(() => photoState.value === 'checking')
/** What is still to be done; a photo on its way is not. */
const left = computed(() => gaps.value.filter((g) => !(g === 'photo' && checking.value)))
/** What went wrong with the last try. */
const payBad = computed(() => payError.value || (demoHeld.value ? "Demo: couldn't place the frame there." : ''))
const nameEl = ref<HTMLInputElement | null>(null)
const noteEl = ref<HTMLTextAreaElement | null>(null)
const photoEl = ref<HTMLInputElement | null>(null)
const cellEl = ref<HTMLElement | null>(null)
const padEl = ref<{ focus: () => void; $el: HTMLElement } | null>(null)
/** The part just asked for: it blinks. */
const led = ref<DeedGap | null>(null)
let ledTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(ledTimer))
/** To what is missing: in view, blinking, ready to be filled in (a phone's sheet runs there). */
async function lead(g: DeedGap) {
  const [box, field] = g === 'name' ? [nameEl.value, nameEl.value] : g === 'note' ? [noteEl.value, noteEl.value]
    : g === 'photo' ? [photoEl.value?.parentElement, photoEl.value] : g === 'spot' ? [cellEl.value, cellEl.value?.querySelector<HTMLElement>('button')]
      : [padEl.value?.$el, null]
  box?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'auto' : 'smooth' })
  if (field) field.focus({ preventScroll: true })
  else padEl.value?.focus()
  clearTimeout(ledTimer)
  led.value = null
  await nextTick()
  led.value = g
  ledTimer = setTimeout(() => { led.value = null }, 1100)
}

// What went wrong can make the sheet longer than the screen: it runs down to
// it, two frames later: the scroll measures the longer words first and cuts the
// sheet to them.
const doEl = ref<HTMLElement | null>(null)
const nextFrame = () => new Promise((r) => requestAnimationFrame(r))
watch(payBad, async (wrong) => {
  if (!wrong) return
  await nextFrame()
  await nextFrame()
  doEl.value?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'auto' : 'smooth' })
})

/** The middle of the seal's place: the scroll puts the wax there. */
const placeEl = ref<HTMLElement | null>(null)
defineExpose({
  place: () => placeEl.value,
  /** The sheet lies open: the pen waits in the empty name (not on a phone, whose keyboard would cover the deed). */
  begin() {
    if (draft.value.name || document.activeElement?.closest('.deed') || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    nameEl.value?.focus({ preventScroll: true })
  },
})
</script>

<template>
  <div class="deed" :class="[`deed--${kind}`, { 'deed--signed': signed }]" :style="vars" :inert="!!signed || undefined">
    <!-- For me or a gift: ribbons hanging from the rod. -->
    <div class="deed__sides" role="group" aria-label="Who the cell is for">
      <button
        v-for="s in SIDES"
        :key="s.id"
        type="button"
        class="deed__side"
        :class="{ 'deed__side--on': side === s.id }"
        :aria-pressed="side === s.id"
        @click="emit('side', s.id)"
      >
        <ArtCanvas
          :w="size.ribbon + RIBBON.shadow"
          :h="RIBBON.h + RIBBON.more + RIBBON.shadow"
          :of="`${size.ribbon}${side === s.id}`"
          :paint="(c) => paintRibbon(c, size.ribbon, side === s.id)"
        />
        <span class="deed__side-word" :style="{ width: `calc(${size.ribbon} * var(--p))` }"><BookIcon :icon="s.icon" />{{ s.label }}</span>
      </button>
    </div>

    <header class="deed__head">
      <h2 id="deed-title" class="deed__title">{{ says.gift ? 'Deed of Gift' : 'Deed of Immortality' }}</h2>
      <p v-if="asked?.cancelled && !signed" class="deed__notice" role="status">Payment cancelled — the cell is free again.</p>
    </header>

    <!-- Who: a name, a description, a photo. A gift: how it works. -->
    <section v-if="says.gift" class="deed__who deed__who--gift" aria-labelledby="deed-how">
      <div class="deed__how">
        <div class="deed__bar"><h3 id="deed-how" class="deed__label">How a gift works</h3></div>
        <ol>
          <li>You pay, and a sealed chest takes the cell.</li>
          <li>You get a link to send.</li>
          <li>They open it and add their photo and name.</li>
        </ol>
      </div>
      <span class="deed__pic deed__pic--gift"><GiftBox :art="size.photo" aria-hidden="true" /></span>
    </section>
    <section v-else class="deed__who" aria-label="About you">
      <div class="deed__name">
        <div class="deed__bar"><label for="deed-name" class="deed__label">Name</label></div>
        <p v-if="signed" class="deed__said deed__said--name">{{ says.name }}</p>
        <input
          v-else
          id="deed-name"
          ref="nameEl"
          v-model="draft.name"
          class="deed__field deed__field--name"
          :class="{ 'deed__field--bad': nameBad, 'deed__led': led === 'name' }"
          type="text"
          :maxlength="NAME_MAX"
          autocomplete="name"
          placeholder="Your name"
          :aria-invalid="nameBad || undefined"
          @blur="nameLeft = true"
        >
      </div>
      <div v-if="!signed || says.note.trim()" class="deed__note">
        <div class="deed__bar">
          <label for="deed-note" class="deed__label">Description<small v-if="!signed"> optional</small></label>
          <span v-if="!signed && draft.note" class="deed__small"><NumText :text="`${draft.note.length} / ${NOTE_MAX}`" /></span>
        </div>
        <p v-if="signed" class="deed__said">{{ says.note }}</p>
        <textarea
          v-else
          id="deed-note"
          ref="noteEl"
          v-model="draft.note"
          class="deed__field deed__field--note"
          :class="{ 'deed__field--bad': noteError, 'deed__led': led === 'note' }"
          rows="4"
          :maxlength="NOTE_MAX"
          placeholder="A few words to stay on the wall"
          :aria-invalid="!!noteError || undefined"
        />
      </div>
      <div class="deed__photo">
        <div class="deed__bar">
          <span class="deed__label">Photo</span>
          <label v-if="!signed && says.photo" for="deed-photo" class="deed__link">Change</label>
        </div>
        <span v-if="signed" class="deed__pic">
          <img v-if="says.photo" :src="says.photo" alt="">
          <span v-else class="deed__nobody" :style="{ background: signed.frame.color, color: signed.frame.ink }">{{ initialsOf(says.name) }}</span>
        </span>
        <template v-else>
          <input id="deed-photo" ref="photoEl" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" @change="onPhoto">
          <label for="deed-photo" class="deed__pic deed__pic--pick" :class="{ 'deed__pic--full': says.photo, 'deed__field--bad': photoState === 'error', 'deed__led': led === 'photo' }">
            <img v-if="says.photo" :src="says.photo" alt="Your photo, cropped to a square">
            <span v-else class="deed__add"><UiIcon icon="plus" />Add photo</span>
            <span v-if="checking" class="deed__checking" role="status">Checking…</span>
          </label>
        </template>
      </div>
      <p v-if="whoBad && !signed" class="deed__small deed__small--bad deed__oops" role="alert">{{ whoBad }}</p>
    </section>

    <!-- The cell: the rings with their prices, the one it is in lit. -->
    <section ref="cellEl" class="deed__cell" aria-labelledby="deed-cell">
      <div class="deed__bar">
        <h3 id="deed-cell" class="deed__label">The cell</h3>
        <span v-if="says.spot" class="deed__xy" role="status"><NumText :text="`(${says.spot.x}, ${says.spot.y})`" /><template v-if="beside">, {{ beside }}</template></span>
      </div>
      <ul class="deed__zones" :class="{ 'deed__led': led === 'spot' }" aria-label="Rings and prices">
        <li v-for="z in rows" :key="z.id">
          <component
            :is="z.pick ? 'button' : 'div'"
            :type="z.pick ? 'button' : undefined"
            class="deed__zone"
            :class="{ 'deed__zone--pick': z.pick, 'deed__zone--on': z.on, 'deed__zone--dim': !z.on && !z.pick }"
            :style="{ '--zone': z.color }"
            :aria-pressed="z.pick ? z.on : undefined"
            :aria-current="!z.pick && z.on ? 'true' : undefined"
            v-on="z.pick ? { click: () => pickRing(z.id) } : {}"
          >
            <span class="deed__zone-name">
              <BookIcon v-if="z.shut && !z.on" icon="lock" class="deed__lock" />
              <span v-else class="deed__box" aria-hidden="true"><svg v-if="z.on" viewBox="0 0 7 6" shape-rendering="crispEdges"><path d="M6 0h1v1h-1zM5 1h2v1h-2zM0 2h1v1h-1zM4 2h2v1h-2zM0 3h2v1h-2zM3 3h2v1h-2zM1 4h3v1h-3zM2 5h1v1h-1z" fill="currentColor" /></svg></span>
              {{ z.name }}
            </span>
            <b><NumText :text="z.price" /></b>
          </component>
        </li>
      </ul>
      <p v-if="cellBad" class="deed__small deed__small--bad deed__lost" role="alert"><NumText :text="cellBad" /></p>
      <button v-if="choosable" type="button" class="deed__chip deed__choose" :class="{ 'deed__choose--first': !says.spot }" @click="buy.fold()">
        {{ says.spot ? 'Choose another cell' : 'Choose a cell on the wall' }}
      </button>
    </section>

    <!-- The signature, and "Pay" under it. -->
    <section class="deed__sign" aria-labelledby="deed-sign">
      <SignaturePad ref="padEl" :model-value="signed ? signed.signature : signature" :w="size.pad" :fixed="!!signed" :led="led === 'signature'" @update:model-value="signature = $event" @pen="emit('pen')">
        <h3 id="deed-sign" class="deed__label">Signature</h3>
      </SignaturePad>
      <p v-if="signed" class="deed__sealed" :class="{ 'deed__sealed--on': sealed }" role="status">Sealed. Forever.</p>
      <div v-else ref="doEl" class="deed__do">
        <button type="button" class="deed__cta" :class="{ 'deed__cta--busy': busy }" :disabled="!ready || busy" aria-describedby="deed-left" @click="buy.pay()">
          <span><NumText :text="busy ? 'Reserving…' : price !== null ? `Pay ${formatUsd(price)}` : 'Pay'" /></span>
        </button>
        <p v-if="payBad" id="deed-left" class="deed__small deed__small--bad" role="alert">
          {{ payBad }}<template v-if="lost">{{ ' ' }}<button type="button" class="deed__link" @click="buy.fold()">Choose another cell</button></template>
        </p>
        <p v-else id="deed-left" class="deed__small">
          <template v-if="left.length">Still needed: <template v-for="(g, i) in left" :key="g"><template v-if="i">, </template><button type="button" class="deed__link" @click="lead(g)">{{ GAP_NAMES[g] }}</button></template></template>
          <template v-else-if="checking">Checking your photo…</template>
        </p>
        <a v-if="heldCheckout" :href="heldCheckout" class="deed__chip">Go to my held cell</a>
      </div>
    </section>

    <!-- The place of the seal, and how long the cell is held. -->
    <section class="deed__seal" aria-label="The seal">
      <div ref="placeEl" class="deed__place">
        <ArtCanvas :w="SEAL_ART.place" :h="SEAL_ART.place" :paint="paintSealPlace" />
      </div>
      <p class="deed__small deed__held">We hold the cell for <NumText text="15" /> minutes while you pay.</p>
    </section>
  </div>
</template>

<style scoped>
/* Measured in art pixels: --p is one of them in CSS px (canvas/scroll.ts), --m
   the sheet's margin, --pad the column that is written in, --photo the one next
   to it, --cell the rings', --gap the room between them, --t the size of the
   words. What is filled in or pressed is a slip of lighter paper with an ink
   edge; what people write is Inter. */
.deed {
  --ink: #2B1510;
  --soft: #55331F;
  --red: #8E1F1A;
  --edge: #6B4328;
  --slip: #F4E6CA;
  --t: max(15px, calc(4 * var(--p)));
  position: relative;
  display: grid;
  gap: calc(7 * var(--p)) calc(var(--gap) * var(--p));
  padding: calc(8 * var(--p)) calc(var(--m) * var(--p)) calc(13 * var(--p));
  font-family: 'Pixelify Sans', var(--font);
  /* Its "fi" reads as an "A". */
  font-variant-ligatures: none;
  font-size: var(--t);
  line-height: 1.4;
  color: var(--ink);
}
.deed--tall { grid-template: 'head head' auto 'who who' auto 'cell cell' auto 'sign seal' auto / calc(var(--pad) * var(--p)) minmax(0, 1fr); }
.deed--wide { grid-template: 'head head head' auto 'who who cell' auto 'sign seal seal' auto / calc(var(--pad) * var(--p)) minmax(0, 1fr) calc(var(--cell) * var(--p)); }
.deed--signed { align-content: start; }
.deed--signed .deed__choose { visibility: hidden; }
.deed--phone { --t: 15px; grid-template: 'head' auto 'who' auto 'cell' auto 'sign' auto 'seal' auto / minmax(0, 1fr); row-gap: 24px; }
.deed p, .deed ol, .deed ul { margin: 0; padding: 0; list-style: none; }
.deed ::selection { color: #FFF1D0; background: #8E1F1A; }

/* The ribbons: from under the rod, one in each corner. */
.deed__sides { position: absolute; inset: 0 calc(10 * var(--p)) auto; height: 0; display: flex; justify-content: space-between; }
.deed--phone .deed__sides { inset-inline: calc(8 * var(--p)); }
.deed__side { position: relative; flex: none; align-self: flex-start; padding: 0; border: 0; color: #C9BABE; background: none; cursor: pointer; transition: transform 0.16s steps(2, end); }
.deed__side--on { color: #FFFFFF; text-shadow: 0 2px 0 #8E1F1A; }
.deed__side:hover { color: #FFFFFF; }
.deed__side:not(.deed__side--on):hover { transform: translateY(var(--p)); }
.deed__side-word {
  position: absolute;
  left: 0;
  top: calc(7 * var(--p));
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: max(14px, calc(3.75 * var(--p)));
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.deed__side--on .deed__side-word { top: calc(8.5 * var(--p)); }
.deed__side-word svg { flex: none; width: max(14px, calc(4 * var(--p))); height: max(14px, calc(4 * var(--p))); }
.deed__side:focus-visible { outline: 2px solid #8E1F1A; outline-offset: 2px; }

.deed__head { grid-area: head; display: flex; flex-direction: column; align-items: center; gap: var(--p); min-height: calc(15 * var(--p)); text-align: center; }
.deed--phone .deed__head { padding-top: calc(17 * var(--p)); min-height: 0; }
.deed__title { margin: 0; font-family: 'Jacquard 12', var(--font); font-weight: 400; font-size: max(34px, calc(12 * var(--p))); line-height: 1.05; color: var(--red); }
.deed__notice { max-width: calc(100% - 62 * var(--p)); font-size: max(14px, calc(3.6 * var(--p))); color: var(--soft); }
.deed--phone .deed__notice { max-width: none; }

/* A label on the left, what else can be done with the field on the right. */
.deed__bar { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-height: 1.4em; margin-bottom: var(--p); }
.deed__label { margin: 0; font: inherit; font-weight: 600; font-size: 1.06em; color: var(--ink); }
.deed__label small { font-size: max(13px, 0.8em); font-weight: 400; color: var(--soft); }
.deed__small { font-size: max(13px, calc(3.5 * var(--p))); line-height: 1.35; color: var(--soft); }
.deed__small--bad { color: #A8130F; font-weight: 500; }
.deed__link { padding: 0; border: 0; font: inherit; font-size: max(13px, calc(3.5 * var(--p))); color: #7A1A16; text-decoration: underline; text-underline-offset: 3px; background: none; cursor: pointer; }
.deed__link:hover { color: #B3261E; }
.deed__link:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }
/* A finger needs more room than the word takes. */
.deed__link { position: relative; }
.deed__link::after { content: ''; position: absolute; inset: -6px -4px -12px; }

/* The part just asked for. */
.deed__led { animation: deed-led 0.9s steps(1, end); }
@keyframes deed-led {
  0%, 50% { outline: 4px solid #CF312A; outline-offset: 0; }
  25%, 75%, 100% { outline: 0 solid transparent; }
}

/* Who. */
.deed__who { grid-area: who; min-width: 0; display: grid; align-content: start; column-gap: calc(var(--gap) * var(--p)); row-gap: calc(2.5 * var(--p)); grid-template: 'name photo' auto 'note photo' 1fr / calc(var(--pad) * var(--p)) calc(var(--photo) * var(--p)); }
.deed--phone .deed__who { grid-template: 'photo name' auto 'note note' auto / calc(var(--photo) * var(--p)) minmax(0, 1fr); column-gap: 14px; row-gap: 12px; }
.deed__name { grid-area: name; min-width: 0; }
.deed__note { grid-area: note; min-width: 0; display: flex; flex-direction: column; }
.deed__photo { grid-area: photo; }
.deed__oops { grid-column: 1 / -1; }
.deed__field {
  display: block;
  width: 100%;
  box-sizing: border-box;
  border: 2px solid var(--edge);
  border-radius: 0;
  padding: 0 10px;
  font-family: var(--font);
  font-size: max(16px, var(--t));
  color: var(--ink);
  caret-color: var(--red);
  background: linear-gradient(180deg, #D9C096 0 2px, var(--slip) 2px);
  outline: none;
}
.deed__field::placeholder { font-weight: 400; color: #8A6340; opacity: 1; }
.deed__field:hover { border-color: var(--ink); }
/* The one being written in: brighter paper, a thicker line of ink. Red is only for what is wrong. */
.deed__field:focus { border-color: var(--ink); outline: 2px solid var(--ink); background: linear-gradient(180deg, #E6D3AE 0 2px, #FFF6E2 2px); }
.deed__field--bad, .deed__field--bad:hover, .deed__field--bad:focus { border-color: #B3140F; outline-color: #B3140F; }
.deed__field--name { height: max(38px, calc(10 * var(--p))); font-weight: 600; }
.deed--phone .deed__field--name { height: 44px; }
.deed__field--note { flex: 1 0 auto; height: calc(4 * 1.35em + 12px); padding-block: 4px; line-height: 1.35; resize: none; scrollbar-width: thin; scrollbar-color: #A0503A transparent; }
/* Paid for: the same words, now part of the sheet. */
.deed__said { padding: 7px 0 0; font-family: var(--font); font-size: max(16px, var(--t)); line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
.deed__said--name { padding-top: 5px; font-weight: 600; font-size: calc(max(16px, var(--t)) * 1.2); }

.deed__pic { position: relative; display: block; width: calc(var(--photo) * var(--p)); height: calc(var(--photo) * var(--p)); box-sizing: border-box; border: 2px solid var(--ink); overflow: hidden; background: var(--slip); }
.deed__pic > img, .deed__pic > svg { display: block; width: 100%; height: 100%; object-fit: cover; }
.deed__pic--pick { cursor: pointer; }
.deed__pic--pick:not(.deed__pic--full) { border: 2px dashed var(--edge); }
.deed__pic--pick:not(.deed__pic--full):hover { border-color: var(--ink); background: #FFF6E2; }
.deed__pic--pick.deed__field--bad { border: 2px solid #B3140F; }
#deed-photo:focus-visible + .deed__pic { outline: 2px solid var(--red); outline-offset: 2px; }
.deed__add { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-weight: 500; }
.deed__nobody { display: grid; place-items: center; width: 100%; height: 100%; font-family: var(--font); font-weight: 600; font-size: calc(14 * var(--p)); }
.deed__checking { position: absolute; inset: auto 0 0; padding: 4px 0 5px; font-size: max(13px, calc(3.5 * var(--p))); line-height: 1.1; text-align: center; color: #FFF1D0; background: rgba(43, 10, 9, 0.86); }

/* A gift: how it works, in three steps. */
.deed__who--gift { grid-template: 'how photo' auto / calc(var(--pad) * var(--p)) calc(var(--photo) * var(--p)); }
.deed--phone .deed__who--gift { grid-template: 'photo how' auto / calc(var(--photo) * var(--p)) minmax(0, 1fr); }
.deed__how { grid-area: how; }
.deed__how ol { counter-reset: step; display: grid; gap: calc(2.5 * var(--p)); padding-top: var(--p); }
.deed__how li { counter-increment: step; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: baseline; gap: 10px; }
.deed__how li::before { content: counter(step); font-family: var(--font); font-weight: 600; color: var(--red); }
.deed__pic--gift { grid-area: photo; }

/* The cell. */
.deed__cell { grid-area: cell; min-width: 0; }
.deed__zones { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: calc(2 * var(--p)); }
.deed--wide .deed__zones, .deed--phone .deed__zones { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.deed--phone .deed__zones { gap: 8px; }
.deed__zone {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  box-sizing: border-box;
  padding: 7px 8px 6px;
  border: 2px solid transparent;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: none;
}
.deed__zone-name { display: flex; align-items: center; gap: 7px; line-height: 18px; white-space: nowrap; }
.deed__zone b { padding-left: 25px; font-weight: 600; font-size: 1.12em; line-height: 1.25; }
.deed__box { flex: none; display: grid; place-items: center; width: 18px; height: 18px; box-sizing: border-box; border: 2px solid var(--ink); color: #FFFFFF; background: var(--zone); }
.deed__box svg { width: 14px; height: 12px; }
.deed__lock { flex: none; width: 12px; height: 12px; margin: 0 3px; }
.deed__zone--pick { border-color: var(--edge); background: linear-gradient(180deg, #FFF6E2 0 2px, var(--slip) 2px calc(100% - 4px), #C9A877 calc(100% - 4px)); cursor: pointer; }
.deed__zone--pick:hover { border-color: var(--ink); background: linear-gradient(180deg, #FFFFFF 0 2px, #FFF6E2 2px calc(100% - 4px), #D9BC8D calc(100% - 4px)); }
.deed__zone:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }
.deed__zone--dim { opacity: 0.62; }
.deed__zone--dim b { font-weight: 400; }
.deed__zone--on, .deed__zone--on:hover { border-color: var(--ink); background: color-mix(in srgb, var(--zone) 30%, #FFF3D9); }
.deed__cell .deed__bar { justify-content: flex-start; flex-wrap: wrap; }
.deed__xy { min-width: 0; color: var(--soft); }
.deed .deed__lost { margin-top: calc(1.5 * var(--p)); }

/* A slip of lighter paper that can be pressed. */
.deed__chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: max(32px, calc(9 * var(--p)));
  padding: 0 12px 3px;
  box-sizing: border-box;
  border: 2px solid var(--ink);
  font: inherit;
  color: var(--ink);
  text-decoration: none;
  white-space: nowrap;
  background: linear-gradient(180deg, #FFF6E2 0 2px, #F0DDB8 2px calc(100% - 4px), #B58B60 calc(100% - 4px));
  cursor: pointer;
}
.deed__chip:hover { background: linear-gradient(180deg, #FFFFFF 0 2px, #FBECCD 2px calc(100% - 4px), #C79F73 calc(100% - 4px)); }
.deed__chip:active { transform: translateY(1px); }
.deed__chip:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }
/* One place and one size with a cell and without: the sheet does not jump when it is chosen. */
.deed__choose { display: flex; width: 100%; margin-top: calc(2 * var(--p)); min-height: max(36px, calc(10 * var(--p))); }
.deed__choose--first { font-weight: 600; }
.deed--phone .deed__choose { min-height: 46px; margin-top: 8px; }

/* The signature and "Pay". */
.deed__sign { grid-area: sign; min-width: 0; display: flex; flex-direction: column; gap: calc(2.5 * var(--p)); }
.deed__do { display: flex; flex-direction: column; gap: calc(1.5 * var(--p)); }
.deed__do .deed__small { min-height: 1.35em; text-align: center; }
.deed__do .deed__chip { align-self: center; }
.deed__sealed { font-family: 'Jacquard 12', var(--font); font-size: max(30px, calc(10 * var(--p))); line-height: 1.1; color: var(--red); opacity: 0; }
.deed__sealed--on { opacity: 1; transition: opacity 0.3s steps(4, end); }

/* The place of the seal. */
.deed__seal { grid-area: seal; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: calc(2.5 * var(--p)); text-align: center; }
.deed__place { flex: none; }
.deed__held { max-width: 24ch; text-wrap: balance; }
/* Paid for: its room stays, the wax is wider than the circle. */
.deed--signed .deed__held { visibility: hidden; }

/* The site's red button; plain parchment until the deed is complete. */
.deed__cta {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: max(46px, calc(12 * var(--p)));
  padding: 0 12px 2px;
  border: 2px solid #07050A;
  font: inherit;
  font-size: max(18px, calc(4.8 * var(--p)));
  font-weight: 600;
  color: #FFFFFF;
  text-shadow: 0 2px 0 #8E1F1A;
  background: linear-gradient(180deg, #E8564A 0 4px, #CF312A 4px calc(100% - 6px), #8E1F1A calc(100% - 6px));
  cursor: pointer;
}
.deed__cta:enabled { animation: deed-lit 0.5s steps(5, end); }
/* Nothing is missing any more: it lights up. */
@keyframes deed-lit {
  0% { transform: translateY(0); filter: brightness(1.9); }
  40% { transform: translateY(-4px); filter: brightness(1.3); }
  100% { transform: translateY(0); filter: none; }
}
.deed__cta:hover { background: linear-gradient(180deg, #F06A5C 0 4px, #E0453A 4px calc(100% - 6px), #9E261E calc(100% - 6px)); }
.deed__cta:active { transform: translateY(2px); }
.deed__cta:disabled { border-color: #8A6340; color: #7A5638; text-shadow: none; background: #C9A67B; transform: none; cursor: not-allowed; }
.deed__cta--busy:disabled { border-color: #07050A; color: #FFD9CF; background: #A3271F; cursor: progress; }
.deed__cta:focus-visible { outline: 2px solid #07050A; outline-offset: 2px; }
.deed--phone .deed__cta { min-height: 52px; }

/* Effects off. The whole selector goes inside :global(): what follows it is dropped. */
:global(.rm-calm .deed__side), :global(.rm-calm .deed__sealed--on) { transition: none; }
:global(.rm-calm .deed__led) { animation: none; outline: 4px solid #CF312A; }
:global(.rm-calm .deed__cta:enabled) { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .deed__side, .deed__sealed--on { transition: none; }
  .deed__cta:enabled { animation: none; }
  .deed__led { animation: none; outline: 4px solid #CF312A; }
}
</style>
