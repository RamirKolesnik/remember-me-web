<script setup lang="ts">
// The heart's sound (a speaker) and one settings button (zones, effects) by the screen edge. Zoom is the wheel,
// pinch or keyboard; the way back to the heart is the logo (09.12.2026: the
// zoom, heart and minimap buttons were removed).
const props = defineProps<{ mobile: boolean; zones: boolean; effects: boolean; sound: boolean }>()
const emit = defineEmits<{ zones: []; effects: []; sound: [] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
function onDoc(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
onMounted(() => {
  document.addEventListener('pointerdown', onDoc)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDoc)
  document.removeEventListener('keydown', onKey)
})
const rows = computed(() => [
  { id: 'zones' as const, label: 'Zones', hint: 'Colour the rings by price', on: props.zones },
  { id: 'effects' as const, label: 'Effects', hint: 'Heartbeat, glow, pulses', on: props.effects },
])
function flip(id: 'zones' | 'effects') {
  if (id === 'zones') emit('zones')
  else emit('effects')
}
</script>

<template>
  <div ref="root" class="ctl">
    <div class="surface toolbar toolbar--col">
      <button
        type="button"
        class="icon-btn"
        :aria-pressed="sound"
        :aria-label="sound ? 'Mute the heart' : 'Hear the heart'"
        :title="sound ? 'Mute the heart' : 'Hear the heart beat'"
        @click="emit('sound')"
      ><UiIcon :icon="sound ? 'sound-on' : 'sound-off'" /></button>
      <button
        type="button"
        class="icon-btn"
        aria-label="Wall settings"
        title="Zones, effects"
        :aria-expanded="open"
        :aria-pressed="open"
        @click="open = !open"
      ><UiIcon icon="gear" /></button>
    </div>
    <div v-if="open" class="ctl__menu surface" role="group" aria-label="Wall settings">
      <button
        v-for="r in rows"
        :key="r.id"
        type="button"
        role="switch"
        class="ctl__row"
        :class="`ctl__row--${r.id}`"
        :aria-checked="r.on"
        @click="flip(r.id)"
      >
        <span class="ctl__text"><span>{{ r.label }}</span><small>{{ r.hint }}</small></span>
        <span class="ctl__track" aria-hidden="true"><span class="ctl__thumb" /></span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.ctl { position: relative; }
.ctl__menu {
  position: absolute;
  right: calc(100% + var(--s-2));
  bottom: 0;
  width: 240px;
  padding: var(--s-1);
  display: flex;
  flex-direction: column;
}
.ctl__row {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  min-height: var(--tap);
  padding: var(--s-2) var(--s-3);
  border: 0;
  clip-path: var(--px-soft);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.ctl__row:hover { background: var(--line-soft); }
.ctl__text { flex: 1; display: flex; flex-direction: column; gap: 1px; font-size: var(--fs-base); }
.ctl__text small { font-size: var(--fs-sm); color: var(--muted); }
.ctl__track {
  position: relative;
  flex: none;
  width: 32px;
  height: 18px;
  clip-path: var(--px-small);
  background: #4A3A41;
  transition: background var(--dur);
}
.ctl__thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  background: #fff;
  transition: transform var(--dur);
}
/* Both switches share one gradient in the colours of an active widget button. */
.ctl__row[aria-checked='true'] .ctl__track { background: linear-gradient(90deg, var(--accent), var(--accent-ink)); }
.ctl__row[aria-checked='true'] .ctl__thumb { transform: translateX(14px); }
@media (prefers-reduced-motion: reduce) {
  .ctl__track, .ctl__thumb { transition: none; }
}
</style>
