import type { Ref } from 'vue'
import { ApiError } from '~/composables/useApi'
import type { MeFrame, Named } from '~/composables/useMe'
import type { Panels } from '~/composables/usePanels'
import type { WallHandle } from '~/composables/useWallFlights'
import { withoutBuy } from '~/shared/buy'
import { canFound, COMMUNITY_THRESHOLD, communityTextError, tidyName } from '~/shared/community'
import { aboutError, FOUND_ERRORS, foundGaps, foundOf, foundQuery, readLater, writeLater, type FoundGap } from '~/shared/found'
import { profileQuery } from '~/shared/profileBook'
import { HEART_MARK, isSigned, type Stroke } from '~/shared/signature'
import { finaleOf } from '~/shared/wallPage'

/** The community's picture on the parchment: as it is, its head's photo, or one just uploaded. */
type Pic = { kind: 'keep' } | { kind: 'head' } | { kind: 'own'; key: string | null; url: string }

/** A group with its name just given: what the parchment shows under its seal. */
export interface SignedCommunity { named: Named; signature: readonly Stroke[] }

// The parchment was opened from the profile's Communities: put away, it goes back there.
let fromBook = false

/**
 * The parchment for one of the profile's groups (/?found=<frame>): its name to
 * give, or to change. `fromProfile`: the book is there again when it is put away.
 */
export function openFounding(frame: number, query: Record<string, unknown>, fromProfile = false) {
  fromBook = fromProfile
  return navigateTo({ path: '/', query: foundQuery(query, frame) as Record<string, string> }, { replace: true })
}

/**
 * Founding a community, over the wall page (/?found=<frame id>, shared/found.ts;
 * the owner's idea, 27.12.2026): once more than eight people have settled
 * round a frame of the visitor's, a parchment like the purchase's unrolls by
 * itself (CommunityScroll.vue), once per frame and never over anything else
 * that is open. Signed, it gets a seal with two linked hearts, rolls up, and on
 * the wall the blood joins their frames (canvas/union.ts); then the
 * community's plate opens. The same parchment changes a name later.
 * `quiet`: nothing is open over the wall that it would cover.
 */
