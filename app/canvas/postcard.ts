/**
 * The share postcard (components/SharePostcard.vue), 27.12.2026: a frame's
 * 9:16 story picture in a pewter frame on a leather folio, the buttons to post
 * it beside it (a phone: under it, on a sheet from the bottom). It slides out
 * over the wall by itself when the purchase finale is over (the owner's pick of
 * three), and over the book from the profile's Frames. Sizes only, pure and
 * covered by tests/postcard.test.ts: the leather and the frame are the card's
 * (canvas/folio.ts, canvas/frameCard.ts).
 */
import { CARD } from './frameCard.ts'
import { snapPx } from './folio.ts'

/** The postcard's measures, art pixels unless named. */
export const POSTCARD = {
  /** Wide screens: from the cover's edges to what is on its page, clear of the page's own red frame. */
  side: 16,
  top: 17,
  bottom: 21,
  /** Wide screens: from the picture's frame to the words. */
  gap: 9,
  /** Wide screens, CSS px: the words' column, and the room kept round the folio. */
  wordsPx: 300,
  marginPx: 24,
  /** The picture's height: the largest, and the smallest a short screen shrinks it to. */
  tall: { max: 144, min: 72 },
  phoneTall: { max: 156, min: 64 },
  /** A phone: a strip of the wall stays above the sheet, CSS px. */
  phoneMinTop: 28,
} as const

/** The picture's width for its height, 9:16. */
export const storyWide = (tall: number) => Math.round((tall * 9) / 16)

export interface PostcardLayout {
  /** CSS px per art pixel. */
  k: number
  /** The folio, art pixels, and its top-left corner, CSS px on whole device pixels. */
  w: number
  h: number
  left: number
  top: number
  /** From the folio's edges to what is on its page, art pixels. */
  pad: { side: number; top: number; bottom: number }
  /** The picture, art pixels. */
  pic: { w: number; h: number }
}

/**
 * The folio in the middle of a wide screen, or a phone's sheet from the
 * bottom, for words `wordsPx` CSS px tall: the picture as big as fits, down to
 * its smallest; past that the words scroll. `safePx`: the phone's safe area at
 * the bottom.
 */
export function postcardLayout(vw: number, vh: number, dpr = 1, phone = false, wordsPx = 0, safePx = 0): PostcardLayout {
  const snap = (v: number) => Math.round(v * dpr) / dpr
  const rails = 2 * CARD.rail
  if (phone) {
    const k = snapPx(Math.min(3, (vw - 6) / 128), dpr)
    const w = Math.floor((vw - 6) / k)
    const pad = { side: CARD.side, top: CARD.phoneTop, bottom: CARD.phoneBottom + Math.ceil(safePx / k - 1e-6) }
    const maxH = Math.floor((vh - POSTCARD.phoneMinTop) / k) + CARD.phoneUnder
    const words = Math.ceil(wordsPx / k - 1e-6)
    const across = w - 2 * pad.side - rails
    const { max, min } = POSTCARD.phoneTall
    const room = Math.min(maxH - pad.top - pad.bottom - rails - words, Math.floor((across * 16) / 9))
    const tall = Math.max(min, Math.min(max, room))
    const h = Math.min(maxH, pad.top + tall + rails + words + pad.bottom)
    return { k, w, h, left: snap((vw - w * k) / 2), top: snap(vh - (h - CARD.phoneUnder) * k), pad, pic: { w: storyWide(tall), h: tall } }
  }
  const k = snapPx(vh >= 700 ? 4 : 3, dpr)
  const pad = { side: POSTCARD.side, top: POSTCARD.top, bottom: POSTCARD.bottom }
  const maxH = Math.floor((vh - 2 * POSTCARD.marginPx) / k)
  // Everything but the picture, across.
  const rest = 2 * pad.side + rails + POSTCARD.gap + Math.ceil(POSTCARD.wordsPx / k)
  const across = Math.floor((vw - 2 * POSTCARD.marginPx) / k) - rest
  const { max, min } = POSTCARD.tall
  const tall = Math.max(min, Math.min(max, maxH - pad.top - pad.bottom - rails, Math.floor((across * 16) / 9)))
  const pic = { w: storyWide(tall), h: tall }
  const w = rest + pic.w
  const h = Math.min(maxH, pad.top + Math.max(tall + rails, Math.ceil(wordsPx / k - 1e-6)) + pad.bottom)
  return { k, w, h, left: snap((vw - w * k) / 2), top: snap((vh - h * k) / 2), pad, pic }
}
