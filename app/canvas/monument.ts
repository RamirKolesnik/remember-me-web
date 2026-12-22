/**
 * The purchase finale, "the monument" (owner's pick of three demos,
 * 22.12.2026; it replaced the drop of blood followed along the vessels and the
 * "wake the heart" game). The wall tilts back like a huge slab and turns, so
 * that the heart lies straight ahead of the visitor's cell, and the heart
 * stands up out of it like a pop-up book. The visitor's frame hangs in the air
 * in front of it, then drops into its cell with a heavy thud (a flash, grit,
 * dust, the neighbours jump), and the heart answers with a beat. The wall lies
 * back down as the view closes in on the frame: confetti, the fanfare,
 * "Heartbeat #N", then its card. ~5 s to the celebration, 8.4 s in all. A gift
 * just opened plays it too: its box falls and opens as it lands.
 *
 * Pure: planMonument (where everything goes: the plane in 3D, its tilt and
 * turn, the cell size on it, how tall the heart stands, where the frame hangs)
 * and monumentAt(plan, t) (how one moment looks). createMonument(deps) plays
 * it: the camera of its flat parts, its cues (effects and sounds), skip. Like a
 * flight it plays with the effects off, only without waves, dust, confetti,
 * flashes and glows; with reduced motion the view jumps to the frame.
 * The 3D stage is components/WallMonument.vue; the wall in it is WallCanvas's
 * own drawing, with layers/monument.ts on it (the empty cell, the frame landed,
 * the flash, "Heartbeat #N"). Covered by tests/monument.test.ts.
 */
import { HEART, isHeart } from '../shared/wall.ts'
import { smoothZoom } from '../shared/flight.ts'
import { beatShape, clamp, cruise, easeOutBack, smooth } from './motion.ts'
import { clampCenter, type Camera } from './camera.ts'
import { boxOf } from './layers/scene.ts'
import { endScale, keySkips, type FlightTarget } from './flight.ts'
import type { FinaleSound } from './heartFx.ts'
import type { Blood, Drop } from './layers/heart.ts'
import type { Wave } from './layers/waves.ts'

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** Where t is between a and b, 0..1. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1)
const easeIn = (t: number) => clamp(t, 0, 1) ** 2

/** The timeline, ms from the start (the demo's, as the owner saw it). */
export const MONUMENT_T = {
  /** The view flies from where it was to the cell, the wall still flat. */
  move: 850,
  /** The wall tilts back and turns. */
  tilt0: 650, tilt1: 1900,
  /** The heart stands up. */
  rise0: 1150, rise1: 2050,
  /** The frame shows in the air; it falls; it lands; the heart answers. */
  show: 1450, fall: 2650, impact: 3100, answer: 3450,
  /** The wall lies back down while the view closes in on the frame; then the celebration. */
  up0: 3950, up1: 5150,
  /** "Heartbeat #N" stays until then; then the card opens. */
  end: 8350,
} as const
const T = MONUMENT_T

export type Cue = 'tilt' | 'rise' | 'show' | 'fall' | 'impact' | 'answer' | 'back' | 'joy'
/** What sounds and what sets off, when (ms), in order. */
export const CUES: readonly (readonly [number, Cue])[] = [
  [T.tilt0, 'tilt'], [T.rise0 + 200, 'rise'], [T.show, 'show'], [T.fall, 'fall'],
  [T.impact, 'impact'], [T.answer, 'answer'], [T.up0, 'back'], [T.up1, 'joy'],
]

/** The stage's perspective origin (WallMonument.vue) and the cell once the wall is down, as shares of the screen's height. */
export const ORIGIN_Y = 0.42
export const ANCHOR_Y = 0.72
/** The standing heart's base (its hinge): this share of its height in front of its centre. */
export const HINGE = 0.15
/** The landing's ripple: how fast it spreads over the plane (px/s) and how far it goes. */
export const RIPPLE_SPEED = 430
export const RIPPLE_MAX = 760

