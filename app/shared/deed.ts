// Pure rules of the deed, the purchase as an old contract on one sheet of
// parchment (components/PurchaseScroll.vue and PurchaseDeed.vue, the owner's
// idea of 27.12.2026): what it still lacks before it can be paid for, and how
// much of its cell the buyer can still change on it. What is on the scroll and
// when: usePurchase, useDeed.

import type { BuyAsk } from './buy.ts'
import type { Cell } from './nearby.ts'

/** What a deed can lack, in the order it is filled in. */
export type DeedGap = 'name' | 'photo' | 'note' | 'spot' | 'signature'

export interface DeedState {
  gift: boolean
  /** The photo is chosen, passed moderation and is uploaded. */
  photo: boolean
  nameError: string
  noteError: string
  /** A cell that can be bought is chosen. */
  spot: boolean
  signed: boolean
}

/** What is still to be done, first things first; empty: it can be paid for. A gift's face and words are up to whoever opens it. */
export function deedGaps(d: DeedState): DeedGap[] {
  const gaps: DeedGap[] = []
  if (!d.gift) {
    if (d.nameError) gaps.push('name')
    if (!d.photo) gaps.push('photo')
    if (d.noteError) gaps.push('note')
  }
  if (!d.spot) gaps.push('spot')
  if (!d.signed) gaps.push('signature')
  return gaps
}

/** What each is called under "Pay", which is off until there are none: "Still needed: name, photo". */
export const GAP_NAMES: Readonly<Record<DeedGap, string>> = {
  name: 'name', photo: 'photo', note: 'description', spot: 'cell', signature: 'signature',
}

/**
 * How much of the cell the buyer can change on the deed. `set`: they clicked
 * it on the wall ("Claim this spot"), the deed only shows it. `near`: a link
 * found it next to a frame or a community; another one is picked on the wall.
 * `open`: they came without one (the header's button), so a ring picks it too.
 */
export type CellChoice = 'set' | 'near' | 'open'

/** `ok`: the cell can still be bought. One that is lost is the buyer's to change, wherever it came from. */
export function cellChoice(ask: Pick<BuyAsk, 'at' | 'near' | 'join'> | null, spot: Cell | null, ok: boolean): CellChoice {
  if (!ask || !spot || !ok) return 'open'
  if (ask.at) return ask.at.x === spot.x && ask.at.y === spot.y ? 'set' : 'open'
  return ask.near || ask.join ? 'near' : 'open'
}
