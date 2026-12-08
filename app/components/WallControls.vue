<script setup lang="ts">
// Zoom, "Back to the heart" and one settings button (zones, effects, map)
// in a column by the screen edge. Phones pinch to zoom: only the heart and
// the settings show there.
const props = defineProps<{ mobile: boolean; zones: boolean; effects: boolean; map: boolean }>()
const emit = defineEmits<{ zoom: [factor: number]; heart: []; zones: []; effects: []; map: [] }>()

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
  { id: 'map' as const, label: 'Map', hint: 'Keep the minimap open', on: props.map },
])
function flip(id: 'zones' | 'effects' | 'map') {
  if (id === 'zones') emit('zones')
  else if (id === 'effects') emit('effects')
  else emit('map')
}
</script>

<template>
  <div ref="root" class="ctl">
    <div class="surface toolbar toolbar--col">
      <template v-if="!mobile">
        <button type="button" class="icon-btn" aria-label="Zoom in" title="Zoom in" @click="emit('zoom', 1.5)"><UiIcon icon="plus" :size="18" /></button>
        <button type="button" class="icon-btn" aria-label="Zoom out" title="Zoom out" @click="emit('zoom', 1 / 1.5)"><UiIcon icon="minus" :size="18" /></button>
      </template>
      <button type="button" class="icon-btn ctl__heart" aria-label="Back to the heart" title="Back to the heart" @click="emit('heart')"><UiIcon icon="heart" :size="18" /></button>
      <span v-if="!mobile" class="toolbar__sep" aria-hidden="true" />
      <button
        type="button"
        class="icon-btn"
        aria-label="Wall settings"
        title="Zones, effects, map"
        :aria-expanded="open"
        :aria-pressed="open"
        @click="open = !open"
      ><UiIcon icon="layers" :size="18" /></button>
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
.ctl__heart { color: var(--heart); }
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
  border-radius: var(--r-md);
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
  width: 30px;
  height: 18px;
  border-radius: var(--r-pill);
  background: var(--line-strong);
  transition: background var(--dur);
}
.ctl__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  transition: transform var(--dur);
}
.ctl__row[aria-checked='true'] .ctl__track { background: var(--accent); }
.ctl__row--zones[aria-checked='true'] .ctl__track { background: linear-gradient(90deg, #6F7CFF, #FF5A4E, #FF4D8D); }
.ctl__row--effects[aria-checked='true'] .ctl__track { background: linear-gradient(90deg, #FF3B52, #FFB36B); }
.ctl__row[aria-checked='true'] .ctl__thumb { transform: translateX(12px); }
@media (prefers-reduced-motion: reduce) {
  .ctl__track, .ctl__thumb { transition: none; }
}
</style>
