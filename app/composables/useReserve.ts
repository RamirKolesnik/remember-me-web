import { ApiError } from '~/composables/useApi'
import { rememberGift } from '~/shared/gifts'
import { demoRoots } from '~/shared/demo'
import { demoFrame, saveDemoBuy } from '~/shared/demoBuys'
import { groupOf, readDemoGroups, writeDemoGroups } from '~/shared/demoGroups'
import type { SourceKind } from '~/shared/community'
import { finaleLink } from '~/shared/wallPage'

/** The frame that brought the buyer: "Claim a spot nearby" or "Join this community" on it. */
export interface ReserveSource { kind: SourceKind; frameId: number }

const RESERVE_ERRORS: Record<string, string> = {
  spot_taken: 'Someone just took that cell.',
  out_of_bounds: 'That cell is off the wall.',
  heart_not_for_sale: "The heart isn't sold on the site — pick a cell around it.",
  zone_closed: "This ring isn't on sale yet.",
  links_not_allowed: "Links aren't allowed in the name or note.",
  unknown_photo: 'Your photo expired. Upload it again.',
  name_required: 'Add a name.',
  captcha_failed: 'Captcha check failed. Try again.',
  payments_unavailable: "Payments aren't available right now.",
}

/**
 * Holds a spot and sends the buyer to the payment page: "Pay" on the deed. The
 * frame (or the gift) belongs to this browser's owner key.
 */
export function useReserve() {
  const api = useApi()
  const draft = useDraft()
  const deed = useDeed()
  const { load, frames, frameAt, byId, addFrames } = useWall()
  const busy = ref(false)
  const error = ref<string | null>(null)
  /** The code of the last error ('spot_taken', …), for pages that react to it. */
  const code = ref<string | null>(null)
  /** Checkout of a hold this visitor already has. */
  const heldCheckout = ref<string | null>(null)
  /** Demo site: the spot could not be placed (taken meanwhile). */
  const demoHeld = ref(false)

  // Back from the payment page with the browser's own Back, the page can wake
  // up just as it was left: still "Reserving…".
  const wake = (e: PageTransitionEvent) => { if (e.persisted) busy.value = false }
  onMounted(() => window.addEventListener('pageshow', wake))
  onBeforeUnmount(() => window.removeEventListener('pageshow', wake))

  /** What went wrong the last time is over: another cell, or another try. */
  function forget() {
    error.value = null
    code.value = null
    heldCheckout.value = null
    demoHeld.value = false
  }

  async function reserve(cell: { x: number; y: number }, source?: ReserveSource | null) {
    if (busy.value) return
    forget()
    busy.value = true
    if (!api.live) {
      // Demo site: no checkout, only a moment's wait; the frame goes straight on
      // the demo wall and the deed, still open, gets its seal.
      await new Promise((r) => setTimeout(r, 600))
      const d = draft.value
      const frame = demoFrame({ x: cell.x, y: cell.y, name: d.name, note: d.note, photo: d.photo, gift: d.gift }, frames.value)
      // Settling next to somebody, by the API's rule; a gift joins nothing.
      const root = source && !d.gift ? groupOf(cell, source.frameId, demoRoots(frames.value), frameAt) : null
      if (root) frame.community = byId(root)?.community ?? null
      if (addFrames([frame]).length) {
        saveDemoBuy(frame)
        if (root) {
          const g = readDemoGroups()
          writeDemoGroups({ ...g, roots: [...g.roots, [frame.id, root]] })
        }
        deed.paid(frame)
        await navigateTo(finaleLink(frame), { replace: true })
      } else demoHeld.value = true
      busy.value = false
      return
    }
    try {
      // The source is kept for gifts too; only a gift never joins a community.
      const from = source ? { source: source.kind, sourceFrameId: source.frameId } : {}
      const body = draft.value.gift
        ? { x: cell.x, y: cell.y, gift: true, ...from }
        : {
            x: cell.x, y: cell.y,
            name: draft.value.name.trim(), note: draft.value.note.trim(),
            ...(draft.value.photoKey ? { photoKey: draft.value.photoKey } : {}),
            ...from,
          }
      const res = await api.reserve(body)
      // The gift link works once it's paid; the gift's card shows it from here.
      if (res.giftToken) rememberGift(res.id, res.giftToken)
      window.location.href = res.checkoutUrl
    } catch (err) {
      busy.value = false
      const c = err instanceof ApiError ? String(err.body.error ?? '') : ''
      code.value = c || 'failed'
      if (c === 'hold_exists') {
        error.value = 'You already have a cell on hold. Finish paying for it or cancel it first.'
        heldCheckout.value = err instanceof ApiError && typeof err.body.checkoutUrl === 'string' ? err.body.checkoutUrl : null
        return
      }
      error.value = RESERVE_ERRORS[c] ?? "Couldn't reserve the cell. Try again."
      if (c === 'spot_taken') load(true)
    }
  }

  return { reserve, forget, busy, error, code, heldCheckout, demoHeld }
}
