import type { InjectionKey } from 'vue'
import type { WallFrame } from '~/composables/useWall'
import type { GuestPage, Seal } from '~/shared/profileBook'
import type { TagId } from '~/shared/wall'

/** A frame as the profile's pages show it; the community round it is known for the visitor's own only. */
export type ShownFrame = WallFrame & { beatAt: number | null; members?: number; inGroup?: boolean }

/** The profile a page of the book shows, and how to move about in it. */
export interface ShownProfile {
  /** The visitor's own (the Profile tab); else somebody's, to read only. */
  own: boolean
  profile: ComputedRef<{ handle: string; name: string; bio: string; photoUrl: string | null; createdAt: number } | null>
  /** Oldest first. */
  frames: ComputedRef<ShownFrame[]>
  seals: ComputedRef<Seal[]>
  /** The flight to every frame in turn; null on the visitor's own. */
  flyThrough: (() => void) | null
  book: {
    ui: { seal: TagId | null; frame: number | null; community: boolean }
    go: (page: GuestPage) => void
    pickSeal: (id: TagId) => void
    pickFrame: (id: number) => void
    flyTo: (f: Pick<WallFrame, 'id' | 'number'>) => void
  }
}

const KEY: InjectionKey<ShownProfile> = Symbol('the profile shown')

/** The pages inside show the guest's profile (GuestLeaf.vue) instead of the visitor's own. */
export function provideGuest(): void {
  const guest = useGuestBook()
  provide(KEY, { own: false, profile: guest.profile, frames: guest.frames, seals: guest.seals, flyThrough: guest.flyThrough, book: guest })
}

/** The profile this page shows: the guest's, where one is provided, or the visitor's own. */
export function useShownProfile(): ShownProfile {
  const guest = inject(KEY, null)
  if (guest) return guest
  const me = useMe()
  return { own: true, profile: me.profile, frames: me.frames, seals: me.seals, flyThrough: null, book: useProfileBook() }
}
