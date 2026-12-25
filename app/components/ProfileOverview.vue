<script setup lang="ts">
import { copyText } from '~/shared/clipboard'
import { daysOnWall, hashNum, SEAL_ORDER, shortDay } from '~/shared/profileBook'
import { profileLink, profileRoute } from '~/shared/pulse'

// The profile's first page in the book. With frames: the charter on the left
// (the portrait in its pewter frame, the name, the handle, since when, the
// bio, Edit and Share) and the ledger on the right (heartbeats, seals, gifts
// given, the seals earned, the latest frames). With none yet: the empty frame
// with its dim heart waiting for the first heartbeat, the seals there are to
// earn, the way to the purchase, and a key from another device.
const props = defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const book = useProfileBook()
const api = useApi()
const config = useRuntimeConfig()

const p = computed(() => me.profile.value)
const frames = computed(() => me.frames.value)
const hasFrames = computed(() => me.has.value.frames && !!p.value)
const waiting = computed(() => me.status.value === 'loading' && !hasFrames.value)
const earned = computed(() => me.seals.value.filter((s) => s.count > 0))
const latest = computed(() => frames.value.slice(-3).reverse())
const first = computed(() => frames.value[0]?.beatAt ?? p.value?.createdAt ?? null)
const since = computed(() => shortDay(first.value))
const days = ref(0)
onMounted(() => { days.value = daysOnWall(first.value, Date.now()) })
watch(first, (f) => { days.value = daysOnWall(f, Date.now()) })
const given = computed(() => me.gifts.value.length + me.opened.value.length)

// Share: the public page's link.
const shared = ref<'idle' | 'copied' | 'shown'>('idle')
const link = computed(() => (p.value && import.meta.client ? profileLink(window.location.origin, config.app.baseURL, p.value.handle) : ''))
let sharedTimer: ReturnType<typeof setTimeout> | null = null
async function share() {
  if (!link.value) return
  if (await copyText(link.value)) {
    shared.value = 'copied'
    if (sharedTimer) clearTimeout(sharedTimer)
    sharedTimer = setTimeout(() => { shared.value = 'idle' }, 2500)
  } else {
    shared.value = 'shown'
  }
}
onBeforeUnmount(() => { if (sharedTimer) clearTimeout(sharedTimer) })

// Bought on another device: its key.
const typed = ref('')
const keyError = ref('')
async function useKey() {
  keyError.value = ''
  if (!typed.value.trim()) return
  if (!(await me.useKey(typed.value))) {
    keyError.value = "That doesn't look like a key: 36 characters, like 0f8e4c2a-9b1d-4e3f-a6c7-1234567890ab."
    return
  }
  typed.value = ''
}
const idOf = (s: string) => `po-key-${props.side}-${s}`
</script>

