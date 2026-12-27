// The signature on the deed (components/SignaturePad.vue, 27.12.2026): what the
// buyer writes with the mouse or a finger, as strokes of a pen in the pad's own
// units, so it looks the same on every screen. Whoever cannot draw, or does
// not want to, leaves a mark instead, as people who could not write did: a
// heart. It is a gesture, not a legal signature: it never leaves this browser
// (the draft, shared/draft.ts), only the deed shows it.

/** The pad in units; the shortest ink that counts as a signature, and the most points kept. */
export const SIGN = { w: 240, h: 60, min: 30, points: 1500 } as const

/** One line of the pen: x0, y0, x1, y1, … in whole units. */
export type Stroke = number[]

/** Closer than this to the last point a new one is left out. */
const STEP = 1.5

/** Adds a point to the pen's line, kept on the pad; false when it is too close to the last one to matter. */
export function addPoint(stroke: Stroke, x: number, y: number): boolean {
  const px = Math.round(Math.min(SIGN.w, Math.max(0, x))), py = Math.round(Math.min(SIGN.h, Math.max(0, y)))
  const n = stroke.length
  if (n && Math.hypot(px - stroke[n - 2]!, py - stroke[n - 1]!) < STEP) return false
  stroke.push(px, py)
  return true
}

export const pointsOf = (strokes: readonly Stroke[]) => strokes.reduce((s, k) => s + k.length / 2, 0)

/** The length of all the ink, in units. */
export function inkLength(strokes: readonly Stroke[]): number {
  let len = 0
  for (const s of strokes) for (let i = 2; i < s.length; i += 2) len += Math.hypot(s[i]! - s[i - 2]!, s[i + 1]! - s[i - 1]!)
  return len
}

/** Is that a signature: more than a dot or a slip of the hand? */
export const isSigned = (strokes: readonly Stroke[]) => inkLength(strokes) >= SIGN.min

/** The ink as far as the pen has come, 0..1 of its length: a mark that draws itself. */
export function inkTo(strokes: readonly Stroke[], k: number): Stroke[] {
  let left = inkLength(strokes) * k
  const out: Stroke[] = []
  for (const s of strokes) {
    if (left <= 0) break
    const part: Stroke = s.slice(0, 2)
    for (let i = 2; i < s.length && left > 0; i += 2) {
      const dx = s[i]! - s[i - 2]!, dy = s[i + 1]! - s[i - 1]!, d = Math.hypot(dx, dy), q = d > left ? left / d : 1
      part.push(s[i - 2]! + dx * q, s[i - 1]! + dy * q)
      left -= d
    }
    out.push(part)
  }
  return out
}

/** A signature as the browser kept it; anything that is not one is an empty pad. */
export function parseSignature(v: unknown): Stroke[] {
  if (!Array.isArray(v)) return []
  const ok = v.every((s) => Array.isArray(s) && s.length >= 2 && s.length % 2 === 0
    && s.every((n, i) => typeof n === 'number' && n >= 0 && n <= (i % 2 ? SIGN.h : SIGN.w)))
  return ok && pointsOf(v) <= SIGN.points ? v : []
}

type P = readonly [number, number]
/** A curve of the pen through these points (cubic, two handles each), a point every few units. */
function curve(from: P, ...rest: readonly (readonly [P, P, P])[]): Stroke {
  const s: Stroke = []
  let a = from
  addPoint(s, ...a)
  for (const [b, c, d] of rest) {
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, u = 1 - t
      const at = (j: 0 | 1) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j]
      addPoint(s, at(0), at(1))
    }
    a = d
  }
  return s
}

/** The mark: a heart in two strokes of the pen, a little crooked. */
export const HEART_MARK: readonly Stroke[] = [
  curve([119, 19], [[114, 5], [92, 4], [91, 19]], [[90, 32], [109, 41], [122, 53]]),
  curve([117, 20], [[121, 4], [146, 3], [148, 18]], [[149, 31], [131, 40], [117, 54]]),
]

/** Is it the mark, untouched? The pen then starts on a clean pad. */
export const isMark = (strokes: readonly Stroke[]) =>
  strokes.length === HEART_MARK.length && strokes.every((s, i) => s.length === HEART_MARK[i]!.length && s.every((n, j) => n === HEART_MARK[i]![j]))
