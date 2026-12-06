<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
// The card of a wrapped gift: a paid spot nobody has opened yet. Its giver
// (who has the gift link in this browser) can copy the link again.
import type { WallFrame } from '~/composables/useWall'
import { tierOf } from '~/shared/tiers'
import { zoneOfCell } from '~/shared/wall'
import { giftLink, readGifts } from '~/shared/gifts'

const props = defineProps<{ frame: WallFrame }>()
const emit = defineEmits<{ close: [] }>()
const config = useRuntimeConfig()

const tier = computed(() => tierOf(zoneOfCell(props.frame.x, props.frame.y).id))
const numberText = computed(() => props.frame.number ? `Heartbeat #${props.frame.number.toLocaleString('en-US')}` : 'A gift')
const token = ref<string | null>(null)
onMounted(() => { token.value = readGifts()[props.frame.id] ?? null })
watch(() => props.frame.id, (id) => { token.value = readGifts()[id] ?? null })

const url = computed(() => token.value ? giftLink(window.location.origin, config.app.baseURL, token.value) : '')
const copied = ref<'yes' | 'no' | null>(null)
async function copy() {
  if (!url.value) return
  copied.value = (await copyText(url.value)) ? 'yes' : 'no'
  setTimeout(() => { copied.value = null }, 3000)
}
const near = computed(() => `${props.frame.x},${props.frame.y}`)
</script>

<template>
  <section class="gift" aria-label="A wrapped gift">
    <button type="button" class="gift__close btn btn--ghost btn--icon" aria-label="Close" @click="emit('close')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
    <div class="gift__top">
      <GiftBox class="gift__box" />
      <div class="gift__who">
        <span class="gift__tag">A gift · waiting to be unwrapped</span>
        <span class="gift__name">{{ numberText }}</span>
        <span class="gift__zone"><i :style="{ background: tier.accent }" />{{ tier.name }} · Cell ({{ frame.x }}, {{ frame.y }})</span>
      </div>
    </div>
    <p class="gift__note">
      Someone gave this spot as a gift. It gets a photo, a name and a note once its new owner opens the gift link.
    </p>
    <div class="gift__actions">
      <button v-if="token" type="button" class="btn" @click="copy">{{ copied === 'yes' ? 'Link copied' : 'Copy the gift link' }}</button>
      <NuxtLink :to="{ path: '/immortalize', query: { near, gift: '1' } }" class="btn btn--ghost">Gift a spot nearby</NuxtLink>
    </div>
    <template v-if="token">
      <input class="input gift__link" :value="url" readonly aria-label="Gift link" @focus="($event.target as HTMLInputElement).select()">
      <p class="gift__mine">
        {{ copied === 'no' ? "Couldn't copy — select the link above and copy it." : 'You gave this gift. Send this link: it opens the gift form. Only people with the link can open it.' }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.gift {
  position: relative;
  width: 320px;
  max-width: 100%;
  background: var(--panel);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 210, 122, 0.5);
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 40px rgba(216, 40, 63, 0.25);
}
.gift__close { position: absolute; top: 8px; right: 8px; border: 0; }
.gift__top { display: flex; gap: 14px; align-items: center; padding-right: 40px; }
.gift__box { width: 80px; height: 80px; flex-shrink: 0; }
.gift__who { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.gift__tag { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #FFD27A; }
.gift__name { font-size: 17px; font-weight: 600; }
.gift__zone { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-2); }
.gift__zone i { width: 10px; height: 10px; border-radius: 3px; flex: none; }
.gift__note { margin: 0; font-size: 14px; line-height: 1.5; color: var(--ink-2); }
.gift__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.gift__actions .btn { flex: 1 1 120px; }
.gift__link { width: 100%; font-size: 12px; min-height: 36px; }
.gift__mine { margin: 0; font-size: 12px; color: var(--muted); }
</style>
