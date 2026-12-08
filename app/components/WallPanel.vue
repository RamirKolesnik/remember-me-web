<script setup lang="ts">
// The one panel over the wall: Live · Countries · Communities · Prices.
// A side panel on wide screens, a sheet from the bottom on phones. Only one
// is open at a time; its contents stay mounted while it is closed, so the
// live feed keeps listening.
export type PanelTab = 'live' | 'countries' | 'communities' | 'prices'

// Two roots (the phone's scrim and the panel): the page's class goes on the panel.
defineOptions({ inheritAttrs: false })

const props = defineProps<{ tab: PanelTab | null; mobile: boolean }>()
const emit = defineEmits<{ 'update:tab': [tab: PanelTab | null] }>()

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'countries', label: 'Countries' },
  { id: 'communities', label: 'Communities' },
  { id: 'prices', label: 'Prices' },
]
const label = computed(() => TABS.find((t) => t.id === props.tab)?.label ?? 'The wall')
</script>

<template>
  <div v-if="mobile && tab" class="wp-scrim" aria-hidden="true" @click="emit('update:tab', null)" />
  <section v-show="tab" v-bind="$attrs" class="wp" :class="mobile ? 'sheet wp--sheet' : 'surface wp--side'" :aria-label="label">
    <span v-if="mobile" class="sheet__grip" aria-hidden="true" />
    <div class="wp__head">
      <div class="seg wp__tabs" role="tablist" aria-label="The wall">
        <button
          v-for="t in TABS"
          :key="t.id"
          type="button"
          role="tab"
          class="seg__tab"
          :aria-selected="tab === t.id"
          @click="emit('update:tab', t.id)"
        >{{ t.label }}</button>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" @click="emit('update:tab', null)">
        <UiIcon icon="close" :size="18" />
      </button>
    </div>
    <div class="wp__body">
      <div v-show="tab === 'live'"><slot name="live" /></div>
      <div v-show="tab === 'countries'"><slot name="countries" /></div>
      <div v-show="tab === 'communities'"><slot name="communities" /></div>
      <div v-show="tab === 'prices'"><slot name="prices" /></div>
    </div>
  </section>
</template>

<style scoped>
.wp { display: flex; flex-direction: column; min-height: 0; }
.wp--side {
  width: 360px;
  max-height: 100%;
  padding: var(--s-3);
  gap: var(--s-3);
}
.wp--sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-sheet);
  max-height: 78dvh;
  gap: var(--s-3);
}
.wp-scrim { position: fixed; inset: 0; z-index: var(--z-overlay); background: rgba(11, 7, 9, 0.45); }
.wp__head { display: flex; align-items: center; gap: var(--s-2); }
.wp__tabs { flex: 1; min-width: 0; }
.wp__body { min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: 0 2px; }
/* The boards were widgets of their own: inside the panel they take its width. */
.wp__body :deep(.feed), .wp__body :deep(.cty), .wp__body :deep(.stats) { width: auto; }
@media (max-width: 380px) {
  .wp__tabs .seg__tab { font-size: var(--fs-sm); padding: 0 4px; }
}
</style>