export interface MonumentPlan {
  finale: 'birth' | 'unwrap'
  /** The frame, as given. */
  id: number | null
  x: number; y: number; size: number
  /** Where it lands: its cell's centre (the locket's for the heart's own frame) and that box's side, in cells. */
  c: { x: number; y: number }
  side: number
  /** The screen, CSS px. */
  W: number; H: number
  /** The plane (the wall's picture standing in 3D), px, and the anchor on it: the cell's centre, the axis of the tilt. */
  PW: number; PH: number; AX: number; AY: number
  /** How far round the anchor the picture must reach, turned any way. */
  R: number
  /** The stage's perspective, px. */
  perspective: number
  /** The tilt and the turn at their fullest, radians. */
  alpha: number; theta: number
  /** Cell size on the tilted wall, and where the flight to the cell ends. */
  sTilt: number; sSlot: number
  /** The standing heart's size, a share of its size on the wall; 0 for the heart's own frame (it stays down). */
  kHeart: number
  /** The frame in the air: its side on screen (px), how high it hangs over its cell (px), the perspective's magnification there. */
  B: number; hover: number; mag: number
  /** The view at the end: on the frame, as close as after a flight. */
  view: { x: number; y: number; s: number }
  /** From the view at the start to the cell. */
  zoomIn: ReturnType<typeof smoothZoom>
}

/**
 * Where a point of the tilted wall lands on screen (y only): dy px along the
 * wall from the cell (+: towards the viewer) and h px above it, the wall tilted
 * all the way, seen through the stage's perspective.
 */
export function screenYOf(p: Pick<MonumentPlan, 'H' | 'alpha' | 'perspective'>, dy: number, h = 0) {
  const sinA = Math.sin(p.alpha), cosA = Math.cos(p.alpha)
  const oy = p.H * ORIGIN_Y, ay = p.H * ANCHOR_Y
  const y3 = ay + dy * cosA - h * sinA, z3 = dy * sinA + h * cosA
  return oy + ((y3 - oy) * p.perspective) / (p.perspective - z3)
}

/** Plans the finale from the camera as it is now to the visitor's frame. */
export function planMonument(cam: Camera, target: FlightTarget, finale: 'birth' | 'unwrap'): MonumentPlan {
  const W = cam.width, H = cam.height
  const onHeart = isHeart(target.x, target.y, target.size)
  const box = boxOf(target)
  const c = { x: box.x + box.size / 2, y: box.y + box.size / 2 }
  const d = onHeart ? 0 : Math.hypot(HEART.cx - c.x, HEART.cy - c.y)
  // The plane is far bigger than the screen: tilted, its far part shrinks towards the horizon.
  const PW = Math.round(W * 2.2), PH = Math.round(H * 2.5)
  const AX = Math.round(PW / 2), AY = PH - Math.round(H * 0.62)
  const R = Math.hypot(Math.max(AX, PW - AX), Math.max(AY, PH - AY))
  const alpha = ((W < 720 ? 52 : 58) * Math.PI) / 180
  const perspective = Math.round(Math.max(W, H) * 0.8 + 300)
  // Cells as big as lets the heart and the cell both show.
  const sTilt = clamp((AY * 0.62) / (d + 22), 6, 20)
  const sSlot = clamp(sTilt * 1.35, 9, 28)
  // The turn that puts the heart straight up the screen from the cell.
  let theta = onHeart ? 0 : -Math.PI / 2 - Math.atan2(HEART.cy - c.y, HEART.cx - c.x)
  while (theta > Math.PI) theta -= 2 * Math.PI
  while (theta < -Math.PI) theta += 2 * Math.PI
  const geo = { H, alpha, perspective }
  const sinA = Math.sin(alpha), cosA = Math.cos(alpha)
  const oy = H * ORIGIN_Y, ay = H * ANCHOR_Y
  // The standing heart is as tall as fits under the header; its base (the
  // hinge) is just in front of its centre, straight ahead of the cell.
  const top = Math.max(84, H * 0.09)
  const dyH = -d * sTilt + HEART.h * sTilt * HINGE
  const m = perspective / (perspective - dyH * sinA)
  const room = ay + dyH * cosA - oy - (top - oy) / m
  const kHeart = onHeart ? 0 : clamp(room / (HEART.h * sTilt), 0.3, 1.1)
  // The frame hangs between the heart's base and its cell, B px across on
  // screen: smaller and lower when the cell is close to the heart, so that it
  // does not hide the heart.
  const gap = onHeart ? H * 0.3 : ay - screenYOf(geo, dyH)
  const B = Math.round(clamp(Math.min(Math.min(W, H) * 0.27, gap * 0.95), 96, 220))
  let lo = 0, hi = H
  for (let i = 0; i < 32; i++) {
    const h = (lo + hi) / 2
    if (ay - screenYOf(geo, 0, h) < gap * 0.62) lo = h
    else hi = h
  }
  const hover = Math.round(lo)
  const mag = perspective / (perspective - hover * cosA)
  return {
    finale, id: target.id ?? null, x: target.x, y: target.y, size: target.size, c, side: box.size,
    W, H, PW, PH, AX, AY, R, perspective, alpha, theta, sTilt, sSlot, kHeart, B, hover, mag,
    view: { x: c.x, y: c.y, s: endScale(cam, target.size) },
    zoomIn: smoothZoom({ x: cam.cx, y: cam.cy, w: W / cam.s }, { x: c.x, y: c.y, w: W / sSlot }),
  }
}

