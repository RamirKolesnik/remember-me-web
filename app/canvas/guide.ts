/**
 * The guide's scroll (components/GuideScroll.vue, 28.12.2026): the purchase's
 * parchment (canvas/scroll.ts), as long as all that is written on it. The page
 * itself scrolls: the sheet runs from one rod to the other as it goes. Such a
 * sheet is thousands of art pixels long, so it is cut into strips, each drawn
 * when it comes near the screen. Only sizes here, covered by
 * tests/guide.test.ts; the pictures on it are canvas/guideArt.ts.
 */
import { snapPx } from './folio.ts'
import { SCROLL } from './scroll.ts'

export const GUIDE = {
  /** A wide screen's sheet, CSS px, and the narrowest screen with the bookmarks beside it. */
  sheetPx: 860,
  marksFrom: 1100,
  /** Narrower than this it is a phone's: one column. */
  phoneBelow: 760,
  /** From the sheet's sides to the words, art px. */
  pad: 17,
  phonePad: 11,
  /** A picture beside the words, and the room between them, art px. */
  picture: 72,
  gap: 9,
  /** A strip of the sheet, art px. */
  strip: 160,
  /** A rod held at the edge of the screen: from the edge to its axis, art px (the thickest roll just fits). */
  hold: Math.ceil(SCROLL.thick / 2),
} as const

export interface GuideLayout {
  phone: boolean
  /** CSS px per art pixel. */
  k: number
  /** The sheet's width, and the width the words have, art px. */
  w: number
  words: number
  /** The bookmarks fit beside the sheet. */
  marks: boolean
}

/** How big the guide is on a screen this wide. */
export function guideLayout(vw: number, dpr = 1): GuideLayout {
  if (vw < GUIDE.phoneBelow) {
    const k = snapPx(Math.min(3, vw / 134), dpr)
    // The rods' ends run off the sides of the screen, as the deed's do.
    const w = Math.floor(vw / k) - 2 * 5
    return { phone: true, k, w, words: w - 2 * GUIDE.phonePad, marks: false }
  }
  const k = snapPx(vw >= 900 ? 4 : 3, dpr)
  const w = Math.min(Math.round(GUIDE.sheetPx / k), Math.floor((vw - 24) / k) - 2 * SCROLL.fin)
  return { phone: false, k, w, words: w - 2 * GUIDE.pad, marks: vw >= GUIDE.marksFrom }
}

/** The strips of a sheet this long: where each begins and how many rows it has, art px. */
export function strips(long: number): { from: number; rows: number }[] {
  const out: { from: number; rows: number }[] = []
  for (let from = 0; from < long; from += GUIDE.strip) out.push({ from, rows: Math.min(GUIDE.strip, long - from) })
  return out
}
