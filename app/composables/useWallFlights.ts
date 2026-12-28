import type { Ref } from 'vue'
import { isHeart } from '~/shared/wall'
import { fromApi, type WallFrame } from '~/composables/useWall'
import type { WallView } from '~/components/WallCanvas.vue'
import type { Finale } from '~/canvas/flight'
import type { UnionGroup } from '~/canvas/union'
import type { DeedSound } from '~/canvas/heartFx'
import type { View } from '~/canvas/bench'
import type { Room } from '~/canvas/camera'
import { afterFinale, finaleOf, tourNumbers } from '~/shared/wallPage'
import type { Panels } from '~/composables/usePanels'

/** What WallCanvas exposes to the page (its defineExpose). */
export type WallHandle = {
  zoomBy: (f: number) => void
  centerOn: (x: number, y: number, s?: number) => void
  centerOnHeart: () => void
  fitZone: (id: number) => void
  fitBox: (x0: number, y0: number, x1: number, y1: number) => void
  /** The finale also takes the frame's face (a frame bought a moment ago may not be on the wall's list yet). */
  flyTo: (f: { id?: number | null; x: number; y: number; size: number } & Partial<Pick<WallFrame, 'number' | 'color' | 'ink' | 'initials' | 'photoUrl'>>, finale?: Finale) => Promise<boolean>
  /** The finale of a community just named (canvas/union.ts), its frames with the head's first; true once it is over. */
  unite: (group: UnionGroup) => Promise<boolean>
  /** A phone's card covers the screen from `bottom` px down: the frame glides into the room above it (below `top`). */
  reveal: (x: number, y: number, size: number, top: number, bottom: number) => void
  /** A card leaves this room on the screen (px; the whole screen where not said): the box of cells (a community) glides into it, further out if it does not fit. */
  revealBox: (box: { x0: number; y0: number; x1: number; y1: number }, room: Partial<Room>) => void
  /** The deed's sounds and its seal's beat (PurchaseScroll.vue): the wall has the one audio and the one heart. */
  deedSound: (kind: DeedSound) => void
  benchRender: (v: View | null) => number
  viewport: () => { w: number; h: number }
}

// The frame and the tour the address last flew to, so nothing flies there again by itself.
const flown = { frame: '', tour: '' }
/** What of the address asks for a flight to a frame, and how it ends. */
const flightKey = (q: Record<string, unknown>) => `${q.n ?? ''}|${q.frame ?? ''}|${finaleOf(q)}`
/** The book is about to send the wall flying: it goes even where it has flown before. */
export function flyAfresh() {
  flown.frame = ''
  flown.tour = ''
}

/**
 * The flights over the wall page: to a frame (search, the Live tab, the toast,
 * /f/<n>), the purchase finale back from the payment (/?n=…&mine=1), a
 * profile's tour (/?tour=…) and a community's link (/?community=<id>). The
 * card opens as the flight lands; the finale waits for the deed to be sealed
 * (useDeed), and when it is over the postcard to share slides out first
 * (usePostcard), the card is there once it is closed.
 */