/** The heart standing up out of the tilted wall. */
export interface StandingHeart {
  /** Its base's middle on the plane, px. */
  x: number; y: number
  /** Its size standing, px. */
  w: number; h: number
  /** 0 lying in the wall → 1 standing (a little more as it springs up). */
  rise: number
  /** Its turn back up against the wall's tilt, radians (applied times rise). */
  rot: number
  /** Its beat (1.5 on its answer) and the swell after it. */
  beat: number; pump: number
}

/** The visitor's frame in the air, over its cell (the anchor). */
export interface TileLook {
  /** Height over the cell, px; CSS scale; its tilt towards the viewer, its turn with the wall, its wobble (radians); its glow 1 → 0. */
  h: number; scale: number; rot: number; turn: number; spin: number; glow: number
}

export interface MonumentLook {
  /** ms from the start. */
  t: number
  /** The wall stands in 3D (WallMonument.vue shows it); otherwise it lies flat and WallCanvas draws it as usual, with this view. */
  tilted: boolean
  /** The cell in the middle of the view (the anchor, tilted) and the cell size. */
  cx: number; cy: number; s: number
  /** The anchor's height on screen, the tilt, the turn and the fog far away (0..1). */
  ay: number; alpha: number; theta: number; fog: number
  heart: StandingHeart | null
  tile: TileLook | null
  /** The landing's shake of the whole scene, px. */
  shake: number
  /** The landing's ripple: its radius on the plane, px; null when there is none. */
  ripple: number | null
}

/** How one moment of the finale looks, t ms from its start. */
export function monumentAt(p: MonumentPlan, t: number): MonumentLook {
  const { W, H } = p
  let cx: number, cy: number, s: number, u: number
  if (t < T.up0) {
    // Flat, the view flies to the cell; then the wall tilts back and turns, the cells shrinking to sTilt.
    const v = p.zoomIn.at(cruise(span(t, 0, T.move), 0.3))
    u = smooth(span(t, T.tilt0, T.tilt1))
    cx = v.x; cy = v.y
    s = Math.exp(lerp(Math.log(W / v.w), Math.log(p.sTilt), u))
  } else {
    // The wall lies back down while the view closes in on the frame.
    const k = smooth(span(t, T.up0, T.up1))
    u = 1 - k
    cx = p.c.x; cy = p.c.y
    s = Math.exp(lerp(Math.log(p.sTilt), Math.log(p.view.s), k))
  }
  const alpha = p.alpha * u, theta = p.theta * u
  // The heart stands up out of the tilted wall (a pop-up book), and lies back down as the wall rises.
  const rise = p.kHeart === 0 ? 0 : t < T.up0 ? easeOutBack(span(t, T.rise0, T.rise1)) : 1 - smooth(span(t, T.up0, T.up0 + 650))
  let heart: StandingHeart | null = null
  if (rise > 0.01) {
    const hx = (HEART.cx - cx) * s, hy = (HEART.cy - cy) * s
    const cos = Math.cos(theta), sin = Math.sin(theta)
    heart = {
      x: p.AX + hx * cos - hy * sin,
      y: p.AY + hx * sin + hy * cos + HEART.h * s * HINGE,
      w: HEART.w * s * p.kHeart, h: HEART.h * s * p.kHeart,
      rise, rot: -alpha,
      beat: t >= T.answer ? beatShape((t - T.answer) / 1000) * 1.5 : 0,
      pump: t >= T.answer ? 0.12 * Math.exp(-(t - T.answer) / 170) : 0,
    }
  }
  // The frame in the air: it pops up, hangs facing the viewer with a slow
  // wobble, then falls, turning with the wall, until it lies in its cell.
  let tile: TileLook | null = null
  if (t >= T.show && t < T.impact) {
    const wobble = (at: number) => Math.sin((at - T.show) / 520) * 0.22
    const hoverScale = 1 / p.mag
    if (t < T.fall) {
      const pop = easeOutBack(span(t, T.show, T.show + 450))
      tile = { h: p.hover + Math.sin(t / 300) * 6, scale: Math.max(0.01, hoverScale * pop), rot: -alpha, turn: 0, spin: wobble(t), glow: 1 }
    } else {
      const k = easeIn(span(t, T.fall, T.impact))
      const land = (p.side * s * 0.94) / p.B
      tile = {
        h: p.hover * (1 - k), scale: Math.exp(lerp(Math.log(hoverScale), Math.log(land), k)),
        rot: -alpha * (1 - k), turn: theta * k, spin: wobble(T.fall) * (1 - k), glow: 1 - k,
      }
    }
  }
  const r = ((t - T.impact) / 1000) * RIPPLE_SPEED
  return {
    t, tilted: u > 0, cx, cy, s,
    ay: lerp(H / 2, H * ANCHOR_Y, u), alpha, theta, fog: u,
    heart, tile,
    shake: (t >= T.impact ? 11 * Math.exp(-(t - T.impact) / 130) : 0) + (t >= T.answer ? 3 * Math.exp(-(t - T.answer) / 120) : 0),
    ripple: t >= T.impact && r < RIPPLE_MAX ? r : null,
  }
}

