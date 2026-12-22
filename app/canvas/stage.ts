/**
 * The 3D stage (components/WallMonument.vue) that the purchase finale
 * (canvas/monument.ts) and the flight to a frame (canvas/flight.ts) tilt the
 * wall on: what it needs of their plans and of each moment, where a cell of
 * the wall lies on its plane, and the flight's pillar of light.
 * Covered by tests/stage.test.ts.
 */
import type { StandingHeart, TileLook } from './monument.ts'

/** The stage and the plane on it, as a plan has them. */
export interface StageGeo {
  /** The screen, CSS px. */
  W: number; H: number
  /** The plane (the wall's picture standing in 3D), px, and the anchor on it: the cell under the view, the axis of the tilt. */
  PW: number; PH: number; AX: number; AY: number
  /** How far round the anchor the picture must reach, turned any way. */
  R: number
  /** The stage's perspective, px. */
  perspective: number
  /** The finale's frame in the air: its side on screen (px), how high it hangs (px), its side on the wall (cells). */
  B?: number; hover?: number; side?: number
  /** The flight's pillar of light, px. */
  beam?: { w: number; h: number }
}

/** One moment on the stage, as a look has it. */
export interface StageLook {
  /** ms from the start. */
  t: number
  /** The cell under the view (the anchor) and the cell size. */
  cx: number; cy: number; s: number
  /** The anchor's height on screen, the tilt, the turn and the fog far away (0..1). */
  ay: number; alpha: number; theta: number; fog: number
  /** The finale: the shake of the whole scene (px), the standing heart, the frame in the air. */
  shake?: number
  heart?: StandingHeart | null
  tile?: TileLook | null
  /** The flight: the pillar of light over a cell, its strength 0..1. */
  beam?: { a: number; x: number; y: number } | null
}

/** Where cell (x, y) lies on the plane, px: the wall turned by theta round the anchor. */
export function onPlane(geo: Pick<StageGeo, 'AX' | 'AY'>, look: Pick<StageLook, 'cx' | 'cy' | 's' | 'theta'>, x: number, y: number) {
  const dx = (x - look.cx) * look.s, dy = (y - look.cy) * look.s
  const cos = Math.cos(look.theta), sin = Math.sin(look.theta)
  return { x: geo.AX + dx * cos - dy * sin, y: geo.AY + dx * sin + dy * cos }
}

/** The pillar's pixel, px. */
const BEAM_PX = 4
/** Sparks rising in the pillar. */
const SPARKS = 16

/** A small stable random number for spark i. */
const hash = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/**
 * The pillar of light over the flight's frame, into a canvas w × h px drawn at
 * `dpr`: pixel columns, brightest in the middle and at the foot, with pixel
 * sparks rising in it, t ms into the flight.
 */
export function paintBeam(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, t: number) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const u = BEAM_PX
  for (let x = 0; x < w; x += u) {
    const e = 1 - Math.abs(x + u / 2 - w / 2) / (w / 2)
    if (e <= 0) continue
    const core = e ** 2.4
    const grad = g.createLinearGradient(0, h, 0, 0)
    grad.addColorStop(0, `rgba(255, ${Math.round(150 + 95 * core)}, ${Math.round(150 + 85 * core)}, ${(0.12 + 0.83 * core).toFixed(3)})`)
    grad.addColorStop(0.3, `rgba(255, 112, 126, ${(0.5 * core).toFixed(3)})`)
    grad.addColorStop(1, 'rgba(255, 80, 100, 0)')
    g.fillStyle = grad
    g.fillRect(x, 0, u, h)
  }
  for (let i = 0; i < SPARKS; i++) {
    const speed = 0.07 + 0.09 * hash(i, 1)
    const y = h - ((t * speed + hash(i, 2) * h) % h)
    const x = Math.round((w / 2 + (hash(i, 3) - 0.5) * w * 0.6) / u) * u
    const fade = (y / h) ** 0.8 * Math.min(1, (h - y) / 12)
    g.fillStyle = `rgba(255, 238, 230, ${(0.9 * fade).toFixed(3)})`
    g.fillRect(x - u / 2, Math.round(y / u) * u, u, u)
  }
}
