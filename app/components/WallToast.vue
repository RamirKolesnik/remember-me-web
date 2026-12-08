<script setup lang="ts">
import type { WallFrame } from '~/composables/useWall'
import { zoneOfFrame } from '~/shared/wall'
import { tierOf } from '~/shared/tiers'

// "Aziz just became Heartbeat #1,051": a new frame on the wall, for a few
// seconds. Replaces the always-open feed; the feed itself is in the panel (Live).
defineProps<{ frame: WallFrame }>()
const emit = defineEmits<{ open: []; close: [] }>()
const fmt = (n: number) => n.toLocaleString('en-US')
</script>

<template>
  <div class="toast surface" role="status">
    <button type="button" class="toast__main" @click="emit('open')">
      <span class="toast__pic" :style="{ background: frame.color, color: frame.ink }" aria-hidden="true">
        <GiftBox v-if="frame.gift === 'wrapped'" class="toast__gift" />
        <img v-else-if="frame.photoUrl" :src="frame.photoUrl" alt="">
        <template v-else>{{ frame.initials }}</template>
      </span>
      <span class="toast__text">
        <span class="toast__line">
          <b>{{ frame.gift === 'wrapped' ? 'A gift' : frame.name }}</b>
          <span v-if="frame.country" class="fi toast__flag" :class="`fi-${frame.country.toLowerCase()}`" aria-hidden="true" />
          <span class="toast__num num">#{{ fmt(frame.number ?? 0) }}</span>
        </span>
        <span class="toast__muted toast__sub">{{ tierOf(zoneOfFrame(frame.x, frame.y, frame.size).id).name }} · just immortalized</span>
      </span>
      <span class="toast__go">See →</span>
    </button>
    <button type="button" class="icon-btn toast__close" aria-label="Dismiss" @click="emit('close')">
      <UiIcon icon="close" :size="12" />
    </button>
  </div>
</template>

<style scoped>
.toast { display: flex; align-items: center; gap: 2px; padding: 0 2px 0 0; max-width: 440px; }
.toast__main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--s-3);
  padding: var(--s-2) var(--s-2) var(--s-2) var(--s-2);
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.toast__pic {
  width: 36px;
  height: 36px;
  flex: none;
  clip-path: var(--px-small);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 14px;
}
.toast__pic img, .toast__gift { width: 100%; height: 100%; object-fit: cover; display: block; }
.toast__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.toast__line { display: flex; align-items: center; gap: 6px; font-size: var(--fs-md); white-space: nowrap; overflow: hidden; }
.toast__line b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
.toast__flag { width: 18px; height: 13px; flex: none; }
.toast__muted { color: var(--muted); }
.toast__num { font-size: 16px; color: var(--amber-ink); }
.toast__sub { font-size: var(--fs-sm); }
.toast__go { flex: none; font-size: var(--fs-md); color: var(--accent-ink); }
.toast__close { width: 36px; height: 36px; color: var(--muted); }
</style>
