<script setup lang="ts">
// A profile's frames on a map of the wall around the heart, joined in the
// order they were bought, like a constellation. "Fly through all" plays the
// flight from the heart to each of them in turn (/?tour=…).
import type { WallFrame } from '~/composables/useWall'
import { constellationOf } from '~/shared/pulse'
import { tierOf } from '~/shared/tiers'
import { zoneOfFrame, type ZoneId } from '~/shared/wall'

const props = defineProps<{ frames: WallFrame[]; title: string }>()

const view = computed(() => constellationOf(props.frames))
const zoneNames = computed(() => {
  const ids = [...new Set(props.frames.map((f) => zoneOfFrame(f.x, f.y, f.size).id))].sort()
  return ids.map((id) => tierOf(id).name).join(' and ')
})
const line = computed(() => view.value.points.map((p, i) => `${i ? 'L' : 'M'}${p.left},${p.top}`).join(' '))
const numbered = computed(() => props.frames.filter((f) => f.number))
const tour = computed(() => ({ path: '/', query: { tour: numbered.value.map((f) => f.number).join(',') } }))
const num = (f: WallFrame) => f.number ? `#${f.number.toLocaleString('en-US')}` : ''
const zoneStyle = (z: { id: number; left: number; top: number; width: number; height: number }) => {
  const t = tierOf(z.id as ZoneId)
  return {
    left: `${z.left}%`, top: `${z.top}%`, width: `${z.width}%`, height: `${z.height}%`,
    background: t.tint, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${t.accent} 40%, transparent)`,
  }
}
</script>

<template>
  <section class="sky" :aria-label="title">
    <div class="sky__head">
      <div>
        <h2>{{ title }}</h2>
        <span class="sky__sub">{{ frames.length }} {{ frames.length === 1 ? 'frame' : 'frames' }}<template v-if="zoneNames"> · {{ zoneNames }}</template></span>
      </div>
      <NuxtLink v-if="numbered.length > 1" :to="tour" class="sky__tour">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19l5-6 4 3 5-9" /><circle cx="5" cy="19" r="1.5" /><circle cx="19" cy="7" r="1.5" /></svg>
        Fly through all {{ numbered.length }}
      </NuxtLink>
    </div>
    <div class="sky__map">
      <span v-for="z in view.zones" :key="z.id" class="sky__zone" :style="zoneStyle(z)" aria-hidden="true" />
      <span class="sky__heart" :style="{ left: `${view.heart.left}%`, top: `${view.heart.top}%`, width: `${view.heart.width}%`, height: `${view.heart.height}%` }" aria-hidden="true" />
      <svg class="sky__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path :d="line" />
      </svg>
      <template v-for="(p, i) in view.points" :key="p.id">
        <NuxtLink
          v-if="frames[i]?.number"
          class="star"
          :class="{ 'star--west': p.left > 70 }"
          :style="{ left: `${p.left}%`, top: `${p.top}%` }"
          :to="`/?n=${frames[i]!.number}`"
          :aria-label="`Fly to Heartbeat ${num(frames[i]!)}`"
        >
          <span class="star__dot" aria-hidden="true" />
          <span class="star__label">{{ num(frames[i]!) }}</span>
        </NuxtLink>
      </template>
    </div>
  </section>
</template>

<style scoped>
.sky {
  padding: 20px;
  border-radius: 0; clip-path: var(--px-soft);
  border: 0; --ring: var(--line);
  background: var(--paper);
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sky__head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
h2 { margin: 0 0 2px; font-family: var(--font-pixel); font-weight: 800; letter-spacing: 0.01em; font-size: 19px; }
.sky__sub { font-size: 13px; color: var(--muted); }
.sky__tour {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 0;
  border: 0; box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--amber-ink) 35%, transparent);
  background: var(--amber-soft);
  color: var(--amber-ink);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}
.sky__tour:hover { color: var(--amber-ink); background: color-mix(in srgb, var(--amber) 22%, transparent); }
.sky__map {
  position: relative;
  width: 100%;
  max-width: 420px;
  aspect-ratio: 1 / 1;
  align-self: center;
  border-radius: 0; clip-path: var(--px-soft);
  overflow: hidden;
  background: #1E1519;
}
.sky__zone { position: absolute; }
.sky__heart {
  position: absolute;
  min-width: 6px;
  min-height: 6px;
  border-radius: 0;
  background: var(--heart);
  box-shadow: 0 0 18px 6px rgba(229, 69, 58, 0.55);
}
.sky__lines { position: absolute; inset: 0; width: 100%; height: 100%; }
.sky__lines path {
  fill: none;
  stroke: var(--amber-ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  opacity: 0.85;
  filter: drop-shadow(0 0 4px rgba(255, 210, 122, 0.9));
}
.star {
  position: absolute;
  width: 32px;
  height: 32px;
  margin: -16px 0 0 -16px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0;
  text-decoration: none;
}
.star:focus-visible { outline: 2px solid var(--amber-ink); }
.star--west .star__label { left: auto; right: 26px; }
.star__dot {
  width: 12px;
  height: 12px;
  border-radius: 0;
  background: var(--amber-ink);
  box-shadow: 0 0 0 6px rgba(255, 210, 122, 0.18), 0 0 12px var(--amber-ink);
}
.star:hover .star--west .star__label { left: auto; right: 26px; }
.star__dot { transform: scale(1.3); }
.star__label {
  position: absolute;
  left: 26px;
  top: 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.sky) { position: relative; }
.sky { isolation: isolate; }
.sky::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