/** How high the landing's ripple lifts a frame d px from the cell (on the plane, cells of s px): 0..0.95. */
export function liftOf(ripple: number, d: number, s: number) {
  const x = (d - ripple) / Math.max(16, s * 1.8)
  if (x > 2.6 || x < -2.6) return 0
  return 0.95 * (1 - ripple / RIPPLE_MAX) * Math.exp(-x * x)
}

/** What the finale needs of the heart (canvas/heartFx.ts): its beat clock, its effects and its sounds. */
export interface MonumentHeart {
  lastBeat: number
  waves: Wave[]
  bloods: Blood[]
  drops: Drop[]
  joy: { at: number; x: number; y: number } | null
  confettiAt(x: number, y: number, at: number): void
  thump(level: number): void
  finaleSound(kind: FinaleSound, secs?: number): void
  fanfare(): void
}

export interface MonumentDeps {
  cam: Camera
  heart: MonumentHeart
  /** Effects off (or reduced motion): no waves, blood, dust, confetti or flashes. */
  still(): boolean
  /** The system asks for less motion: no finale, the view jumps to the frame. */
  reduced(): boolean
  /** The frame has arrived without the finale's own celebration (skipped, or reduced motion): fanfare and joy. */
  celebrate(f: { x: number; y: number; size: number }, now: number): void
  /** The finale starts (its plan) or is over (null): the stage gets ready or lets go. */
  stage(plan: MonumentPlan | null): void
  redraw(): void
  /** Window listeners for onKey / onPress: on while the finale plays. */
  listen(on: boolean): void
  now?: () => number
}

/** A cue this late (the tab was hidden) still sets things off, in silence. */
const LATE_MS = 600

export type Monument = ReturnType<typeof createMonument>

