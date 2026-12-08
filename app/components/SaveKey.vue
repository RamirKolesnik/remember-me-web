<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
// "Save your key": the owner key is the only proof that frames and gifts are
// yours (there are no accounts), so it is shown after a purchase and on /me.
import { readOwnerKey } from '~/shared/owner'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const key = ref<string | null>(null)
onMounted(() => { key.value = readOwnerKey() })

const copied = ref(false)
async function copy() {
  if (!key.value) return
  if (await copyText(key.value)) {
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  }
}
function download() {
  if (!key.value) return
  const text = `The Living Wall — your key\n\n${key.value}\n\nThis key is how you prove your frames and gifts are yours, on any device.\nOpen "My frames" on the site and paste it there. Keep it private.\n`
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'living-wall-key.txt'
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section v-if="key" class="key" :class="{ 'key--compact': compact }" aria-labelledby="key-title">
    <div class="key__head">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5" /><path d="M10.7 12.3L21 2M16 7l3 3M18.5 4.5l2 2" /></svg>
      <h2 id="key-title">Save your key</h2>
    </div>
    <p class="key__text">
      There are no accounts: this key is what makes your frames and gifts yours. Save it to see them on another
      device or after clearing your browser. Keep it private — anyone with it sees your frames and gift links.
    </p>
    <code class="key__value">{{ key }}</code>
    <div class="key__actions">
      <button type="button" class="btn btn--ghost" @click="copy">{{ copied ? 'Copied' : 'Copy key' }}</button>
      <button type="button" class="btn btn--ghost" @click="download">Download as a file</button>
    </div>
  </section>
</template>

<style scoped>
.key {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 0; --ring: var(--line);
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--paper);
}
.key__head { display: flex; align-items: center; gap: 8px; color: #FFD27A; }
.key__head h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--ink); }
.key__text { margin: 0; font-size: 13px; line-height: 1.5; color: var(--muted); }
.key__value {
  display: block;
  padding: 10px 12px;
  border-radius: 0; clip-path: var(--px-soft);
  background: var(--ground);
  font-size: 14px;
  overflow-wrap: anywhere;
  user-select: all;
}
.key__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.key--compact .key__text { display: none; }

/* Pixel rings (09.12.2026): the 2px border is a ::before clipped to a ring
   that follows the stepped corner (an inset box-shadow is cut off there). */
:where(.key) { position: relative; }
.key { isolation: isolate; }
.key::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--ring, transparent); clip-path: var(--px-soft-ring); }
</style>
