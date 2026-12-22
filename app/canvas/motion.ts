/**
 * Easing and pacing for the wall: the heart's beat shape, a spring, and the
 * flight to a frame (how fast the drop moves and how close the view is along
 * the way). Pure functions, covered by tests/motion.test.ts.
 */

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Smoothstep on 0..1 (clamped). */
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }

/** A spring on 0..1 (clamped): a little past 1, then back (the purchase finale's heart and frame popping up). */
export function easeOutBack(t: number) {
  t = clamp(t, 0, 1)
  const c1 = 1.5, c3 = c1 + 1
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
}

/** Strength of the beat (0..~1.1) `dt` seconds after it started: "lub", then a softer "dub". */
export function beatShape(dt: number) {
  const g = (c: number, w: number) => Math.exp(-(((dt - c) / w) ** 2))
  return g(0.07, 0.06) + 0.55 * g(0.33, 0.07)
}

/** The first part of the way the view stays close on the drop. */
export const CLOSE_SHARE = 0.2

/** Cell size at share p of the way: from the heart in close, held, then out to the widest. */
export function wayScale(p: number, sHeart: number, sClose: number, sPeak: number) {
  if (p < CLOSE_SHARE) return Math.exp(Math.log(sHeart) + (Math.log(sClose) - Math.log(sHeart)) * smooth(p / (CLOSE_SHARE * 0.45)))
  return Math.exp(Math.log(sClose) + (Math.log(sPeak) - Math.log(sClose)) * smooth((p - CLOSE_SHARE) / (1 - CLOSE_SHARE)))
}

/** Share of the way covered at time share u of the travel (from the flight's pace table). */
export function wayAt(f: { pace: Float64Array }, u: number) {
  const P = f.pace, N = P.length - 1
  u = clamp(u, 0, 1)
  let lo = 0, hi = N
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (P[m]! < u) lo = m
    else hi = m
  }
  const span = P[hi]! - P[lo]!
  return (lo + (span > 0 ? (u - P[lo]!) / span : 0)) / N
}

/** Speeds up gently, keeps an even pace for most of the way, slows gently: never a sudden rush. */
export function cruise(t: number, edge = 0.18) {
  t = clamp(t, 0, 1)
  const v = 1 / (1 - edge) // the even pace that covers the way in time
  if (t < edge) return (v / (2 * edge)) * t * t
  if (t > 1 - edge) return 1 - (v / (2 * edge)) * (1 - t) ** 2
  return v * (t - edge / 2)
}
