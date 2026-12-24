<script setup lang="ts">
import { formatUsd, WALL_SIZE, zoneOfCell, zonePrice } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'
import { buyLink } from '~/shared/buy'
import { nextStepText, unlockText } from '~/shared/news'
import { HEART_PLAIN, spritePaths } from '~/canvas/folio'
import { paintEmptySlot, signSpot, SPOT_PHOTO, SPOT_SIGNS, spotKind, type SpotKind } from '~/canvas/frameCard'

// A free cell's card, 25.12.2026: "the empty charter", the owner's pick of
// three demos. The charter's folio as a frame's card (CardFolio), its pewter
// frame still empty: the wall's dark ground set back in it and a sign, a dim
// heart waiting (it flickers now and then), an hourglass while someone pays
// for the cell, a lock on a ring not on sale yet. Under it what the card says
// in red ink, one grey line (zone and cell), the price and its next step, the
// book's red button and a dark chip to gift the spot. On the wall the cell
// has the pewter rim of a selected frame.
const props = defineProps<{
  cell: { x: number; y: number }
  mobile: boolean
}>()
const emit = defineEmits<{
  close: []
  /** A phone: the sheet covers the screen from here down (CSS px). */
  sheet: [top: number]
}>()

const { pricing } = usePricing()
const { isFree } = useWall()

const zone = computed(() => zoneOfCell(props.cell.x, props.cell.y))
const tier = computed(() => tierOf(zone.value.id))
const now = computed(() => (pricing.value ? zonePrice(pricing.value, zone.value.id) : null))
const open = computed(() => now.value?.open ?? zone.value.wave === 1)
// Free on the wall, but someone may be paying for it right now.
const held = computed(() => !isFree(props.cell.x, props.cell.y, 1))
const kind = computed(() => spotKind(open.value, held.value))
const at = computed(() => ({ x: props.cell.x, y: props.cell.y }))
// Another cell: the folio scrolls back up and, on a phone, brings its cell above the sheet.
const id = computed(() => props.cell.y * WALL_SIZE + props.cell.x)

const TITLE: Record<SpotKind, string> = { free: 'A free spot', held: 'On hold right now', closed: 'Not on sale yet' }
const caption = computed(() => `${tier.value.name} · Cell (${props.cell.x}, ${props.cell.y})`)
// Not to be had now: why, and until when.
const say = computed(() => {
  if (kind.value === 'held') return "Someone is paying for this spot. If they don't finish in 15 minutes, it's free again."
  const opens = pricing.value ? unlockText(pricing.value, zone.value.wave) : ''
  return opens ? `This ring isn't on sale yet. ${opens}.` : "This ring isn't on sale yet."
})

const heart = spritePaths(HEART_PLAIN, { '#': '#FFFFFF' })
const signs = Object.fromEntries(
  (Object.keys(SPOT_SIGNS) as SpotKind[]).map((k) => [k, spritePaths(SPOT_SIGNS[k].rows, SPOT_SIGNS[k].colors)]),
) as Record<SpotKind, ReturnType<typeof spritePaths>>

/** The sign in the middle of the empty frame, placed in art pixels (--p is one, in CSS px). */
function signView(art: number) {
  const s = signSpot(art, SPOT_SIGNS[kind.value])
  const p = (n: number) => `calc(${n} * var(--p))`
  return { box: `0 0 ${s.w} ${s.h}`, style: { left: p(s.x), top: p(s.y), width: p(s.w), height: p(s.h) } }
}

// The ground under the empty frame: painted again when the frame's size or what the card says changes.
let ground: { el: HTMLCanvasElement; key: string } | null = null
function setGround(el: unknown, art: number) {
  const c = (el as HTMLCanvasElement | null) ?? null
  const key = `${art}:${kind.value}`
  if (!c || (ground?.el === c && ground.key === key)) return
  ground = { el: c, key }
  const k = kind.value
  nextTick(() => {
    const ctx = c.getContext('2d')
    if (ctx) paintEmptySlot(ctx, art, k)
  })
}
</script>

