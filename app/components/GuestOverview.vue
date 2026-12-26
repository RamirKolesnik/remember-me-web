<script setup lang="ts">
import { buyLink } from '~/shared/buy'
import { meLink, portraitOf, profileLink, shortDay } from '~/shared/profileBook'

// The first page of somebody's profile in the book: the charter on the left
// (the portrait, the name, the handle, since when, the bio, the way to settle
// next to them, Share), their ledger on the right. Until it has loaded, or when there is nobody by that handle:
// the empty frame and a word about it.
defineProps<{ side: 'left' | 'right' | 'phone' }>()
const guest = useGuestBook()
const config = useRuntimeConfig()
const { profile: p, frames, handle, status, mine } = guest

const since = computed(() => shortDay(frames.value[0]?.beatAt ?? p.value?.createdAt ?? null))
const link = computed(() => (p.value && import.meta.client ? profileLink(window.location.origin, config.app.baseURL, p.value.handle) : ''))
const { state: shared, copy: share } = useCopyLink(() => link.value)

/** To the purchase, by their newest frame. */
function nearby() {
  const f = frames.value[frames.value.length - 1]
  navigateTo(buyLink({ near: f ? { x: f.x, y: f.y } : null }), { replace: true })
}
const edit = () => navigateTo(meLink('edit'), { replace: true })

const words = computed(() => ({
  loading: { title: 'One moment', line: `Opening the profile of @${handle.value}…` },
  missing: { title: 'Nobody here', line: `There is no @${handle.value} on the wall. The handle may have changed; the frames stay either way.` },
  error: { title: 'Not now', line: `Couldn't open the profile of @${handle.value}.` },
})[status.value === 'ready' ? 'loading' : status.value])
</script>

<template>
  <template v-if="p">
    <template v-if="side === 'left'">
      <span class="bk__label">Profile</span>
      <div class="bk__show bk__show--long go__charter">
        <PewterPhoto :photo="portraitOf(p)" :src="p.photoUrl" :initials="frames[0]?.initials" :color="frames[0]?.color" :ink="frames[0]?.ink" />
        <b class="bk__who">{{ p.name }}</b>
        <span class="bk__meta"><span class="bk__num">@{{ p.handle }}</span> · on the wall since <span class="bk__num">{{ since }}</span></span>
        <PixelSprite :sprite="{ kind: 'rule', w: 29 }" />
        <p v-if="p.bio" class="bk__people go__bio">{{ p.bio }}</p>
      </div>
      <input v-if="shared === 'shown'" class="bk__ink go__link" :value="link" readonly aria-label="The profile's link" @focus="($event.target as HTMLInputElement).select()">
      <div class="bk__acts go__acts">
        <button v-if="mine" type="button" class="bk__chip" @click="edit"><BookIcon icon="pencil" /> Edit</button>
        <button v-else type="button" class="bk__cta go__cta" @click="nearby"><UiIcon icon="plus" :size="12" /><span>Claim <span class="go__long">a spot </span>nearby</span></button>
        <button type="button" class="bk__chip" @click="share"><BookIcon icon="share" /> {{ shared === 'copied' ? 'Copied' : 'Share' }}</button>
      </div>
    </template>

    <div v-else class="bk__body">
      <template v-if="side === 'phone'">
        <div class="bk__hrow">
          <PewterPhoto :photo="22" :src="p.photoUrl" :initials="frames[0]?.initials" :color="frames[0]?.color" :ink="frames[0]?.ink" />
          <div class="bk__col">
            <b class="bk__who go__who-s">{{ p.name }}</b>
            <span class="bk__meta"><span class="bk__num">@{{ p.handle }}</span> · since <span class="bk__num">{{ since }}</span></span>
          </div>
        </div>
        <p v-if="p.bio" class="bk__people">{{ p.bio }}</p>
        <div class="bk__acts go__acts">
          <button v-if="mine" type="button" class="bk__chip" @click="edit"><BookIcon icon="pencil" /> Edit</button>
          <button v-else type="button" class="bk__cta go__cta" @click="nearby"><UiIcon icon="plus" :size="12" /><span>Claim <span class="go__long">a spot </span>nearby</span></button>
          <button type="button" class="bk__chip" @click="share"><BookIcon icon="share" /> {{ shared === 'copied' ? 'Copied' : 'Share' }}</button>
        </div>
        <input v-if="shared === 'shown'" class="bk__ink" :value="link" readonly aria-label="The profile's link" @focus="($event.target as HTMLInputElement).select()">
      </template>
      <ProfileLedger />
    </div>
  </template>

  <!-- On its way, or nobody. -->
  <template v-else>
    <template v-if="side === 'left'">
      <span class="bk__label">Profile</span>
      <div class="bk__show"><EmptyPortrait :photo="36" /></div>
    </template>
    <div v-else class="bk__body go__none">
      <EmptyPortrait v-if="side === 'phone'" :photo="22" />
      <h2 class="bk__h">{{ words.title }}</h2>
      <p class="bk__lead" role="status">{{ words.line }}</p>
      <button v-if="status === 'error'" type="button" class="bk__chip bk__chip--wide" @click="guest.open(handle, true)">Try again</button>
    </div>
  </template>
</template>

<style scoped src="../assets/book.css"></style>
<style scoped>
.go__charter { gap: calc(2.5 * var(--p)); }
.go__bio { text-align: center; }
.go__who-s { font-size: max(15px, calc(4.75 * var(--p))); }
/* The red button and Share side by side, as on a frame's card; a narrow page says less. */
.go__acts { flex: none; container-type: inline-size; }
.go__cta { flex: 1; padding-inline: calc(2 * var(--p)); white-space: nowrap; }
.go__link { flex: none; font-size: 13px; }
@container (max-width: 300px) { .go__long { display: none; } }
@container (max-width: 210px) { .go__acts svg, .go__acts :deep(svg) { display: none; } }
.go__none { justify-content: center; }
</style>
