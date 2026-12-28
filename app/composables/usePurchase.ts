import type { Ref } from 'vue'
import { FRAME_SIZE, HEART, zoneOfCell, zonePrice, type ZoneId } from '~/shared/wall'
import { nearestFree, ringPick, type Cell } from '~/shared/nearby'
import { cellsAround } from '~/shared/perimeter'
import { touches } from '~/shared/community'
import { cellChoice, deedGaps } from '~/shared/deed'
import { neighbourOf } from '~/shared/found'
import { nameError as nameErrorOf, noteError as noteErrorOf, spotProblem } from '~/shared/draft'
import { isSigned, type Stroke } from '~/shared/signature'
import { buyOf, withoutBuy, type BuyAsk, type BuyMode } from '~/shared/buy'
import { unlockText } from '~/shared/news'
import type { Ghost } from '~/components/WallCanvas.vue'
import type { WallHandle } from '~/composables/useWallFlights'
import type { CommunityInfo } from '~/composables/useCommunities'
import type { WallFrame } from '~/composables/useWall'
import type { ReserveSource } from '~/composables/useReserve'

/**
 * The purchase over the wall page (/?buy=…, shared/buy.ts): a deed on one
 * sheet of parchment (PurchaseScroll.vue), rolled up at the edge of the screen
 * while the wall picks the exact cell (`placing`). What is written on it lives
 * in the draft (sessionStorage), so it survives the trip to the payment page.
 */