<template>
  <!-- With frames: the charter, its ledger. -->
  <template v-if="hasFrames && p">
    <template v-if="side === 'left'">
      <span class="bk__label">Profile</span>
      <div class="bk__show po__charter">
        <PewterPhoto :photo="30" :src="p.photoUrl" :initials="frames[0]?.initials" :color="frames[0]?.color" :ink="frames[0]?.ink" />
        <b class="bk__who">{{ p.name }}</b>
        <span class="bk__meta"><NuxtLink :to="profileRoute(p.handle)" class="po__handle bk__num">@{{ p.handle }}</NuxtLink> · on the wall since <span class="bk__num">{{ since }}</span></span>
        <PixelSprite :sprite="{ kind: 'rule', w: 29 }" />
        <p v-if="p.bio" class="bk__people po__bio">{{ p.bio }}</p>
        <div class="bk__acts">
          <button type="button" class="bk__chip" @click="book.go('edit')"><BookIcon icon="pencil" /> Edit</button>
          <button type="button" class="bk__chip" @click="share"><BookIcon icon="share" /> {{ shared === 'copied' ? 'Link copied' : 'Share' }}</button>
        </div>
        <input v-if="shared === 'shown'" class="bk__ink po__link" :value="link" readonly aria-label="Your profile's link" @focus="($event.target as HTMLInputElement).select()">
      </div>
    </template>

    <div v-else class="bk__body">
      <div v-if="side === 'phone'" class="bk__hrow">
        <PewterPhoto :photo="22" :src="p.photoUrl" :initials="frames[0]?.initials" :color="frames[0]?.color" :ink="frames[0]?.ink" />
        <div class="bk__col">
          <b class="bk__who po__who-s">{{ p.name }}</b>
          <span class="bk__meta"><NuxtLink :to="profileRoute(p.handle)" class="po__handle bk__num">@{{ p.handle }}</NuxtLink> · since <span class="bk__num">{{ since }}</span></span>
          <div class="bk__acts po__acts">
            <button type="button" class="bk__chip" @click="book.go('edit')"><BookIcon icon="pencil" /> Edit</button>
            <button type="button" class="bk__chip" @click="share"><BookIcon icon="share" /> {{ shared === 'copied' ? 'Link copied' : 'Share' }}</button>
          </div>
        </div>
      </div>
      <input v-if="side === 'phone' && shared === 'shown'" class="bk__ink" :value="link" readonly aria-label="Your profile's link" @focus="($event.target as HTMLInputElement).select()">
      <p v-if="side === 'phone' && p.bio" class="bk__people">{{ p.bio }}</p>

      <div class="bk__row">
        <h2 class="bk__h2">Ledger</h2>
        <span class="bk__meta"><span class="bk__num">{{ days }}</span> {{ days === 1 ? 'day' : 'days' }} on the wall</span>
      </div>
      <dl class="bk__rows po__ledger">
        <div><dt>Heartbeats</dt><dd><b class="bk__num">{{ frames.length }}</b></dd></div>
        <div><dt>Seals</dt><dd><b class="bk__num">{{ earned.length }}</b><span class="bk__meta">of {{ SEAL_ORDER.length }}</span></dd></div>
        <div><dt>Gifts given</dt><dd><b class="bk__num">{{ given }}</b></dd></div>
      </dl>

      <div class="bk__row">
        <span class="bk__label">Seals</span>
        <button type="button" class="bk__link" @click="book.go('medals')">All seals</button>
      </div>
      <div v-if="earned.length" class="po__seals">
        <button v-for="s in earned" :key="s.id" type="button" class="po__seal" :title="s.label" :aria-label="`${s.label} ×${s.count}`" @click="book.pickSeal(s.id)">
          <PixelSprite :sprite="{ kind: 'wax', id: s.id }" />
          <span class="bk__num po__times">×{{ s.count }}</span>
        </button>
      </div>
      <p v-else class="bk__small">None yet.</p>

      <div class="bk__row">
        <span class="bk__label">Latest</span>
        <button type="button" class="bk__link" @click="book.go('frames')">All frames</button>
      </div>
      <div class="bk__mini-row">
        <button v-for="f in latest" :key="f.id" type="button" class="bk__mini" :title="f.name" @click="book.pickFrame(f.id)">
          <PewterPhoto mini :photo="11" :src="f.photoUrl" :initials="f.initials" :color="f.color" :ink="f.ink" />
          <span class="bk__mini-cap">{{ hashNum(f.number) }}</span>
        </button>
      </div>

    </div>
  </template>

  <!-- No frame yet (or only gifts given): what the profile will be. -->
  <template v-else>
    <template v-if="side === 'left'">
      <span class="bk__label">Your profile</span>
      <div class="bk__show">
        <span class="po__empty">
          <PixelSprite class="po__ground" :sprite="{ kind: 'ground', photo: 36 }" />
          <PixelSprite class="po__frame" :sprite="{ kind: 'frame', photo: 36 }" />
        </span>
        <b class="bk__title">{{ waiting ? 'One moment' : 'No heartbeat yet' }}</b>
        <p class="bk__small po__words">{{ waiting ? 'Opening your profile…' : 'Your photo, name and seals will live here, made for you with your first frame.' }}</p>
      </div>
    </template>

    <div v-else class="bk__body">
      <h2 class="bk__h">Profile</h2>
      <div v-if="side === 'phone'" class="bk__hrow">
        <span class="po__empty po__empty--s">
          <PixelSprite class="po__ground" :sprite="{ kind: 'ground', photo: 22 }" />
          <PixelSprite class="po__frame" :sprite="{ kind: 'frame', photo: 22 }" />
        </span>
        <div class="bk__col">
          <b class="bk__title po__title-s">{{ waiting ? 'One moment' : 'No heartbeat yet' }}</b>
          <p class="bk__small">{{ waiting ? 'Opening your profile…' : 'Buy a spot or open a gift: your profile appears by itself.' }}</p>
        </div>
      </div>
      <p v-if="me.status.value === 'error'" class="bk__small bk__small--bad" role="alert">
        Couldn't open your profile. <button type="button" class="bk__link" @click="me.load(true)">Try again</button>
      </p>
      <p v-if="side !== 'phone'" class="bk__lead">It starts with your first frame: buy a spot or open a gift, and your profile appears by itself.</p>
      <p v-if="me.has.value.gifts" class="bk__notice">Your gifts are under <button type="button" class="bk__link" @click="book.go('gifts')">Gifts</button>.</p>
      <div class="bk__col po__earn">
        <span class="bk__label">Seals you can earn</span>
        <div class="po__blinds">
          <PixelSprite v-for="id in SEAL_ORDER" :key="id" :sprite="{ kind: 'blind', id, n: 13 }" />
        </div>
      </div>
      <button type="button" class="bk__cta" @click="book.toBuy('me')"><BookIcon icon="heart" /> Immortalize yourself</button>
      <div class="po__more">
        <button type="button" class="bk__chip" @click="book.toBuy('gift')"><BookIcon icon="gift" /> Gift a spot</button>
        <button v-if="!api.live" type="button" class="bk__link" @click="me.trySample()">Demo: try it with sample frames</button>
      </div>
      <form class="bk__field po__key" @submit.prevent="useKey">
        <label class="bk__small" :for="idOf('in')">Bought on another device?</label>
        <div class="bk__keyrow">
          <input :id="idOf('in')" v-model="typed" class="bk__ink" placeholder="Paste your key" autocomplete="off" spellcheck="false">
          <button type="submit" class="bk__chip" :aria-disabled="!typed.trim()">Use key</button>
        </div>
        <span v-if="keyError" class="bk__small bk__small--bad" role="alert">{{ keyError }}</span>
      </form>
    </div>
  </template>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.po__charter { gap: calc(2.5 * var(--p)); }
