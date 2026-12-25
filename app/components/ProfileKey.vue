<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
import { downloadKey, maskedKey } from '~/shared/profileBook'
import { ownerKey, readOwnerKey } from '~/shared/owner'

// The owner key: there are no accounts, so this key is the only way back to
// the profile on another device. Copy it, download it, or use a key from
// another device in this browser.
const props = defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const api = useApi()

const key = ref<string | null>(null)
// The demo site makes one on the spot: nothing was bought with it.
onMounted(() => { key.value = readOwnerKey() ?? (api.live ? null : ownerKey()) })
const shown = ref(false)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null
async function copy() {
  if (!key.value) return
  if (await copyText(key.value)) {
    copied.value = true
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, 2500)
  } else {
    shown.value = true
  }
}
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

const typed = ref('')
const keyError = ref('')
const switched = ref(false)
async function useKey() {
  keyError.value = ''
  switched.value = false
  if (!typed.value.trim()) return
  if (!(await me.useKey(typed.value))) {
    keyError.value = "That doesn't look like a key: 36 characters, like 0f8e4c2a-9b1d-4e3f-a6c7-1234567890ab."
    return
  }
  typed.value = ''
  key.value = readOwnerKey()
  switched.value = true
}
const idOf = (s: string) => `pk-${props.side}-${s}`
</script>

<template>
  <template v-if="side === 'left'">
    <span class="bk__label">Your key</span>
    <div class="bk__show">
      <PixelSprite :sprite="{ kind: 'key' }" :scale="2" />
      <b class="bk__title">The key is you</b>
      <p class="bk__small pk__words">No accounts, no email. This key is the only way back to your frames, seals and gifts on another device. Keep a copy somewhere safe.</p>
    </div>
  </template>

  <div v-else class="bk__body">
    <h2 class="bk__h2">Key</h2>
    <p v-if="side === 'phone'" class="bk__small">No accounts, no email: this key is the only way back to your profile on another device.</p>
    <div v-if="key" class="bk__field">
      <span class="bk__label">Your key</span>
      <button type="button" class="pk__box bk__num" :title="shown ? 'Hide the middle' : 'Show it whole'" @click="shown = !shown">{{ shown ? key : maskedKey(key) }}</button>
      <div class="pk__acts">
        <button type="button" class="bk__chip" @click="copy"><BookIcon icon="copy" /> {{ copied ? 'Copied' : 'Copy' }}</button>
        <button type="button" class="bk__chip" @click="downloadKey(key)"><BookIcon icon="down" /> Download</button>
      </div>
    </div>
    <p v-if="switched" class="bk__small bk__small--ok" role="status">Key saved in this browser.</p>
    <form class="bk__field" @submit.prevent="useKey">
      <label class="bk__label" :for="idOf('other')">Use a key from another device</label>
      <div class="bk__keyrow">
        <input :id="idOf('other')" v-model="typed" class="bk__ink" placeholder="Paste a key" autocomplete="off" spellcheck="false">
        <button type="submit" class="bk__chip" :aria-disabled="!typed.trim()">Use</button>
      </div>
      <span v-if="keyError" class="bk__small bk__small--bad" role="alert">{{ keyError }}</span>
      <span v-else class="bk__small">This browser then shows that key's profile. Save this one first if you bought anything with it.</span>
    </form>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pk__words { max-width: calc(80 * var(--p)); }
.pk__box {
  padding: calc(1.5 * var(--p)) calc(2.5 * var(--p));
  border: 2px solid #07050A;
  font-size: max(13px, calc(3.5 * var(--p)));
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
  color: #EDE3E5;
  background: #0F090C;
  cursor: pointer;
}
.pk__box:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.pk__acts { display: flex; flex-wrap: wrap; gap: calc(2 * var(--p)); margin-top: var(--p); }
</style>
