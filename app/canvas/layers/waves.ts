/**
 * Rings over the open part of the wall: the heart's beat, the visitor's waves
 * (a tap, the explosion, a celebration) and the pulse of every frame someone
 * else buys; then the spray where they break on the edge of what is open.
 * collectRings only reads; the component drops spent waves and pulses first
 * (waveSpent, pulseSpent with prune from scene.ts). Covered by tests/layers.test.ts.
 */
import { clamp } from '../motion.ts'
import { clipOpen, type Ring, type Scene } from './scene.ts'

/** How long one beat shows (shape and the ring it sends out), in seconds. */
export const BEAT_SHOW = 1.4
/** How far the beat's ring runs close up, in screen px (farther far out, see collectRings). */
export const BEAT_PX = 420
/** How far past the barrier a wave keeps breaking, in screen px. */
export const SPLASH_PX = 140
/** A new frame's pulse: how long it runs and how fast (screen px per second). */
export const PULSE_MS = 1800
export const PULSE_SPEED = 320

/** A wave across the wall: from the heart, or (x, y in cells) from a frame just bought. */
export interface Wave { at: number; speed: number; max: number; a: number; w: number; rgb: string; x?: number; y?: number }
/** A pulse from a frame someone else just bought (x, y in cells). */
export interface Pulse { x: number; y: number; at: number }

/** The wave has run its whole way. */
export const waveSpent = (w: Wave, now: number) => ((now - w.at) / 1000) * w.speed > w.max

/** A pulse that has a barrier in reach runs on until it breaks on it. */
function pulseAt(sc: Scene, p: Pulse, now: number) {
  const { ox, oy, ow } = sc
  const px = sc.sx(p.x), py = sc.sy(p.y)
  const toEdge = Math.min(px - ox, ox + ow - px, py - oy, oy + ow - py)
  const reach = toEdge > 0 && toEdge < 1400 ? toEdge + SPLASH_PX : (PULSE_MS / 1000) * PULSE_SPEED
  const r = Math.max(sc.s / 2, 4) + ((now - p.at) / 1000) * PULSE_SPEED
  return { px, py, reach, r, spent: r > Math.max(reach, (PULSE_MS / 1000) * PULSE_SPEED) }
}

/** The pulse has run out (one not started yet has not). */
export const pulseSpent = (sc: Scene, p: Pulse, now: number) => now - p.at >= 0 && pulseAt(sc, p, now).spent

export interface RingsInput {
  /** Seconds since the heart's last beat. */
  dt: number
  waves: readonly Wave[]
  pulses: readonly Pulse[]
  now: number
}

/** Rings on the wall now: red from the heart on every beat, the visitor's waves, light pink from every new frame. */
export function collectRings(sc: Scene, input: RingsInput): Ring[] {
  const { width, height, hcx, hcy, sx, sy } = sc
  const { dt, waves, pulses, now } = input
  const rings: Ring[] = []
  const near = hcx > -500 && hcy > -500 && hcx < width + 500 && hcy < height + 500
  if (near && dt >= 0 && dt < BEAT_SHOW) {
    const ph = dt / BEAT_SHOW
    // Far out the beat runs on to the fence of the open part, to break on it.
    const max = BEAT_PX + sc.far * Math.max(0, sc.ow * 0.6 - BEAT_PX)
    rings.push({ x: hcx, y: hcy, r: ph * max, a: 0.16 * (1 - ph), rgb: '255, 80, 105', w: 26 })
  }
  // The visitor's waves: a tap sends one, the explosion four shock waves.
  for (let i = waves.length - 1; i >= 0; i--) {
    const hw = waves[i]!
    const r = ((now - hw.at) / 1000) * hw.speed
    if (r < 0 || r > hw.max) continue
    rings.push({ x: hw.x === undefined ? hcx : sx(hw.x), y: hw.y === undefined ? hcy : sy(hw.y), r, a: hw.a * (1 - r / hw.max) ** 1.5, rgb: hw.rgb, w: hw.w })
  }
  for (let i = pulses.length - 1; i >= 0; i--) {
    const p = pulses[i]!
    if (now - p.at < 0) continue
    const { px, py, reach, r, spent } = pulseAt(sc, p, now)
    if (spent) continue
    const k = Math.min(1, r / Math.max(reach, 1))
    rings.push({ x: px, y: py, r, a: 0.75 * Math.sqrt(1 - k), rgb: '255, 196, 206', w: 4 })
  }
  return rings
}

