/**
 * Easing for the wall: the heart's beat shape, a spring, an even cruise, and
 * the small helpers the flight and the purchase finale time their moves with.
 * Pure functions, covered by tests/motion.test.ts.
 */

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** Where t is between a and b, 0..1. */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1)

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

/** Speeds up gently, keeps an even pace for most of the way, slows gently: never a sudden rush. */
export function cruise(t: number, edge = 0.18) {
  t = clamp(t, 0, 1)
  const v = 1 / (1 - edge) // the even pace that covers the way in time
  if (t < edge) return (v / (2 * edge)) * t * t
  if (t > 1 - edge) return 1 - (v / (2 * edge)) * (1 - t) ** 2
  return v * (t - edge / 2)
}
