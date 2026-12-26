import { ApiError } from '~/composables/useApi'
import { profileFrames, type ProfileFrame } from '~/composables/useProfile'
import { flyAfresh } from '~/composables/useWallFlights'
import type { WallFrame } from '~/composables/useWall'
import { demoBeatAt } from '~/shared/demoPeople'
import { handleError } from '~/shared/profile'
import { guestOf, guestQuery, sealsOf, tourLink, type GuestPage } from '~/shared/profileBook'
import type { TagId } from '~/shared/wall'

type Q = Record<string, string>

export interface GuestProfile { handle: string; name: string; bio: string; photoUrl: string | null; createdAt: number }

/** A profile opened again sooner than this is not asked for again (the API shares its answer as long). */
const FRESH_MS = 15_000

// One guest per browser tab. It stays after the address lets go of it: the
// pages still show it while they turn over or the book closes.
const state = {
  handle: ref(''),
  status: ref<'loading' | 'ready' | 'missing' | 'error'>('loading'),
  profile: shallowRef<GuestProfile | null>(null),
  frames: shallowRef<ProfileFrame[]>([]),
  at: 0,
}
/** What is picked on the pages: a seal, a frame. */
const ui = reactive({ seal: null as TagId | null, frame: null as number | null, community: false })

/**
 * Somebody's profile in the book, to read only (/?who=<handle>&page=…,
 * shared/profileBook.ts): opened by a frame's card, the ranks, a community's
 * plate or a shared link (/p/?u=<handle>). Demo: one of the demo wall's people
 * (shared/demoPeople.ts).
 */
export function useGuestBook() {
  const route = useRoute()
  const api = useApi()
  const me = useMe()
  const wall = useWall()
  const { milestones } = usePricing()
  const people = useDemoPeople()

  /** Whose profile the address asks for and at which page; null while it asks for none. */
  const asked = computed(() => guestOf(route.query))

  const demo = computed(() => (api.live ? null : [...people.value.values()].find((p) => p.handle === state.handle.value) ?? null))
  const status = computed(() => {
    if (api.live) return state.status.value
    if (wall.status.value === 'error') return 'error'
    return wall.status.value !== 'ready' ? 'loading' : demo.value ? 'ready' : 'missing'
  })
  /** Oldest first. */
  const frames = computed<ProfileFrame[]>(() => (demo.value
    ? demo.value.frames.map((f) => ({ ...f, beatAt: demoBeatAt(f) })).sort((a, b) => (a.beatAt ?? Infinity) - (b.beatAt ?? Infinity))
    : state.frames.value))
  const profile = computed<GuestProfile | null>(() => (demo.value
    ? { handle: demo.value.handle, name: demo.value.name, bio: demo.value.bio ?? '', photoUrl: demo.value.photoUrl, createdAt: frames.value[0]?.beatAt ?? 0 }
    : state.profile.value))

  /** Asks for a profile, unless it is on show and fresh. */
  async function open(handle: string, force = false) {
    const same = handle === state.handle.value
    if (!same) {
      Object.assign(ui, { seal: null, frame: null })
      state.handle.value = handle
      state.profile.value = null
      state.frames.value = []
    } else if (!force && (state.status.value === 'loading' || (state.status.value === 'ready' && Date.now() - state.at < FRESH_MS))) {
      return
    }
    if (!api.live) return
    // A reserved handle may still be somebody's (the team's).
    const bad = handleError(handle)
    if (bad && bad !== 'handle_reserved') {
      state.status.value = 'missing'
      return
    }
    // What is on show stays while it is asked for again.
    if (!same || state.status.value !== 'ready') state.status.value = 'loading'
    try {
      const p = await api.profiles.get(handle)
      if (state.handle.value !== handle) return
      state.profile.value = { handle: p.handle, name: p.name, bio: p.bio, photoUrl: p.photoUrl, createdAt: Date.parse(p.createdAt) }
      state.frames.value = profileFrames(p)
      state.status.value = 'ready'
      state.at = Date.now()
    } catch (err) {
      if (state.handle.value !== handle) return
      if (err instanceof ApiError && err.status === 404) state.status.value = 'missing'
      else if (state.status.value !== 'ready') state.status.value = 'error'
    }
  }

  /** Another page of the same profile: the address is replaced, as the book's other bookmarks do. */
  function go(page: GuestPage) {
    navigateTo({ query: guestQuery(route.query, state.handle.value, page) as Q }, { replace: true })
  }
  function pickSeal(id: TagId) {
    ui.seal = id
    go('medals')
  }
  function pickFrame(id: number) {
    ui.frame = id
    go('frames')
  }
  /** The book closes and the wall flies to the frame. */
  function flyTo(f: Pick<WallFrame, 'id' | 'number'>) {
    flyAfresh()
    navigateTo({ path: '/', query: f.number ? { n: String(f.number) } : { frame: String(f.id) } })
  }
  /** The book closes and the wall flies to every frame in turn. */
  function flyThrough() {
    const tour = tourLink(frames.value)
    if (!tour) return
    flyAfresh()
    navigateTo(tour)
  }

  return {
    asked, handle: computed(() => state.handle.value), status, profile, frames,
    seals: computed(() => sealsOf(frames.value, milestones.value)),
    /** The visitor's own, seen as everybody sees it. */
    mine: computed(() => !!profile.value && me.profile.value?.handle === profile.value.handle),
    ui, open, go, pickSeal, pickFrame, flyTo, flyThrough,
  }
}

export type GuestBook = ReturnType<typeof useGuestBook>
