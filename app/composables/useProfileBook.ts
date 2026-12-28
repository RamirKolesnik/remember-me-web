import type { WallFrame } from '~/composables/useWall'
import { flyAfresh } from '~/composables/useWallFlights'
import type { ProfilePic } from '~/composables/useMe'
import { withoutBuy, type BuyMode } from '~/shared/buy'
import { buyQuery, profileOf, profileQuery, type ProfilePage } from '~/shared/profileBook'
import type { TagId } from '~/shared/wall'

type Q = Record<string, string>

// What the profile's pages share while the book is open (one book per tab):
// the seal, the frame, the group (by its head's frame) and the gift picked, and
// the profile form while it is being edited.
const ui = reactive({
  seal: null as TagId | null,
  frame: null as number | null,
  group: null as number | null,
  gift: null as number | null,
  form: null as { handle: string; name: string; bio: string } | null,
  pic: { kind: 'keep' } as ProfilePic,
})

/**
 * The profile in the book (/?profile=…, shared/profileBook.ts): its pages
 * follow the address, so moving between them rewrites it. The page is
 * replaced, not pushed: Back closes the book.
 */
export function useProfileBook() {
  const route = useRoute()
  const page = computed(() => profileOf(route.query))

  function go(p: ProfilePage) {
    if (p !== 'edit') ui.form = null
    navigateTo({ query: profileQuery(route.query, p) as Q }, { replace: true })
  }
  /** The purchase, For me or a gift: the book closes and the scroll unrolls. */
  function toBuy(mode: BuyMode) {
    navigateTo({ query: buyQuery(route.query, mode) as Q }, { replace: true })
  }
  function close() {
    navigateTo({ query: withoutBuy(route.query) as Q }, { replace: true })
  }
  /** The book closes and the wall flies to the frame. */
  function flyTo(f: Pick<WallFrame, 'id' | 'number'>) {
    flyAfresh()
    navigateTo({ path: '/', query: f.number ? { n: String(f.number) } : { frame: String(f.id) } })
  }
  function pickSeal(id: TagId) {
    ui.seal = id
    go('medals')
  }
  function pickFrame(id: number) {
    ui.frame = id
    go('frames')
  }
  /** The group a frame of theirs heads or is in, by its head. */
  function pickGroup(head: number) {
    ui.group = head
    go('communities')
  }
  return { ui, page, go, toBuy, close, flyTo, pickSeal, pickFrame, pickGroup }
}
