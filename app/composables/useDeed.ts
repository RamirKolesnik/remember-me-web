import type { WallFrame } from '~/composables/useWall'
import { emptyDraft, type Draft } from '~/shared/draft'
import { rememberMine } from '~/shared/mine'
import { HEART_MARK, isSigned, type Stroke } from '~/shared/signature'

/** A deed that has been paid for: what the scroll shows under its seal. */
export interface SignedDeed {
  frame: WallFrame
  gift: boolean
  photo: string | null
  /** What was paid, in cents; null when this browser does not know. */
  price: number | null
  signature: readonly Stroke[]
}

// One deed is sealed at a time in a tab: the deed, the frame's flight that
// waits for it, and the frame whose deed was ready before its flight.
const signed = shallowRef<SignedDeed | null>(null)
let settle: ((sealed: boolean) => void) | null = null
let ready: number | null = null

function put(frame: WallFrame, d: Pick<Draft, 'photo' | 'price' | 'signature'> | null) {
  signed.value = {
    frame,
    gift: frame.gift === 'wrapped',
    photo: d?.photo ?? frame.photoUrl,
    price: d?.price ?? null,
    signature: d && isSigned(d.signature) ? d.signature : HEART_MARK,
  }
}

function over(sealed: boolean) {
  const done = settle
  settle = null
  if (sealed && !done) ready = signed.value?.frame.id ?? null
  signed.value = null
  done?.(sealed)
}

/**
 * The deed once it is paid for (27.12.2026): the scroll (PurchaseScroll.vue)
 * shows it filled in and signed and stamps a seal on it, whether the wall has
 * loaded yet or not; the scroll rolls up and goes, and only then does the
 * finale put the frame on the wall (useWallFlights waits for `seal`).
 */
export function useDeed() {
  const draft = useDraft()
  const me = useMe()

  /**
   * The payment is through: the deed is kept to be sealed and the draft is done
   * with. The wall opens on the frame next (finaleLink) and seals it.
   */
  function paid(frame: WallFrame) {
    put(frame, draft.value)
    draft.value = emptyDraft()
    // A gift is not the buyer's: it belongs to whoever opens it. Their own frame is
    // remembered in this browser, so the wall marks it "You".
    if (frame.gift !== 'wrapped') rememberMine(frame.id)
    void me.load(true)
  }

  /**
   * True once the frame's deed is sealed and the scroll is gone; at once when
   * that was over before the wall had loaded. A frame this tab did not just buy
   * (/?n=…&mine=1 opened again) has a deed too, written from the frame itself.
   */
  function seal(frame: WallFrame): Promise<boolean> {
    settle?.(false)
    settle = null
    const before = ready === frame.id
    ready = null
    if (before) return Promise.resolve(true)
    if (signed.value?.frame.id !== frame.id) put(frame, null)
    return new Promise((resolve) => { settle = resolve })
  }

  return {
    signed, paid, seal,
    /** The scroll has rolled up over the sealed deed. */
    sealed: () => over(true),
    /** No seal after all: the frame was not found, or the page is left. */
    drop: () => over(false),
  }
}