<template>
  <CardFolio
    :id="id"
    :mobile="mobile"
    :label="TITLE[kind]"
    :photo="SPOT_PHOTO"
    @close="emit('close')"
    @sheet="emit('sheet', $event)"
  >
    <template #picture="{ art, style }">
      <span class="fc__photo sc__slot" :style="style">
        <canvas :ref="(el) => setGround(el, art)" class="sc__ground" :width="art" :height="art" aria-hidden="true" />
        <svg
          class="sc__sign"
          :class="{ 'sc__sign--wait': kind === 'free' }"
          :viewBox="signView(art).box"
          :style="signView(art).style"
          shape-rendering="crispEdges"
          aria-hidden="true"
          focusable="false"
        >
          <path v-for="p in signs[kind]" :key="p.fill" :d="p.d" :fill="p.fill" />
        </svg>
      </span>
    </template>
    <h2 class="sc__title">{{ TITLE[kind] }}</h2>
    <p class="sc__cap"><i class="sc__dot" :style="{ background: tier.accent }" /><span><NumText :text="caption" /></span></p>
    <svg class="fc__rule" width="84" height="10" viewBox="0 0 42 5" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
      <path d="M0 2h17v1H0zM25 2h17v1H25zM20 0h2v1h1v1h1v1h-1v1h-1v1h-2V4h-1V3h-1V2h1V1h1z" fill="#6B262C" />
    </svg>

    <template v-if="kind === 'free'">
      <template v-if="now">
        <p class="sc__price">{{ formatUsd(now.priceCents) }}</p>
        <p class="sc__next"><NumText :text="nextStepText(now)" /></p>
      </template>
      <div class="fc__acts sc__acts">
        <NuxtLink :to="buyLink({ at })" class="fc__cta">
          <svg width="21" height="21" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path v-for="p in heart" :key="p.fill" :d="p.d" :fill="p.fill" /></svg>
          Claim this spot
        </NuxtLink>
        <NuxtLink :to="buyLink({ at, gift: true })" class="sc__gift">
          <UiIcon icon="gift" />
          Gift this spot
        </NuxtLink>
      </div>
    </template>
    <p v-else class="sc__say"><NumText :text="say" /></p>
  </CardFolio>
</template>

<style scoped src="../assets/charter.css"></style>

<style scoped>
/* The empty frame: the ground set back under the rails, the sign in the middle. */
.sc__slot { overflow: hidden; }
.sc__ground { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
.sc__sign { position: absolute; display: block; }
/* A dim heart waiting: now and then it catches the light, as if the wall's beat reached it. */
.sc__sign--wait { animation: sc-wait 10s linear infinite; }
@keyframes sc-wait {
  0%, 7%, 100% { filter: none; }
  1.5% { filter: brightness(1.9); }
  3.5% { filter: brightness(1.35); }
}

/* What the card says: our own words, in the book's heading face, red ink. */
.sc__title { margin: 12px 0 0; font: 400 36px/1 'Jacquard 12', var(--font); color: #EE6A55; }
.fc--phone .sc__title { font-size: 34px; }
.sc__cap { margin: 8px 0 0; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 14px; line-height: 18px; color: #B3A3A7; }
.sc__cap :deep(.num) { font-weight: 500; font-size: 13px; }
.sc__dot { flex: none; display: block; width: 12px; height: 12px; border: 2px solid #07050A; }

/* The price, in Inter as every number on the folio, and its next step. */
.sc__price { margin: 0; font: 600 32px/1.1 var(--font); letter-spacing: -0.01em; color: #EDE3E5; }
.sc__next { margin: 4px 0 0; font-size: 13px; line-height: 17px; color: #B3A3A7; }
.sc__next :deep(.num) { font-weight: 500; font-size: 12px; color: #EDE3E5; }
.sc__say { margin: 0; font: 400 15px/1.45 'Pixelify Sans', var(--font); color: #C9B9BE; }
.sc__say :deep(.num) { font-weight: 500; font-size: 14px; color: #EDE3E5; }

/* The book's red button, the dark chip to gift the spot under it. */
.sc__acts { flex-direction: column; }
.sc__acts .fc__cta { flex: none; text-decoration: none; }
.sc__gift {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  padding: 0 14px 0 12px;
  border: 2px solid #07050A;
  background: linear-gradient(180deg, #4A333B 0 2px, #2C1D24 2px calc(100% - 4px), #170E12 calc(100% - 4px));
  font: 500 15px/20px 'Pixelify Sans', var(--font);
  color: #EDE3E5;
  text-decoration: none;
  white-space: nowrap;
}
.sc__gift svg { flex: none; color: #FFD27A; }
.sc__gift:hover { color: #FFFFFF; background: linear-gradient(180deg, #5A3F48 0 2px, #3A2830 2px calc(100% - 4px), #1F1419 calc(100% - 4px)); }
.sc__gift:active { transform: translateY(1px); }
.sc__gift:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }

/* Effects off or less motion asked for: the heart stays dim. */
:global(.rm-calm) .sc__sign--wait { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .sc__sign--wait { animation: none; }
}
</style>
