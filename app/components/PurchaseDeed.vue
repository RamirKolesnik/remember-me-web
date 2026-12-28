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
  nearFrame, joinId, community, joins, neighbour, settle, settleName, gaps, busy, payError, heldCheckout, demoHeld, wallReady,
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

/** "Settle with": whom, and whether it is ticked. Paid for, it stays as it was: nothing on the sheet moves. */
const settling = computed<{ name: string; community: boolean; on: boolean } | null>((last) => {
  if (props.signed) return last ?? null
  return neighbour.value ? { name: settleName.value, community: !!neighbour.value.community, on: settle.value } : null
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
      <!-- Somebody is right beside it: their group is joined only if this is ticked. -->
      <label v-if="settling" class="deed__settle" :class="{ 'deed__settle--not': signed && !settling.on }">
        <input :checked="settling.on" type="checkbox" class="sr-only" @change="settle = ($event.target as HTMLInputElement).checked">
        <span class="deed__box" aria-hidden="true"><svg v-if="settling.on" viewBox="0 0 7 6" shape-rendering="crispEdges"><path d="M6 0h1v1h-1zM5 1h2v1h-2zM0 2h1v1h-1zM4 2h2v1h-2zM0 3h2v1h-2zM3 3h2v1h-2zM1 4h3v1h-3zM2 5h1v1h-1z" fill="currentColor" /></svg></span>
        <span class="deed__settle-word">{{ signed ? 'Settled with' : 'Settle with' }} <b>{{ settling.name }}</b><small v-if="!signed">{{ settling.community ? 'you join their community' : 'you count as one of their group' }}</small></span>
      </label>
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

<style scoped src="../assets/deed.css"></style>
