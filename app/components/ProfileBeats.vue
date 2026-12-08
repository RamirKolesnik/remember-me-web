<script setup lang="ts">
// A profile's heartbeat line: a spike per frame (gold for Founders and lucky
// numbers), a fainter dashed one per gift given, and a live dot at "now".
// A frame's label flies to it on the wall.
import type { WallFrame } from '~/composables/useWall'
import { ecgPaths, type Beat } from '~/shared/pulse'
import { isFounder, luckyKind } from '~/shared/wall'

const props = defineProps<{ beats: Beat<WallFrame>[]; title: string }>()

const paths = computed(() => ecgPaths(props.beats))
// Labels sit over the spikes: the same 16 px inset as the line, in a 1000-wide box.
const left = (b: Beat) => `${(16 + b.at * 968) / 10}%`
const day = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const num = (f: WallFrame) => f.number ? `#${f.number.toLocaleString('en-US')}` : ''
const mark = (f: WallFrame) => isFounder(f.number) ? '★ ' : luckyKind(f.number) ? '✦ ' : ''
const first = computed(() => props.beats[0]?.t ?? null)
</script>

<template>
  <section class="beats" :aria-label="title">
    <div class="beats__head">
      <h2>{{ title }}</h2>
      <span class="beats__hint">Tap a beat to fly to it</span>
    </div>
    <div class="beats__scroll">
      <div class="beats__box">
        <svg class="beats__line" viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true">
          <path class="beats__path" :d="paths.line" />
          <path v-if="paths.gold" class="beats__gold" :d="paths.gold" />
          <path v-if="paths.gifts" class="beats__gift" :d="paths.gifts" />
        </svg>
        <span class="beats__now" aria-hidden="true" />
        <template v-for="(b, i) in beats" :key="i">
          <NuxtLink
            v-if="b.kind === 'frame' && b.frame?.number"
            class="beat"
            :class="{ 'beat--gold': b.gold, 'beat--low': b.row === 1 }"
            :style="{ left: left(b) }"
            :to="`/?n=${b.frame.number}`"
            :aria-label="`Fly to Heartbeat ${num(b.frame)}`"
          >
            <b>{{ mark(b.frame) }}{{ num(b.frame) }}</b>
            <span>{{ day(b.t) }}</span>
          </NuxtLink>
          <span v-else-if="b.kind === 'gift'" class="beat beat--gift" :class="{ 'beat--low': b.row === 1 }" :style="{ left: left(b) }">
            <b>{{ b.count === 1 ? 'Gift given' : `${b.count} gifts given` }}</b>
            <span>{{ day(b.t) }}</span>
          </span>
        </template>
      </div>
    </div>
    <div class="beats__axis">
      <span>{{ first ? day(first) : '' }}</span>
      <span>now</span>
    </div>
  </section>
</template>

<style scoped>
.beats {
  position: relative;
  padding: 20px 24px 20px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background-color: #120A0D;
  background-image:
    linear-gradient(rgba(229, 69, 58, 0.07) 1px, transparent 1px),
    linear-gradient(90deg, rgba(229, 69, 58, 0.07) 1px, transparent 1px);
  background-size: 24px 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.beats__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; }
h2 { margin: 0; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 19px; }
.beats__hint { font-size: 13px; color: var(--muted); }
.beats__scroll { overflow-x: auto; margin: 0 -8px; padding: 0 8px; }
.beats__box { position: relative; height: 290px; min-width: 620px; }
.beats__line { position: absolute; left: 0; top: 80px; width: 100%; height: 150px; overflow: visible; animation: beats-draw 1.8s ease-out both; }
.beats__line path { fill: none; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.beats__path {
  stroke: var(--heart);
  stroke-width: 2.5;
  filter: drop-shadow(0 0 6px rgba(229, 69, 58, 0.7));
}
.beats__gold { stroke: var(--amber-ink); stroke-width: 3; filter: drop-shadow(0 0 8px rgba(255, 210, 122, 0.8)); animation: beats-in 0.6s 1.2s both; }
.beats__gift { stroke: var(--accent-ink); stroke-width: 2; stroke-dasharray: 4 3; animation: beats-in 0.6s 1.2s both; }
/* The line is drawn left to right, like a monitor's trace. */
@keyframes beats-draw { from { clip-path: inset(-40px 100% -40px 0); } to { clip-path: inset(-40px 0 -40px 0); } }
@keyframes beats-in { from { opacity: 0; } to { opacity: 1; } }
.beats__now {
  position: absolute;
  left: calc(98.4% - 5px);
  top: calc(80px + 150px * 100 / 160 - 5px);
  width: 10px;
  height: 10px;
  border-radius: 0;
  background: var(--heart);
  box-shadow: 0 0 0 6px var(--heart-soft), 0 0 16px var(--heart);
  animation: beats-pulse 1.6s ease-in-out infinite;
}
@keyframes beats-pulse { 50% { box-shadow: 0 0 0 10px transparent, 0 0 22px var(--heart); } }
.beat {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 5px 9px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: color-mix(in srgb, var(--heart) 40%, transparent);
  background: var(--accent-soft);
  color: var(--accent-ink);
  text-decoration: none;
  white-space: nowrap;
  transition: background 0.15s;
}
.beat:hover { background: color-mix(in srgb, var(--heart) 26%, transparent); color: var(--accent-ink); }
.beat:focus-visible { box-shadow: 0 0 0 3px var(--ground), 0 0 0 5px var(--accent-ink); }
.beat b { font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 15px; }
.beat span { font-size: 11px; color: var(--ink-2); }
.beat--low { top: 44px; }
.beat--gold { border-color: color-mix(in srgb, var(--amber-ink) 45%, transparent); background: var(--amber-soft); color: var(--amber-ink); }
.beat--gold:hover { background: color-mix(in srgb, var(--amber) 26%, transparent); color: var(--amber-ink); }
.beat--gift { top: 206px; border-style: dashed; border-color: color-mix(in srgb, var(--accent-ink) 45%, transparent); background: none; }
.beat--gift.beat--low { top: 248px; }
.beat--gift b { font-family: var(--font); font-size: 12px; }
.beats__axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
@media (prefers-reduced-motion: reduce) {
  .beats__line, .beats__gold, .beats__gift, .beats__now { animation: none; }
}
:global(.rm-calm) .beats__now { animation: none; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.beats) { position: relative; }
.beats { isolation: isolate; }
.beats::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
:where(.beat) { position: relative; }
.beat { isolation: isolate; }
.beat::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