.po__handle { color: inherit; text-decoration: none; }
.po__handle:hover { color: #EE6A55; text-decoration: underline; text-underline-offset: 3px; }
.po__bio { text-align: center; }
.po__who-s { font-size: max(15px, calc(4.75 * var(--p))); }
.po__title-s { font-size: max(20px, calc(7 * var(--p))); }
.po__link { font-size: 13px; }
.po__ledger > div { padding-block: calc(1.25 * var(--p)); align-items: baseline; }
.po__ledger dd { gap: 6px; align-items: baseline; }
.po__ledger dd .bk__num { font-size: max(15px, calc(4.5 * var(--p))); color: #EE6A55; }
.po__seals { display: flex; flex-wrap: wrap; align-items: flex-end; gap: calc(4 * var(--p)); }
.po__seal { display: flex; flex-direction: column; align-items: center; gap: var(--p); padding: 0; border: 0; background: none; cursor: pointer; }
.po__seal:hover :deep(canvas) { filter: brightness(1.18); }
.po__seal:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.po__times { font-size: max(12px, calc(3.25 * var(--p))); color: #EDE3E5; }
.po__acts { justify-content: flex-start; margin-top: var(--p); }

/* The empty frame: the ground with its dim heart under the pewter. */
.po__empty { position: relative; flex: none; width: calc(50 * var(--p)); height: calc(51 * var(--p)); }
.po__empty--s { width: calc(36 * var(--p)); height: calc(37 * var(--p)); }
.po__ground { position: absolute; left: calc(5 * var(--p)); top: calc(5 * var(--p)); animation: po-beat 10s linear infinite; }
.po__frame { position: absolute; left: 0; top: 0; }
@keyframes po-beat { 0%, 7%, 100% { filter: none; } 1.5% { filter: brightness(1.9); } 3.5% { filter: brightness(1.35); } }
.po__words { max-width: calc(78 * var(--p)); }
.po__earn { gap: calc(2 * var(--p)); }
.po__blinds { display: flex; gap: calc(2 * var(--p)); }
.po__more { display: flex; flex-wrap: wrap; align-items: center; gap: calc(3 * var(--p)); }
.po__key { margin-top: auto; }

:global(.rm-calm) .po__ground { animation: none; }
@media (prefers-reduced-motion: reduce) { .po__ground { animation: none; } }
</style>