export function createMonument(deps: MonumentDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())
  let run: { plan: MonumentPlan; t0: number; cue: number; done: (arrived: boolean) => void } | null = null
  let look: MonumentLook | null = null

  /** The view at the end: on the frame. */
  function toEnd(p: Pick<MonumentPlan, 'view'>) {
    cam.cx = p.view.x; cam.cy = p.view.y; cam.s = p.view.s
    clampCenter(cam)
  }

  function stop() {
    run = null
    look = null
    deps.listen(false)
    deps.stage(null)
  }

  /** Plays the finale for the visitor's frame; true once it is on its cell (false: something else replaced it). */
  function play(target: FlightTarget, finale: 'birth' | 'unwrap'): Promise<boolean> {
    skip(false)
    if (deps.reduced() || !cam.width) {
      const b = boxOf(target)
      toEnd({ view: { x: b.x + b.size / 2, y: b.y + b.size / 2, s: endScale(cam, target.size) } })
      deps.celebrate(target, now())
      deps.redraw()
      return Promise.resolve(true)
    }
    const plan = planMonument(cam, target, finale)
    return new Promise((resolve) => {
      run = { plan, t0: now(), cue: 0, done: resolve }
      look = monumentAt(plan, 0)
      deps.stage(plan)
      deps.listen(true)
      deps.redraw()
    })
  }

  /** Ends the finale now: the view on the frame, and the celebration unless it has played. `arrived` false: something else replaces it. */
  function skip(arrived = true) {
    const r = run
    if (!r) return
    const t = now() - r.t0
    stop()
    if (arrived) {
      toEnd(r.plan)
      if (t < T.up1) deps.celebrate(r.plan, now())
    }
    deps.redraw()
    r.done(arrived)
  }

  /** Moves the finale on, once a frame before drawing: its cues, its look, the view of its flat parts. */
  function step(t1: number) {
    const r = run
    if (!r) return
    const t = t1 - r.t0
    while (r.cue < CUES.length && CUES[r.cue]![0] <= t) {
      const [at, cue] = CUES[r.cue++]!
      fire(r.plan, cue, r.t0 + at, t - at > LATE_MS)
    }
    if (t >= T.end) {
      stop()
      toEnd(r.plan)
      r.done(true)
      return
    }
    look = monumentAt(r.plan, t)
    cam.cx = look.cx; cam.cy = look.cy; cam.s = look.s
  }

  /** One cue: its effects (unless still) at `at`, its sound (unless late). */
  function fire(p: MonumentPlan, cue: Cue, at: number, late: boolean) {
    const fxOn = !deps.still()
    const { c } = p
    switch (cue) {
      case 'tilt':
        if (!late) heart.finaleSound('tilt')
        break
      case 'rise':
        if (!late) heart.thump(0.7)
        break
      case 'show':
        if (!late) {
          heart.finaleSound('sparkle')
          heart.finaleSound('hum', (T.fall - T.show) / 1000 + 0.3)
        }
        break
      case 'fall':
        if (!late) heart.finaleSound('whistle', (T.impact - T.fall) / 1000)
        break
      case 'impact':
        if (fxOn) {
          // A gold ring from the cell, and dust thrown up round it.
          heart.waves.push({ at, speed: 520, max: 900, a: 0.55, w: 10, rgb: '255, 214, 140', x: c.x, y: c.y })
          const colors = ['#F3E9EA', '#FFE9A8', '#EDB3AA', '#D58E8C', '#FFFFFF', '#FFD27A']
          for (let i = 0; i < 110; i++) {
            const a = Math.random() * Math.PI * 2
            const sp = (90 + Math.random() * 380) / p.sTilt
            heart.drops.push({
              at: at + Math.random() * 60, ox: c.x, oy: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
              life: 700 + Math.random() * 800, size: 4 + Math.floor(Math.random() * 3) * 2, color: colors[i % colors.length]!,
            })
          }
        }
        if (!late) heart.finaleSound('slam')
        break
      case 'answer':
        // The heart answers: its big beat, a red wave across the wall, blood down every vessel.
        heart.lastBeat = at
        if (fxOn) {
          heart.waves.push({ at, speed: 900, max: 3000, a: 0.45, w: 18, rgb: '255, 90, 112' })
          heart.bloods.push({ at, speed: 700 / p.sTilt, power: 2.2 }, { at: at + 220, speed: 560 / p.sTilt, power: 1.6 })
        }
        if (!late) heart.thump(1.4)
        break
      case 'back':
        if (!late) heart.finaleSound('back')
        break
      case 'joy':
        heart.lastBeat = at
        if (fxOn) {
          heart.joy = { at, x: c.x, y: c.y }
          heart.confettiAt(c.x, c.y, at)
        }
        if (!late) heart.fanfare()
        break
    }
  }

  /** A click or a tap anywhere skips the finale (not right at its start). */
  function onPress() {
    if (!run || now() - run.t0 < 250) return
    skip()
  }

  function onKey(e: KeyboardEvent) {
    if (run && keySkips(e, now() - run.t0)) skip()
  }

  /** How the finale's frame shows now: hidden until it lands. */
  function frameLook(id: number, t1: number): { hide: true } | null {
    return run && run.plan.id === id && t1 - run.t0 < T.impact ? { hide: true } : null
  }

  return {
    /** How this moment looks (null: no finale). */
    get look() { return look },
    get plan() { return run?.plan ?? null },
    /** The finale is playing: keep drawing. */
    get active() { return !!run },
    play, skip, step, onPress, onKey, frameLook,
  }
}
