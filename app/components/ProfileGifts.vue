<script setup lang="ts">
import type { MeGift } from '~/composables/useMe'
import { copyText } from '~/shared/clipboard'
import { hashNum, shortDay } from '~/shared/profileBook'
import { tierOf } from '~/shared/tiers'
import { zoneOfCell, type ZoneId } from '~/shared/wall'

// The gifts the key gave: the ones still wrapped, each with its link to send
// (the one picked big on the left page, as a sealed chest), and the ones
// opened: only their zone and when, never whose they became. Only the owner
// sees this page; the public profile never shows gifts given.
defineProps<{ side: 'left' | 'right' | 'phone' }>()
const me = useMe()
const book = useProfileBook()
const ui = book.ui

const gifts = computed(() => me.gifts.value)
const opened = computed(() => me.opened.value)
const sel = computed<MeGift | null>(() => gifts.value.find((g) => g.id === ui.gift) ?? gifts.value[0] ?? null)
const zoneOf = (g: MeGift) => tierOf(zoneOfCell(g.x, g.y).id).name
const zoneName = (z: ZoneId) => tierOf(z).name

const copied = ref<number | null>(null)
const shown = ref<string | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
async function copy(g: MeGift) {
  if (!g.link) return
  if (await copyText(g.link)) {
    copied.value = g.id
    shown.value = null
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { copied.value = null }, 2500)
  } else {
    shown.value = g.link
  }
}
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<template>
  <!-- The gift picked: a sealed chest and its link. -->
  <template v-if="side === 'left'">
    <span class="bk__label">Waiting to be opened</span>
    <div class="bk__show">
      <template v-if="sel">
        <PixelSprite :sprite="{ kind: 'chest', n: 40 }" />
        <b class="bk__title">A sealed gift</b>
        <span class="bk__meta"><span class="bk__num">{{ hashNum(sel.number) }}</span> · {{ zoneOf(sel) }}<template v-if="sel.liveAt"> · bought <span class="bk__num">{{ shortDay(sel.liveAt) }}</span></template></span>
        <button v-if="sel.link" type="button" class="bk__cta pg__copy" @click="copy(sel)"><BookIcon icon="copy" /> {{ copied === sel.id ? 'Copied' : 'Copy gift link' }}</button>
        <input v-if="shown && shown === sel.link" class="bk__ink pg__shown" :value="shown" readonly aria-label="The gift link" @focus="($event.target as HTMLInputElement).select()">
        <p class="bk__small">Send it to anyone. The spot becomes theirs the moment they open it.</p>
      </template>
      <template v-else>
        <PixelSprite class="pg__dim" :sprite="{ kind: 'chest', n: 40 }" />
        <b class="bk__title">None waiting</b>
        <p class="bk__small pg__words">Every gift you gave has been opened. A new one waits on the wall, wrapped, until they open it.</p>
      </template>
    </div>
  </template>

  <div v-else class="bk__body">
    <h2 class="bk__h2">Gifts</h2>
    <p class="bk__lead">Spots you gave away. Only you see this page.</p>
    <dl class="bk__rows pg__rows">
      <div><dt>Waiting</dt><dd><b class="bk__num">{{ gifts.length }}</b></dd></div>
      <div><dt>Opened</dt><dd><b class="bk__num">{{ opened.length }}</b></dd></div>
    </dl>

    <template v-if="side === 'phone' ? gifts.length > 0 : gifts.length > 1">
      <span class="bk__label">Waiting</span>
      <div class="bk__col pg__list">
        <div v-for="g in gifts" :key="g.id" class="pg__row" :class="{ 'pg__row--on': side === 'right' && g.id === sel?.id }">
          <button v-if="side === 'right'" type="button" class="pg__pick" :aria-pressed="g.id === sel?.id" @click="ui.gift = g.id">
            <span class="bk__people">A gift in the {{ zoneOf(g) }}</span>
            <span class="bk__meta bk__num">{{ hashNum(g.number) }}</span>
          </button>
          <template v-else>
            <PixelSprite :sprite="{ kind: 'chest', n: 20 }" />
            <span class="bk__col pg__what">
              <span class="bk__people">A gift in the {{ zoneOf(g) }}</span>
              <span class="bk__meta bk__num">{{ hashNum(g.number) }}</span>
            </span>
            <button v-if="g.link" type="button" class="bk__link" @click="copy(g)">{{ copied === g.id ? 'Copied' : 'Copy link' }}</button>
          </template>
        </div>
      </div>
      <input v-if="side === 'phone' && shown" class="bk__ink pg__shown" :value="shown" readonly aria-label="The gift link" @focus="($event.target as HTMLInputElement).select()">
    </template>

    <template v-if="opened.length">
      <span class="bk__label">Opened</span>
      <div class="bk__col pg__list">
        <div v-for="(o, i) in opened" :key="i" class="pg__row">
          <span class="bk__people">A spot in the {{ zoneName(o.zone) }}</span>
          <span class="bk__meta pg__when">opened <span class="bk__num">{{ shortDay(o.openedAt) }}</span></span>
        </div>
      </div>
    </template>

    <div class="pg__more">
      <button type="button" class="bk__chip" @click="book.toBuy('gift')"><BookIcon icon="gift" /> Gift another spot</button>
    </div>
  </div>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.pg__copy { width: 100%; }
.pg__shown { font-size: 13px; }
.pg__dim { opacity: 0.35; filter: grayscale(0.8); }
.pg__words { max-width: calc(80 * var(--p)); }
.pg__rows > div { padding-block: calc(1.25 * var(--p)); }
.pg__rows dd .bk__num { font-size: max(15px, calc(4.5 * var(--p))); color: #EE6A55; }
.pg__list { gap: 0; }
.pg__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(2 * var(--p));
  padding: calc(1.5 * var(--p)) 2px;
  border-bottom: 2px dotted rgba(238, 106, 85, 0.3);
}
.pg__row--on { background: #2C1D24; box-shadow: inset var(--p) 0 0 #CF312A; }
.pg__pick { flex: 1; display: flex; align-items: baseline; justify-content: space-between; gap: calc(2 * var(--p)); padding: 0 0 0 calc(1.5 * var(--p)); border: 0; font: inherit; text-align: left; color: inherit; background: none; cursor: pointer; }
.pg__pick:focus-visible { outline: 2px solid #EE6A55; outline-offset: 2px; }
.pg__what { flex: 1; }
.pg__more { margin-top: auto; display: flex; }
.pg__when { flex: none; white-space: nowrap; }
</style>