export function useWallFlights(wall: Ref<WallHandle | null>, view: Ref<WallView | null>, panels: Panels, addMine: (ids: number[]) => void) {
  const { status, byId, byNumber, addFrames, updateFrames } = useWall()
  const api = useApi()
  const route = useRoute()
  const { shapes: communityShapes, info: communityInfo } = useCommunities()
  const postcard = usePostcard()
  const deed = useDeed()
  onBeforeUnmount(deed.drop)

  /** Straight to a frame, no flight. */
  function show(f: WallFrame) {
    if (isHeart(f.x, f.y, f.size)) wall.value?.centerOnHeart()
    else wall.value?.centerOn(f.x + f.size / 2, f.y + f.size / 2, 48)
    panels.select(f)
  }

  function celebrateFrame(f: WallFrame) {
    panels.celebrate.value = f.id
    addMine([f.id])
    panels.notice.value = 'The gold rings are your heartbeat; the red ones come from the heart of the wall.'
  }

  /**
   * The flight to a frame (search, /f/<n>): its card opens as it lands
   * (canvas/flight.ts). A frame just bought or a gift just opened has the
   * purchase finale instead (canvas/monument.ts: it falls into its cell before
   * the heart), the gold rings and the postcard to share. A gift just bought
   * has the finale too, its chest sealed: it is not the buyer's frame, and its
   * card has the link to send. What was just bought has its deed sealed first.
   */
  async function fly(f: WallFrame, asked: Finale = 'select') {
    const finale = asked === 'birth' && f.gift === 'wrapped' ? 'gift' : asked
    const own = finale === 'birth' || finale === 'unwrap'
    panels.clearForFlight()
    // Asked for now, the picture is ready when the finale is over.
    if (own) postcard.picture(f).catch(() => { /* the postcard asks again and says so */ })
    if ((finale === 'birth' || finale === 'gift') && !(await deed.seal(f))) return
    const arrived = wall.value ? await wall.value.flyTo(f, finale) : true
    if (!arrived) return
    panels.select(f)
    if (own) {
      celebrateFrame(f)
      postcard.open(f, true)
    }
    if (finale !== 'select') settle()
  }

  /** The finale has played: the address keeps the frame alone, so a reload or a copied link does not play it again. */
  function settle() {
    const query = afterFinale(route.query)
    if (!query) return
    flown.frame = flightKey(query)
    void navigateTo({ path: route.path, query: query as Record<string, string> }, { replace: true })
  }

  /**
   * Frame #n. The wall's list is a few seconds old at best, so it may not have
   * a frame just bought, or still show a gift just opened (`opened`) as a
   * chest: then the API is asked, and the wall gets what it says.
   */
  async function frameByNumber(n: number, opened = false): Promise<WallFrame | null> {
    const f = byNumber(n)
    if (!api.live || (f && !(opened && f.gift === 'wrapped'))) return f
    try {
      const now = fromApi(await api.frames.byNumber(n))
      if (!updateFrames([now]).length) addFrames([now])
      return now
    } catch {
      return f
    }
  }

  /** Flies to frame #n. False when there is no such frame. */
  async function goToNumber(n: number, finale: Finale = 'select'): Promise<boolean> {
    const f = await frameByNumber(n, finale === 'unwrap')
    if (!f) return false
    void fly(f, finale)
    return true
  }

  /** A row of the Live tab: the same flight as the toast and search. */
  function pickLive(f: WallFrame) {
    panels.panel.value = null
    if (isHeart(f.x, f.y, f.size)) show(f)
    else void fly(byId(f.id) ?? f)
  }

  function openToast() {
    const f = panels.takeToast()
    if (f) void fly(f)
  }

  /** The community plate's head row: the head's card, the community still lit. */
  function openHead(f: WallFrame) {
    panels.communityOpen.value = false
    show(byId(f.id) ?? f)
  }

  /** The top list, Find and /?community=<id>: the flight to the head, then the plate. */
  async function flyToCommunity(id: number) {
    const c = await communityInfo(id)
    if (!c) return
    panels.clearForFlight()
    const arrived = wall.value ? await wall.value.flyTo(byId(c.head.id) ?? c.head) : true
    if (!arrived) return
    panels.openCommunity(id)
    // A big community: zoom out until all of it shows.
    const box = communityShapes.value.find((sh) => sh.id === id)?.box
    const v = view.value
    if (box && v && (box.x1 - box.x0 + 1 > v.w * 0.8 || box.y1 - box.y0 + 1 > v.h * 0.8)) {
      wall.value?.fitBox(box.x0, box.y0, box.x1, box.y1)
    }
  }

  /** Each frame in turn, its card open for a moment; closing the card or picking something else ends it. */
  async function tour(numbers: number[]) {
    for (const [i, n] of numbers.entries()) {
      const f = await frameByNumber(n)
      if (!f) continue
      panels.clearForFlight()
      const arrived = wall.value ? await wall.value.flyTo(f) : true
      if (!arrived) return
      panels.select(f)
      if (i === numbers.length - 1) return
      await new Promise((r) => setTimeout(r, 2200))
      if (panels.selected.value?.id !== f.id) return
    }
  }

  // /?n=4812 (from /f/4812) and /?frame=123 open the wall on that frame. The
  // query is watched: on a direct load it only appears after hydration. The
  // whole address is, for a flight from the book that ends where it began.
  flyAfresh()
  watch([status, wall, () => route.fullPath], ([s, w]) => {
    if (s !== 'ready' || !w) return
    const { n, frame: id } = route.query
    const finale = finaleOf(route.query)
    const key = flightKey(route.query)
    if (key === flown.frame) return
    if (Number(n) > 0) {
      flown.frame = key
      // No such frame: a deed waiting for its seal would lie open for good.
      void goToNumber(Number(n), finale).then((found) => { if (!found) deed.drop() })
      return
    }
    const f = Number(id) > 0 ? byId(Number(id)) : null
    if (f) {
      flown.frame = key
      void fly(f, finale)
    }
  }, { immediate: true })

  // /?tour=212,777,1004 (a profile's "Fly through all").
  watch([status, wall, () => route.query.tour], ([s, w, t]) => {
    if (s !== 'ready' || !w || typeof t !== 'string' || t === flown.tour) return
    flown.tour = t
    void tour(tourNumbers(t))
  }, { immediate: true })

  // /?community=<id> (a community's link).
  let communityFor = ''
  watch([status, wall, () => route.query.community], ([s, w, c]) => {
    if (s !== 'ready' || !w || typeof c !== 'string' || c === communityFor) return
    communityFor = c
    if (Number(c) > 0) void flyToCommunity(Number(c))
  }, { immediate: true })

  return { goToNumber, pickLive, openToast, openHead, flyToCommunity }
}
