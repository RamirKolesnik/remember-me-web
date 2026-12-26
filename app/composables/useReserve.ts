import { ApiError } from '~/composables/useApi'
import { rememberGift } from '~/shared/gifts'
import { rememberMine } from '~/shared/mine'
import { demoFrame, saveDemoBuy } from '~/shared/demoBuys'
import type { SourceKind } from '~/shared/community'

/** The frame that brought the buyer: "Claim a spot nearby" or "Join this community" on it. */
export interface ReserveSource { kind: SourceKind; frameId: number }

const RESERVE_ERRORS: Record<string, string> = {
  spot_taken: 'Someone just took that spot. Pick another one.',
  out_of_bounds: 'That spot is off the wall.',
  heart_not_for_sale: "The heart isn't sold on the site — pick a spot around it.",
  zone_closed: "This ring isn't on sale yet — pick a spot in the open part of the wall.",
  links_not_allowed: "Links aren't allowed in the name or note.",
  unknown_photo: 'Your photo expired. Upload it again.',
  name_required: 'Add a name.',
  captcha_failed: 'Captcha check failed. Try again.',
  payments_unavailable: "Payments aren't available right now.",
}

/**
 * Holds a spot and sends the buyer to the payment page: the last step of a
 * purchase, from the spot step or, when the spot was picked on the wall
 * first, straight from the details form. The frame (or the gift) belongs to
 * this browser's owner key.
 */
export function useReserve() {
  const api = useApi()
  const draft = useDraft()
  const { load, frames, addFrames } = useWall()
  const busy = ref(false)
  const error = ref<string | null>(null)
  /** The code of the last error ('spot_taken', …), for pages that react to it. */
  const code = ref<string | null>(null)
  /** Checkout of a hold this visitor already has. */
  const heldCheckout = ref<string | null>(null)
  /** Demo site: the spot could not be placed (taken meanwhile). */
  const demoHeld = ref(false)

  async function reserve(cell: { x: number; y: number }, source?: ReserveSource | null) {
    if (busy.value) return
    error.value = null
    code.value = null
    heldCheckout.value = null
    if (!api.live) {
      // Demo site: no checkout, the frame goes straight on the demo wall.
      const d = draft.value
      const frame = demoFrame({ x: cell.x, y: cell.y, name: d.name, note: d.note, photo: d.photo, gift: d.gift }, frames.value)
      if (!addFrames([frame]).length) {
        demoHeld.value = true
        return
      }
      saveDemoBuy(frame)
      if (!frame.gift) rememberMine(frame.id)
      await navigateTo({ path: '/immortalize/done', query: { id: String(frame.id) } })
      return
    }
    busy.value = true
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
        error.value = 'You already have a spot on hold. Finish paying for it or cancel it first.'
        heldCheckout.value = err instanceof ApiError && typeof err.body.checkoutUrl === 'string' ? err.body.checkoutUrl : null
        return
      }
      error.value = RESERVE_ERRORS[c] ?? "Couldn't reserve the spot. Try again."
      if (c === 'spot_taken') load(true)
    }
  }

  return { reserve, busy, error, code, heldCheckout, demoHeld }
}