export function usePurchase(wall: Ref<WallHandle | null>) {
  const route = useRoute()
  const draft = useDraft()
  const { frames, frameAt, isFree, load, status } = useWall()
  const { pricing, refresh: refreshPricing } = usePricing()
  const photo = usePhotoUpload()

  /** What the address asks for; null while the deed is put away. */
  const ask = computed(() => buyOf(route.query))
  const open = computed(() => ask.value !== null)
  /** The same, still there while the deed rolls up with its address already gone: nothing on it may change then. */
  const asked = computed<BuyAsk | null>((last) => ask.value ?? last ?? null)
  // For me or a gift: the address says, or the draft when it does not (back from the payment page).
  const mode = computed<BuyMode>(() => ask.value?.mode ?? (draft.value.gift ? 'gift' : 'me'))
  watch([open, mode], ([o, m]) => { if (o) draft.value.gift = m === 'gift' }, { immediate: true })
  // Fresh data when it opens: other people may have bought or held spots meanwhile.
  watch(open, (o) => { if (o) load(true) })

  /** The other ribbon: the address is the one source, the deed follows it. */
  async function setMode(m: BuyMode) {
    if (m !== mode.value) await navigateTo({ query: { ...route.query, buy: m } }, { replace: true })
  }
  function close() {
    navigateTo({ query: withoutBuy(route.query) as Record<string, string> }, { replace: true })
  }

  const nameError = computed(() => nameErrorOf(draft.value.name))
  const noteError = computed(() => noteErrorOf(draft.value.note))

  /** Can the cell be bought now: on the wall, outside the heart, open, free? */
  const freeOpen = (x: number, y: number) => spotProblem(x, y, pricing.value, isFree(x, y, FRAME_SIZE)) === null

  // The chosen cell (the draft keeps it: back from the payment page it is still
  // there), the one under the pointer while placing, and whether the deed is
  // rolled up so the wall can pick.
  const spot = computed<Cell | null>({ get: () => draft.value.spot, set: (c) => { draft.value.spot = c } })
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
  // the visitor picks themselves is never replaced; a plain link leaves the
  // draft's as it is.
  const askKey = computed(() => {
    const a = ask.value
    return a ? JSON.stringify([a.at, a.near, a.join]) : ''
  })
  let seededFor = ''
  watch([askKey, suggestions], ([key, list]) => {
    if (!key) {
      seededFor = ''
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
    }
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
      case 'out_of_bounds': return 'That cell is off the wall.'
      case 'heart_not_for_sale': return "The heart isn't sold on the site. Choose a cell around it."
      case 'zone_closed': return `This ring isn't on sale yet. ${unlockText(pricing.value!, zoneOfCell(p.x, p.y).wave)}.`
      case 'spot_taken': return 'Someone is already there. Choose a free cell.'
      default: return null
    }
  })
  /** In cents; null until a spot that can be bought is chosen. */
  const price = computed(() => (spot.value && !problem.value && zoneNow.value ? zoneNow.value.priceCents : null))

  const { reserve: hold, forget, busy, error: payError, code: payCode, heldCheckout, demoHeld } = useReserve()
  /** The cell went to somebody else while the deed was being filled in. */
  const lost = computed(() => demoHeld.value || payCode.value === 'spot_taken' || payCode.value === 'zone_closed')
  /** Whether the deed lets the buyer change the cell: not one they clicked on the wall. */
  const choice = computed(() => cellChoice(asked.value, spot.value, !problem.value && !lost.value))

  function choose(cell: Cell) {
    spot.value = cell
    seededFor = askKey.value
    if (lost.value) forget()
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

  /** "Choose a cell on the wall": the deed rolls up, the wall flies to the spot. */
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

  // "Settle with": the cell chosen touches somebody's frame, and no link says
  // whom the buyer came to. They join that frame's group only by ticking it
  // (the owner's pick, 27.12.2026: nobody merges by accident); another cell asks again.
  const neighbour = computed<WallFrame | null>(() => {
    void frames.value
    const p = spot.value
    if (!p || problem.value || mode.value === 'gift' || joinId.value || near.value || status.value !== 'ready') return null
    return neighbourOf(p, frameAt)
  })
  /** Whom it says: the community's name, or the frame's. */
  const settleName = ref('')
  watch(neighbour, async (f) => {
    settleName.value = f?.name ?? ''
    if (!f?.community) return
    const c = await communityInfo(f.community)
    if (c && neighbour.value?.id === f.id) settleName.value = c.name
  }, { immediate: true })
  const settle = ref(false)
  watch(() => neighbour.value?.id, () => { settle.value = false })

  // Where the buyer came from: the community's head ("Join"), the frame next to it ("nearby"), or the neighbour they settle with.
  const source = computed<ReserveSource | null>(() => {
    if (joinId.value && community.value) return { kind: 'community', frameId: community.value.head.id }
    if (nearFrame.value) return { kind: 'nearby', frameId: nearFrame.value.id }
    return settle.value && neighbour.value ? { kind: 'nearby', frameId: neighbour.value.id } : null
  })
  // The signature stands in for a ticked box: a gesture of the buyer's own before the payment.
  const signature = computed<Stroke[]>({ get: () => draft.value.signature, set: (s) => { draft.value.signature = s } })
  /** What the deed still lacks, first things first. */
  const gaps = computed(() => deedGaps({
    gift: mode.value === 'gift',
    photo: photo.state.value === 'ok',
    nameError: nameError.value,
    noteError: noteError.value,
    spot: price.value !== null,
    signed: isSigned(signature.value),
  }))
  /** Holds the spot and goes to the payment page (demo: only pretends). "Pay" is off while the deed lacks anything. */
  function pay() {
    if (busy.value || gaps.value.length || !spot.value) return
    draft.value.price = price.value
    void hold(spot.value, source.value)
  }

  return {
    asked, open, mode, setMode, close,
    draft, photo, nameError, noteError, signature,
    spot, hover, placing, ghost, suggestions, choose, pickRing, fold, unfold, nudge,
    nearFrame, joinId, communityId, community, joins,
    neighbour, settle, settleName,
    zone, problem, price, pricing, choice, lost,
    gaps, pay, busy, payError, heldCheckout, demoHeld,
    wallReady: computed(() => status.value === 'ready'),
  }
}

export type Purchase = ReturnType<typeof usePurchase>
