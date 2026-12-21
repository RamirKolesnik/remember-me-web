// Pure rules of the purchase (the book over the wall, composables/usePurchase.ts):
// the draft's fields, the photo file, and whether a picked spot can be bought.

import { containsLink, isOpenCell, placementError, type Pricing } from './wall.ts'

export interface Draft {
  name: string
  note: string
  /** Data URL of the square, resized photo shown in previews. */
  photo: string | null
  /** Key of the uploaded photo on the API (live mode only). */
  photoKey: string | null
  /** Bought as a gift: no name, note or photo — the recipient adds them. */
  gift: boolean
}

export function emptyDraft(): Draft {
  return { name: '', note: '', photo: null, photoKey: null, gift: false }
}

/** What is wrong with the name, or '' when it will do. */
export function nameError(name: string): string {
  const n = name.trim()
  if (!n) return 'Add a name'
  if (containsLink(n)) return "Links aren't allowed"
  return ''
}

/** What is wrong with the note, or '' when it will do. */
export function noteError(note: string): string {
  return containsLink(note) ? "Links aren't allowed — an @handle is fine." : ''
}

/** "Ada Lovelace" → "AL"; nothing typed → "?". */
export function initialsOf(name: string): string {
  return name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024

/** Why a chosen file can't be the photo, checked before uploading; null when it can. */
export function photoFileError(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Use a JPG, PNG or WebP image.'
  if (file.size > PHOTO_MAX_BYTES) return 'The image is over 10 MB.'
  return null
}

export type SpotProblem = 'out_of_bounds' | 'heart_not_for_sale' | 'zone_closed' | 'spot_taken'

/**
 * Why the cell (x, y) can't be bought now, or null when it can. Without
 * prices yet a zone counts as open; `free` null means the wall isn't loaded,
 * so the cell counts as free.
 */
export function spotProblem(x: number, y: number, pricing: Pricing | null, free: boolean | null): SpotProblem | null {
  const err = placementError(x, y)
  if (err) return err
  if (pricing && !isOpenCell(x, y, pricing)) return 'zone_closed'
  if (free === false) return 'spot_taken'
  return null
}