/** The rings themselves. Waves stay inside the open part of the wall: the closed rings stop them. */
export function drawRings(ctx: CanvasRenderingContext2D, sc: Scene, rings: readonly Ring[]) {
  if (!rings.length) return
  ctx.save()
  clipOpen(ctx, sc)
  for (const ring of rings) {
    ctx.beginPath()
    ctx.arc(ring.x, ring.y, Math.max(0, ring.r), 0, Math.PI * 2)
    ctx.lineWidth = ring.w
    ctx.strokeStyle = `rgba(${ring.rgb}, ${ring.a})`
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Far out the rings would run unseen under the frames (owner, 13.12.2026), and
 * the frames are too small to light their rims: each ring is drawn again over
 * the frames as a broad band of light that brightens the cells it passes,
 * fading in with sc.far. Close up the frames' rims show the rings instead.
 */
export function drawRingLight(ctx: CanvasRenderingContext2D, sc: Scene, rings: readonly Ring[]) {
  if (sc.far <= 0 || !rings.length) return
  ctx.save()
  clipOpen(ctx, sc)
  ctx.globalCompositeOperation = 'lighter'
  for (const ring of rings) {
    const a = Math.min(0.5, ring.a * 2.5) * sc.far
    if (a < 0.01 || ring.r <= 0) continue
    // Half the band's width: broad for the beat, narrower for a new frame's pulse.
    const half = clamp(ring.w * 1.6, 10, 44)
    const inner = Math.max(0, ring.r - half), outer = ring.r + half
    const g = ctx.createRadialGradient(ring.x, ring.y, inner, ring.x, ring.y, outer)
    g.addColorStop(0, `rgba(${ring.rgb}, 0)`)
    g.addColorStop((ring.r - inner) / (outer - inner), `rgba(${ring.rgb}, ${a})`)
    g.addColorStop(1, `rgba(${ring.rgb}, 0)`)
    ctx.fillStyle = g
    ctx.fillRect(ring.x - outer, ring.y - outer, outer * 2, outer * 2)
  }
  ctx.restore()
}

/**
 * Waves break on the edge of what is open now (the fence of the closed
 * rings, or the wall's edge once all is open): where a ring meets the edge,
 * the edge flares and spray flies back, sliding along it as the ring grows.
 */
export function drawSplashes(ctx: CanvasRenderingContext2D, sc: Scene, rings: readonly Ring[]) {
  if (!rings.length) return
  const x0 = sc.ox, y0 = sc.oy, x1 = sc.ox + sc.ow, y1 = sc.oy + sc.ow
  ctx.save()
  ctx.lineCap = 'round'
  for (const ring of rings) {
    // Each side: where it is, which way is inside, and along which axis it runs.
    const sides = [
      { d: ring.x - x0, vertical: true, at: x0, nx: 1, ny: 0 },
      { d: x1 - ring.x, vertical: true, at: x1, nx: -1, ny: 0 },
      { d: ring.y - y0, vertical: false, at: y0, nx: 0, ny: 1 },
      { d: y1 - ring.y, vertical: false, at: y1, nx: 0, ny: -1 },
    ]
    for (const side of sides) {
      if (side.d < 0 || ring.r <= side.d) continue
      const p = ring.r - side.d // how far the wave has pushed into the barrier
      const strength = Math.min(1, ring.a * 1.8) * Math.max(0, 1 - p / SPLASH_PX)
      if (strength < 0.03) continue
      const h = Math.sqrt(ring.r * ring.r - side.d * side.d)
      for (const sign of [-1, 1]) {
        const along = (side.vertical ? ring.y : ring.x) + sign * h
        if (along < (side.vertical ? y0 : x0) || along > (side.vertical ? y1 : x1)) continue
        const hx = side.vertical ? side.at : along
        const hy = side.vertical ? along : side.at
        const tx = side.vertical ? 0 : 1, ty = side.vertical ? 1 : 0
        // The barrier flares where the wave hits it.
        const half = 10 + p * 0.45
        ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
        ctx.shadowBlur = 12
        ctx.strokeStyle = `rgba(255, 150, 165, ${strength})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(hx - tx * half, hy - ty * half)
        ctx.lineTo(hx + tx * half, hy + ty * half)
        ctx.stroke()
        // Spray thrown back into the open part.
        ctx.shadowBlur = 0
        ctx.fillStyle = `rgba(255, 196, 206, ${strength})`
        for (let k = 0; k < 4; k++) {
          const back = p * (0.22 + 0.12 * (k % 2))
          const spread = (k - 1.5) * p * 0.16
          ctx.beginPath()
          ctx.arc(hx + side.nx * back + tx * spread, hy + side.ny * back + ty * spread, 1.8, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }
  ctx.restore()
}
