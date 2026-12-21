import type { Ref } from 'vue'
import { cellsToHeart, FRAME_SIZE, HEART, zoneOfCell, zonePrice, type ZoneId } from '~/shared/wall'
import { nearestFree, ringPick, type Cell } from '~/shared/nearby'
import { cellsAround } from '~/shared/perimeter'
import { touches } from '~/shared/community'
import { nameError as nameErrorOf, noteError as noteErrorOf, spotProblem } from '~/shared/draft'
import { buyOf, withoutBuy, type BuyMode } from '~/shared/buy'
import { unlockText } from '~/shared/news'
import type { Ghost } from '~/components/WallCanvas.vue'
import type { WallHandle } from '~/composables/useWallFlights'
import type { CommunityInfo } from '~/composables/useCommunities'
import type { ReserveSource } from '~/composables/useReserve'

/**
 * The purchase over the wall page (/?buy=…, shared/buy.ts): the book
 * (PurchaseBook.vue) shows it page by page, and while the book is folded
 * away (`placing`) the wall picks the exact cell. The details live in the
 * draft (sessionStorage), so they survive the trip to the payment page.
 */
export function usePurchase(wall: Ref<WallHandle | null>) {
  const route = useRoute()
  const api = useApi()
  const draft = useDraft()
  const { frames, frameAt, isFree, load, status } = useWall()
  const { pricing, refresh: refreshPricing } = usePricing()
  const photo = usePhotoUpload()

  /** What the address asks for; null while the book is closed. */
  const ask = computed(() => buyOf(route.query))
  const open = computed(() => ask.value !== null)
  // The bookmark: the address says, or the draft when it does not (back from the payment page).
  const mode = computed<BuyMode>(() => ask.value?.mode ?? (draft.value.gift ? 'gift' : 'me'))
  watch([open, mode], ([o, m]) => { if (o) draft.value.gift = m === 'gift' }, { immediate: true })
  // Fresh data when it opens: other people may have bought or held spots meanwhile.
  watch(open, (o) => { if (o) load(true) })

  /** The other bookmark: the address is the one source, the book follows it. */
  function setMode(m: BuyMode) {
    if (m === mode.value) return
    navigateTo({ query: { ...route.query, buy: m } }, { replace: true })
  }
  function close() {
    navigateTo({ query: withoutBuy(route.query) as Record<string, string> }, { replace: true })
  }

  // The details (For me): photo, name, note.
  const nameError = computed(() => nameErrorOf(draft.value.name))
  const noteError = computed(() => noteErrorOf(draft.value.note))
  // A gift needs none: its recipient adds the photo, name and note.
  const detailsReady = computed(() => mode.value === 'gift' || (photo.state.value === 'ok' && (!api.live || !!draft.value.photoKey) &&
    !nameError.value && !noteError.value))

  /** Can the cell be bought now: on the wall, outside the heart, open, free? */
  const freeOpen = (x: number, y: number) => spotProblem(x, y, pricing.value, isFree(x, y, FRAME_SIZE)) === null

  // The chosen cell, the one under the pointer while placing, and whether the
  // book is folded away so the wall can pick.
  const spot = ref<Cell | null>(null)
  const hover = ref<Cell | null>(null)
  const placing = ref(false)

  // "Claim a spot nearby": the frame it came from.
  const near = computed(() => ask.value?.near ?? null)
  // frameAt reads an index that is not reactive: depend on the loaded frames too.
  const nearFrame = computed(() => {
    void frames.value
    void status.value
    return near.value ? frameAt(near.value.x, near.value.y) : null
  })

  // "Join this community" (?join=<id>): the free cells round its edge. And
  // "Claim a spot nearby" on a member: the same community, by its frame.
  const { info: communityInfo, membersOf } = useCommunities()
  const joinId = computed(() => ask.value?.join ?? null)
  const communityId = computed(() => joinId.value ?? nearFrame.value?.community ?? null)
  const community = ref<CommunityInfo | null>(null)
  watch(communityId, async (id) => {
    community.value = null
    if (!id) return
    const c = await communityInfo(id)
    if (communityId.value === id) community.value = c
  }, { immediate: true })
  const memberCells = computed(() => {
    void frames.value
    return communityId.value ? membersOf(communityId.value).map((f) => ({ x: f.x, y: f.y })) : []
  })
  const memberSet = computed(() => new Set(memberCells.value.map((c) => `${c.x},${c.y}`)))
  /** Does the chosen spot touch the community (and so join it)? Null with no community. */
  const joins = computed(() => {
    const p = spot.value
    if (!p || !communityId.value || !memberCells.value.length) return null
    return touches(p.x, p.y, (x, y) => memberSet.value.has(`${x},${y}`))
  })

  /** Free cells to point out on the wall: round the community, or next to the frame. */
  const suggestions = computed<Cell[]>(() => {
    if (!open.value || status.value !== 'ready') return []
    if (joinId.value) {
      const head = community.value?.head
      if (!memberCells.value.length) return []
      return cellsAround(memberCells.value, freeOpen, head ? { x: head.x, y: head.y } : memberCells.value[0]!)
    }
    const c = near.value
    return c ? nearestFree(c.x, c.y, freeOpen, 8) : []
  })

  // Each link brings its own spot: the cell picked on the wall ("Claim this
  // spot"), or the closest free one next to the frame or the community. One
  // the visitor picks themselves is never replaced.
  const askKey = computed(() => {
    const a = ask.value
    return a ? JSON.stringify([a.at, a.near, a.join]) : ''
  })
  let seededFor = ''
  watch([askKey, suggestions], ([key, list]) => {
    if (!key) {
      seededFor = ''
      spot.value = null
      hover.value = null
      placing.value = false
      return
    }
    if (seededFor === key) return
    const a = ask.value!
    if (a.at) spot.value = a.at
    else if (a.near || a.join) {
      spot.value = list[0] ?? null
      if (!list.length) return // the wall is still loading
    } else spot.value = null
    seededFor = key
  }, { immediate: true })

  const zone = computed(() => (spot.value ? zoneOfCell(spot.value.x, spot.value.y) : null))
  /** Where the chosen spot's zone stands: price now, next price, how many left. */
  const zoneNow = computed(() => (zone.value && pricing.value ? zonePrice(pricing.value, zone.value.id) : null))
  const problem = computed(() => {
    const p = spot.value
    if (!p) return null
    void frames.value
    switch (spotProblem(p.x, p.y, pricing.value, status.value === 'ready' ? isFree(p.x, p.y, FRAME_SIZE) : null)) {
      case 'out_of_bounds': return 'That spot is off the wall.'
      case 'heart_not_for_sale': return "The heart isn't sold on the site — pick a spot around it."
      case 'zone_closed': return `This ring isn't on sale yet. ${unlockText(pricing.value!, zoneOfCell(p.x, p.y).wave)}.`
      case 'spot_taken': return 'Someone is already there — pick a free spot.'
      default: return null
    }
  })
  /** In cents; null until a spot that can be bought is chosen. */
  const price = computed(() => (spot.value && !problem.value && zoneNow.value ? zoneNow.value.priceCents : null))
  /** Close to the next step: under a fiftieth of the zone left at this price. */
  const hot = computed(() => {
    const z = zoneNow.value
    return !!z && z.nextPriceCents !== null && z.leftAtPrice <= z.zone.capacity / 50
  })
  /** Cells between the frame and the edge of the heart's glow. */
  const distance = computed(() => (spot.value ? cellsToHeart(spot.value.x, spot.value.y, FRAME_SIZE) : 0))

  const { reserve: hold, busy, error: payError, code: payCode, heldCheckout, demoHeld } = useReserve()

  function choose(cell: Cell) {
    spot.value = cell
    seededFor = askKey.value
    demoHeld.value = false
    refreshPricing()
  }

  /** "Pick a ring": its free cell closest to the heart. False when it has none (or the wall is not loaded yet). */
  function pickRing(id: ZoneId): boolean {
    if (status.value !== 'ready') return false
    if (zone.value?.id === id && !problem.value) return true
    const c = ringPick(id, freeOpen)
    if (c) choose(c)
    return !!c
  }

  /** "Pick the exact cell on the wall": the book folds away, the wall flies to the spot. */
  function fold() {
    placing.value = true
    hover.value = null
    const c = spot.value
    if (c) wall.value?.centerOn(c.x + 0.5, c.y + 0.5, 40)
    else wall.value?.centerOn(HEART.cx, HEART.cy, 16)
  }
  function unfold() {
    placing.value = false
    hover.value = null
  }
  /** Arrow keys on the wall move the chosen cell. */
  function nudge(d: { dx: number; dy: number }) {
    const base = spot.value ?? { x: HEART.x + HEART.w + 2, y: Math.round(HEART.cy) }
    choose({ x: base.x + d.dx, y: base.y + d.dy })
    hover.value = null
  }

  const ghost = computed<Ghost | null>(() => {
    if (!placing.value) return null
    const p = hover.value ?? spot.value
    return p ? { x: p.x, y: p.y, size: FRAME_SIZE, valid: freeOpen(p.x, p.y) } : null
  })

  // Where the buyer came from: the community's head ("Join") or the frame next to it ("nearby").
  const source = computed<ReserveSource | null>(() => {
    if (joinId.value && community.value) return { kind: 'community', frameId: community.value.head.id }
    if (nearFrame.value) return { kind: 'nearby', frameId: nearFrame.value.id }
    return null
  })
  const human = ref(false)
  const canPay = computed(() => detailsReady.value && price.value !== null && human.value)
  /** Holds the spot and goes to the payment page (demo: only pretends). */
  function pay() {
    if (!canPay.value || !spot.value || busy.value) return
    hold(spot.value, source.value)
  }

  return {
    ask, open, mode, setMode, close,
    draft, photo, nameError, noteError, detailsReady,
    spot, hover, placing, ghost, suggestions, choose, pickRing, fold, unfold, nudge,
    nearFrame, joinId, communityId, community, joins,
    zone, zoneNow, problem, price, hot, distance, pricing,
    human, canPay, pay, busy, payError, payCode, heldCheckout, demoHeld,
    wallReady: computed(() => status.value === 'ready'),
  }
}

export type Purchase = ReturnType<typeof usePurchase>