export function useFounding(wall: Ref<WallHandle | null>, panels: Panels, quiet: () => boolean) {
  const route = useRoute()
  const me = useMe()
  const { frames, byId, status } = useWall()
  const { info } = useCommunities()

  // ---- which group ----
  const asked = computed(() => foundOf(route.query))
  /** The frame the parchment is about; it stays while the scroll rolls up with its address already gone. */
  const frame = computed<MeFrame | null>((last) => {
    const id = asked.value
    return id === null ? last ?? null : me.frames.value.find((f) => f.id === id) ?? null
  })
  /** The community it already is: its name is being changed. */
  const was = computed(() => (frame.value ? me.communities.value.find((c) => c.headFrameId === frame.value!.id) ?? null : null))
  const allowed = computed(() => !!frame.value && (!!was.value || (canFound(frame.value.members) && !frame.value.inGroup)))
  const signed = shallowRef<SignedCommunity | null>(null)
  const busy = ref(false)
  /** The blood joins them on the wall right now. */
  const uniting = ref(false)
  const open = computed(() => (asked.value !== null && allowed.value) || signed.value !== null)
  /** A new name or a change of one. The seal's own moment is still the founding. */
  const editing = computed<boolean>((last) => (signed.value ? false : asked.value === null || busy.value ? last ?? false : !!was.value))
  // An address for a frame that is not theirs, or whose group is too small: the wall as it is.
  watch([asked, () => me.status.value, allowed], ([id, s, ok]) => {
    if (id !== null && s === 'ready' && !ok && !signed.value) leave()
  }, { immediate: true })

  // ---- what is written on it ----
  const name = ref('')
  const about = ref('')
  const pic = ref<Pic>({ kind: 'keep' })
  const picState = ref<'ok' | 'checking' | 'error'>('ok')
  const picError = ref('')
  const signature = ref<Stroke[]>([])
  const error = ref('')
  let filledFor = 0
  watch([asked, was], ([id, c]) => {
    // Put away and opened again, what was written is still there.
    if (id === null || signed.value || busy.value || (filledFor === id && !c)) return
    filledFor = id
    name.value = c?.name ?? ''
    about.value = c?.description ?? ''
    pic.value = { kind: 'keep' }
    picState.value = 'ok'
    picError.value = ''
    signature.value = []
    error.value = ''
  }, { immediate: true })

  const headPhoto = computed(() => frame.value?.photoUrl ?? null)
  const ownPhoto = computed(() => pic.value.kind === 'own' || (pic.value.kind === 'keep' && !!was.value?.ownPhoto))
  const picture = computed(() => (pic.value.kind === 'own' ? pic.value.url : pic.value.kind === 'keep' && was.value ? was.value.photoUrl : headPhoto.value))
  async function onPicture(e: Event) {
    const el = e.target as HTMLInputElement, file = el.files?.[0]
    el.value = ''
    if (!file) return
    picState.value = 'checking'
    picError.value = ''
    try {
      pic.value = { kind: 'own', ...(await me.uploadPhoto(file)) }
      picState.value = 'ok'
    } catch (err) {
      picState.value = 'error'
      picError.value = err instanceof Error ? err.message : "Couldn't upload the picture. Try again."
    }
  }
  function useHead() {
    pic.value = { kind: 'head' }
    picState.value = 'ok'
    picError.value = ''
  }

  const changed = computed(() => !was.value || tidyName(name.value) !== was.value.name || about.value.trim() !== was.value.description
    || pic.value.kind === 'own' || (pic.value.kind === 'head' && was.value.ownPhoto))
  const gaps = computed<FoundGap[]>(() => foundGaps({
    name: name.value, about: about.value, picture: picState.value === 'ok', signed: editing.value || isSigned(signature.value),
  }))
  /** What is wrong with what is already written; what is still empty is the line under the button. */
  const bad = computed(() => {
    const n = tidyName(name.value), code = n ? communityTextError(n, '') : null
    if (code) return `${FOUND_ERRORS[code]!.replace(/\.$/, '')} (in the name).`
    const a = aboutError(about.value)
    return a ? FOUND_ERRORS[a]! : picError.value
  })
  watch([name, about], () => { error.value = '' })

  async function save() {
    const f = frame.value
    if (!f || busy.value || gaps.value.length || !changed.value) return
    busy.value = true
    error.value = ''
    const p = pic.value, edit = editing.value
    const ink = isSigned(signature.value) ? signature.value : HEART_MARK
    try {
      const named = await me.nameCommunity({
        frameId: f.id, name: tidyName(name.value), description: about.value.trim(),
        ...(p.kind === 'keep' ? {} : { photoKey: p.kind === 'head' ? null : p.key ?? 'demo' }),
      }, p.kind === 'own' ? p.url : null)
      // The plate shows the new name right away.
      void info(named.id, true)
      if (!edit) signed.value = { named, signature: ink }
      leave(edit)
    } catch (err) {
      const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
      error.value = code === 'too_few_members' ? FOUND_ERRORS[code]! : FOUND_ERRORS[code] ?? "Couldn't save. Try again."
      if (code === 'too_few_members' || code === 'in_a_community') void me.load(true)
    } finally {
      busy.value = false
    }
  }

  // ---- putting it away ----
  /** The address without the parchment; `back`: with the book again if it was opened from there. */
  function leave(back = false) {
    const query = back && fromBook ? profileQuery(route.query, 'communities') : withoutBuy(route.query)
    fromBook = false
    void navigateTo({ query: query as Record<string, string> }, { replace: true })
  }
  const later = ref<number[]>([])
  function putOff(id: number) {
    if (later.value.includes(id)) return
    later.value = [...later.value, id]
    writeLater(later.value)
  }
  /** Not now: it does not unroll by itself again; the red dot on the profile's button stays. */
  function close() {
    if (asked.value !== null && !editing.value) putOff(asked.value)
    leave(true)
  }

  /** The scroll has rolled up over the sealed charter: the blood joins them on the wall, then their plate opens. */
  async function sealed() {
    const s = signed.value
    signed.value = null
    if (!s) return
    const { id, name: title, frameIds } = s.named
    const cells = frameIds.flatMap((n) => {
      const f = byId(n)
      return f ? [{ id: f.id, x: f.x, y: f.y }] : []
    })
    panels.clearForFlight()
    uniting.value = true
    const over = wall.value ? await wall.value.unite({ id, name: title, cells }) : true
    uniting.value = false
    if (over) panels.openCommunity(id)
  }

  // ---- unrolling by itself ----
  const waiting = computed(() => me.toName.value.find((f) => !later.value.includes(f.id)) ?? null)
  const calmNow = computed(() => status.value === 'ready' && asked.value === null && !signed.value && !uniting.value && finaleOf(route.query) === 'select' && quiet())
  let timer: ReturnType<typeof setTimeout> | null = null
  onMounted(() => {
    later.value = readLater()
    watch([waiting, calmNow], ([f, calm]) => {
      if (timer) clearTimeout(timer)
      timer = null
      if (!f || !calm) return
      // A breath after whatever was there is gone.
      timer = setTimeout(() => {
        // Once by itself: from now on it waits in the profile.
        putOff(f.id)
        void openFounding(f.id, route.query)
      }, 1200)
    }, { immediate: true })
  })
  onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

  // Somebody settled near a frame of theirs while the wall is open: the profile
  // is asked again (the API decides who joined), once in LOOK_MS at most.
  const LOOK_MS = 20_000, NEAR = 3 * COMMUNITY_THRESHOLD
  let looked = 0
  let look: ReturnType<typeof setTimeout> | null = null
  watch(frames, (list, before) => {
    if (!before?.length || list.length <= before.length || !me.frames.value.length || look) return
    const mine = me.frames.value
    if (!list.slice(before.length).some((f) => mine.some((m) => m.id !== f.id && Math.max(Math.abs(m.x - f.x), Math.abs(m.y - f.y)) <= NEAR))) return
    look = setTimeout(() => {
      look = null
      looked = Date.now()
      void me.load(true)
    }, Math.max(1500, looked + LOOK_MS - Date.now()))
  })
  onBeforeUnmount(() => { if (look) clearTimeout(look) })

  return {
    open, frame, was, editing, signed, uniting,
    name, about, picture, ownPhoto, picState, onPicture, useHead, signature,
    gaps, bad, changed, busy, error, save, close, sealed,
  }
}

export type Founding = ReturnType<typeof useFounding>
