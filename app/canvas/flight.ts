/**
 * The flight to a frame (search, its link, Live, the toast, a tour, a
 * community): "over the wall" (owner's pick of two demos, 22.12.2026; it
 * replaced the drop of blood followed from the heart along the vessels, 7-9 s).
 * The wall tilts back like a map in a game and turns so that the frame lies
 * straight ahead, a pillar of light standing over it; the view glides low over
 * the wall from where it was, the far part in the dark. At the frame the wall
 * levels and the view comes down; the frame hops towards the viewer and
 * settles, its neighbours jump as the ripple passes, the heart answers with a
 * beat. To a neighbour's frame the wall barely tilts. 1.7-2.9 s to the card.
 * Esc, Space, Enter, a tap or the wheel skip it. A frame just bought or a gift
 * just opened has its own finale instead (canvas/monument.ts).
 *
 * Pure: planFlight (the plane, its tilt and turn, how high the view flies, the
 * timeline) and flightAt(plan, t) (how one moment looks). createFlights(deps)
 * plays it: the camera until the card opens, then the landing's tail (the hop,
 * the ripple, the heart's answer); its cues (sounds, waves); skip. It plays
 * with the effects off too, only without waves, light and glows; with reduced
 * motion the view jumps to the frame. The 3D stage is
 * components/WallMonument.vue (the finale's); the marks on the wall are
 * layers/flight.ts. Covered by tests/canvasFlight.test.ts.
 */
import { HEART, isHeart } from '../shared/wall.ts'
import { clamp, cruise, lerp, smooth, span } from './motion.ts'
import { clampCenter, clampScale, type Camera } from './camera.ts'
import { boxOf } from './layers/scene.ts'
import type { FlightSound } from './heartFx.ts'
import type { Wave } from './layers/waves.ts'

/**
 * How a flight to a frame ends: its card ('select'), or the purchase finale
 * for a frame just bought ('birth'), a gift just bought (its chest stays
 * sealed) or a gift just opened ('unwrap').
 */
export type Finale = 'select' | 'birth' | 'gift' | 'unwrap'
export interface FlightTarget { id?: number | null; x: number; y: number; size: number }

/** The view's center for a frame: the heart's own center for the heart. */
export const centerOf = (f: { x: number; y: number; size: number }) =>
  isHeart(f.x, f.y, f.size) ? { x: HEART.cx, y: HEART.cy } : { x: f.x + f.size / 2, y: f.y + f.size / 2 }

/** The view at the frame, once the flight is over. */
export const endScale = (cam: Camera, size: number) => clampScale(Math.min(48, (Math.min(cam.width, cam.height) * 0.6) / size))

/** From a to b on a log scale (a zoom), k 0..1. */
const elog = (a: number, b: number, k: number) => Math.exp(lerp(Math.log(a), Math.log(b), k))

/** The flight's timeline, ms from its start. */
export interface FlightTimes {
  /** The wall has tilted back. */
  lift: number
  /** The view moves from where it was to the frame. */
  go0: number; go1: number
  /** The wall levels and the view comes down onto the frame. */
  land0: number; land1: number
  /** The frame hops; the heart answers; the card opens; the landing's ripple is over. */
  hop: number; answer: number; arrive: number; end: number
}

/** The frame's hop, ms. */
export const HOP_MS = 520
/** The landing's ripple: how fast it spreads (px/s) and how far it goes (px). */
export const RIPPLE_SPEED = 450
export const RIPPLE_MAX = 560

export type FlightCue = 'up' | 'down' | 'knock' | 'answer'

export interface FlightPlan {
  /** The frame, as given. */
  id: number | null
  x: number; y: number; size: number
  /** Where it shows (the locket for the heart's own frame); the heart's own frame does not hop. */
  box: { x: number; y: number; size: number }
  onHeart: boolean
  /** The view's center at the frame. */
  c: { x: number; y: number }
  /** The screen, CSS px. */
  W: number; H: number
  /** The plane (the wall's picture standing in 3D), px, and the anchor on it: the cell under the view, the axis of the tilt. */
  PW: number; PH: number; AX: number; AY: number
  /** How far round the anchor the picture must reach, turned any way. */
  R: number
  /** The stage's perspective, px. */
  perspective: number
  /** How much 3D, 0.3 (a neighbour's frame) to 1 (far off); the tilt and the turn at their fullest, radians. */
  k: number; alpha: number; theta: number
  /** The view at the start, the cell size cruising over the wall, the view at the end. */
  start: { x: number; y: number; s: number }
  sCruise: number
  view: { x: number; y: number; s: number }
  T: FlightTimes
  /** What sounds and what sets off, when (ms), in order. */
  cues: readonly (readonly [number, FlightCue])[]
  /** The pillar of light, px. */
  beam: { w: number; h: number }
}

/** Plans the flight from the camera as it is now to the target. */
export function planFlight(cam: Camera, target: FlightTarget): FlightPlan {
  const W = cam.width, H = cam.height
  const c = centerOf(target)
  const start = { x: cam.cx, y: cam.cy, s: cam.s }
  const view = { x: c.x, y: c.y, s: endScale(cam, target.size) }
  const dx = c.x - start.x, dy = c.y - start.y
  const d = Math.hypot(dx, dy)
  // How much 3D a flight gets: a neighbour's frame only a little.
  const k = 0.3 + 0.7 * smooth((d - 4) / 50)
  // The plane, as in the purchase finale: far bigger than the screen, the anchor near its bottom.
  const PW = Math.round(W * 2.2), PH = Math.round(H * 2.5)
  const AX = Math.round(PW / 2), AY = PH - Math.round(H * 0.62)
  const R = Math.hypot(Math.max(AX, PW - AX), Math.max(AY, PH - AY))
  const perspective = Math.round(Math.max(W, H) * 0.8 + 300)
  const alpha = (((W < 720 ? 52 : 56) * Math.PI) / 180) * k
  // The turn that puts the frame straight ahead, up the screen; a short hop turns only a little.
  let theta = d < 0.5 ? 0 : -Math.PI / 2 - Math.atan2(dy, dx)
  while (theta > Math.PI) theta -= 2 * Math.PI
  while (theta < -Math.PI) theta += 2 * Math.PI
  theta *= smooth((d - 4) / 40)
  // How high the view flies: the frame ahead shows before the dark takes it.
  const sCruise = clampScale(clamp((AY * 0.85) / (d + 8), 4.5, Math.min(18, start.s * 0.85, view.s)))
  const travel = clamp(850 + d * 5, 950, 2100)
  const lift = 650, go0 = 180, go1 = go0 + travel
  const land1 = go1 + 470, hop = land1 - 140
  const T: FlightTimes = {
    lift, go0, go1, land0: Math.max(lift - 50, go1 - 430), land1,
    hop, answer: hop + 330, arrive: land1 + 100, end: land1 + 1100,
  }
  return {
    id: target.id ?? null, x: target.x, y: target.y, size: target.size,
    box: boxOf(target), onHeart: isHeart(target.x, target.y, target.size), c,
    W, H, PW, PH, AX, AY, R, perspective, k, alpha, theta, start, sCruise, view, T,
    cues: [[30, 'up'], [T.land0, 'down'], [T.hop + 40, 'knock'], [T.answer, 'answer']],
    beam: { w: Math.round(clamp(Math.min(W, H) * 0.1, 52, 84) / 4) * 4, h: Math.round(clamp(H * 0.75, 300, 620)) },
  }
}

export interface FlightLook {
  /** ms from the start. */
  t: number
  /** The wall stands in 3D (the stage shows it); otherwise it lies flat and is drawn as usual, with this view. */
  tilted: boolean
  /** The cell in the middle of the view (the anchor, tilted) and the cell size. */
  cx: number; cy: number; s: number
  /** The anchor's height on screen, the tilt, the turn and the fog far away (0..1). */
  ay: number; alpha: number; theta: number; fog: number
  /** The pillar of light over the frame: its strength and its cell; null when it is out. */
  beam: { a: number; x: number; y: number } | null
  /** How strongly the frame is marked (0..1), until it is back in its cell and its card's rim takes over. */
  mark: number
  /** The frame hopping towards the viewer (up to 0.8); 0 in its cell. */
  hop: number
  /** The landing's ripple: its radius, px; null when there is none. */
  ripple: number | null
}

/** How one moment of the flight looks, t ms from its start. */
export function flightAt(p: FlightPlan, t: number): FlightLook {
  const { T, H } = p
  // The 3D: up as the flight starts, down as it lands.
  const tilt = smooth(span(t, 0, T.lift)) * (1 - smooth(span(t, T.land0, T.land1 - 60)))
  // The view: straight from where it was to the frame, up to the cruise, down onto the frame.
  const g = cruise(span(t, T.go0, T.go1), 0.32)
  const up = elog(p.start.s, p.sCruise, smooth(span(t, 0, T.lift + 120)))
  const s = elog(up, p.view.s, smooth(span(t, T.land0 + 60, T.land1)))
  // The light over the frame: up with the wall, gone as it lands.
  const beam = smooth(span(t, 100, 520)) * (1 - smooth(span(t, T.land0, T.land0 + 360)))
  // The landing: the frame hops (the heart's own stays in the locket), the ripple spreads.
  const hu = span(t, T.hop, T.hop + HOP_MS)
  const hop = p.onHeart || hu <= 0 || hu >= 1 ? 0 : 0.8 * Math.sin(Math.PI * hu) * (1 - 0.35 * hu)
  const ripple = ((t - T.hop) / 1000) * RIPPLE_SPEED
  return {
    t, tilted: tilt > 0,
    cx: lerp(p.start.x, p.c.x, g), cy: lerp(p.start.y, p.c.y, g), s,
    ay: lerp(H / 2, H * 0.7, tilt * p.k), alpha: p.alpha * tilt, theta: p.theta * tilt, fog: tilt * p.k,
    beam: beam > 0.01 ? { a: beam, x: p.c.x, y: p.c.y } : null,
    mark: smooth(span(t, 100, 520)) * (1 - span(t, T.hop + 380, T.hop + 640)),
    hop: hop > 0.02 ? hop : 0,
    ripple: t >= T.hop && ripple < RIPPLE_MAX ? ripple : null,
  }
}

/** How high the landing's ripple lifts a frame d px from the flight's frame (cells of s px): 0..0.55 (the finale's liftOf, softer). */
export function rippleLift(ripple: number, d: number, s: number) {
  const x = (d - ripple) / Math.max(16, s * 1.6)
  if (x > 2.6 || x < -2.6) return 0
  return 0.55 * (1 - ripple / RIPPLE_MAX) * Math.exp(-x * x)
}

/**
 * A key during a flight or the purchase finale, `age` ms after it started:
 * true when it skips it. The Enter that started a search reaches here too and
 * passes; typing in a field skips only with Esc or Enter; Esc, Enter and Space
 * go no further.
 */
export function keySkips(e: KeyboardEvent, age: number): boolean {
  if (age < 150) return false
  const el = e.target as HTMLElement | null
  const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
  if (typing && e.key !== 'Escape' && e.key !== 'Enter') return false
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
    e.preventDefault()
    e.stopPropagation()
  }
  return true
}

/** What the flight needs of the heart (canvas/heartFx.ts): its beat clock, its waves, its sounds. */
export interface FlightHeart {
  lastBeat: number
  waves: Wave[]
  flightSound(kind: FlightSound, level?: number): void
}

export interface FlightDeps {
  cam: Camera
  heart: FlightHeart
  /** Effects off (or reduced motion): no waves. */
  still(): boolean
  /** The system asks for less motion: no flight, the view jumps to the frame. */
  reduced(): boolean
  /** The flight starts (its plan): the stage gets ready; its 3D part is over (null): the stage lets go. */
  stage(plan: FlightPlan | null): void
  redraw(): void
  /** Window listeners for onKey / onPress: on until the card opens. */
  listen(on: boolean): void
  now?: () => number
}

/** A cue this late (the tab was hidden) still sets things off, in silence. */
const LATE_MS = 600

export type Flights = ReturnType<typeof createFlights>

export function createFlights(deps: FlightDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())
  interface Run {
    plan: FlightPlan
    t0: number
    /** The next cue. */
    cue: number
    /** The card has opened: the camera is the visitor's again, only the landing's tail plays. */
    arrived: boolean
    /** The stage is held for the 3D part. */
    staged: boolean
    done: (arrived: boolean) => void
  }
  let run: Run | null = null
  let look: FlightLook | null = null

  /** The view at the end: on the frame. */
  function toEnd(p: FlightPlan) {
    cam.cx = p.view.x; cam.cy = p.view.y; cam.s = p.view.s
    clampCenter(cam)
  }

  function unstage(r: Run) {
    if (!r.staged) return
    r.staged = false
    deps.stage(null)
  }

  function stop() {
    const r = run
    if (!r) return
    run = null
    look = null
    if (!r.arrived) deps.listen(false)
    unstage(r)
  }

  /** The view is on the frame: the card opens, the camera is the visitor's again; the landing's tail plays on. */
  function arrive(r: Run) {
    r.arrived = true
    toEnd(r.plan)
    deps.listen(false)
    unstage(r)
    r.done(true)
  }

  /** Flies to the frame; true once the view is on it and its card may open (false: something else replaced it). */
  function flyTo(target: FlightTarget): Promise<boolean> {
    skip(false)
    // The flight answers the visitor's own action: it plays with the effects
    // off too. Only the system's "reduce motion" skips it.
    if (deps.reduced() || !cam.width) {
      const c = centerOf(target)
      cam.cx = c.x; cam.cy = c.y; cam.s = endScale(cam, target.size)
      clampCenter(cam)
      deps.redraw()
      return Promise.resolve(true)
    }
    const plan = planFlight(cam, target)
    return new Promise((resolve) => {
      run = { plan, t0: now(), cue: 0, arrived: false, staged: true, done: resolve }
      look = flightAt(plan, 0)
      deps.stage(plan)
      deps.listen(true)
      deps.redraw()
    })
  }

  /**
   * Ends the flight now: the view jumps to the frame, nothing more plays.
   * `arrived` false: something else replaces it (its landing's tail ends too).
   */
  function skip(arrived = true) {
    const r = run
    if (!r) return
    if (r.arrived) {
      if (!arrived) stop()
      return
    }
    stop()
    if (arrived) toEnd(r.plan)
    deps.redraw()
    r.done(arrived)
  }

  /** Moves the flight on, once a frame before drawing: its cues, its look, the camera until the card opens. */
  function step(t1: number) {
    const r = run
    if (!r) return
    const { plan } = r
    const t = t1 - r.t0
    while (r.cue < plan.cues.length && plan.cues[r.cue]![0] <= t) {
      const [at, cue] = plan.cues[r.cue++]!
      fire(plan, cue, r.t0 + at, t - at > LATE_MS)
    }
    if (t >= plan.T.end) {
      if (!r.arrived) arrive(r)
      stop()
      return
    }
    look = flightAt(plan, t)
    if (r.arrived) return
    if (t >= plan.T.arrive) arrive(r)
    else {
      cam.cx = look.cx; cam.cy = look.cy; cam.s = look.s
    }
  }

  /** One cue: its waves (unless still) at `at`, its sound (unless late). */
  function fire(p: FlightPlan, cue: FlightCue, at: number, late: boolean) {
    const fxOn = !deps.still()
    switch (cue) {
      case 'up':
      case 'down':
        // The air as the view rises and as it comes down: louder the longer the flight.
        if (!late) heart.flightSound(cue, 0.5 + 0.5 * p.k)
        break
      case 'knock':
        // The frame hops: a light ring from it, and its knock.
        if (fxOn) heart.waves.push({ at, speed: 420, max: 520, a: 0.5, w: 8, rgb: '255, 170, 182', x: p.c.x, y: p.c.y })
        if (!late) heart.flightSound('knock')
        break
      case 'answer':
        // The heart answers: its beat (heard if its sound is on) and a red ring from the frame.
        heart.lastBeat = at
        if (fxOn) heart.waves.push({ at, speed: 620, max: 900, a: 0.32, w: 14, rgb: '255, 90, 112', x: p.c.x, y: p.c.y })
        if (!late) heart.flightSound('answer')
        break
    }
  }

  /** A click or a tap anywhere (the wall, a panel, the header) skips the flight (not right at its start). */
  function onPress() {
    if (!run || run.arrived || now() - run.t0 < 250) return
    skip()
  }

  function onKey(e: KeyboardEvent) {
    if (run && !run.arrived && keySkips(e, now() - run.t0)) skip()
  }

  /** The flight's frame while it hops: layers/flight.ts draws it, not its cell. */
  function hides(id: number) {
    return !!look && look.hop > 0 && run?.plan.id === id
  }

  return {
    /** The flight on its way, with the camera (null once the card has opened). */
    get flight() { return run && !run.arrived ? run.plan : null },
    /** The flight or its landing's tail (the hop, the ripple, the heart's answer). */
    get plan() { return run?.plan ?? null },
    /** How this moment looks (null: no flight). */
    get look() { return look },
    /** A flight or its tail is playing: keep drawing. */
    get active() { return !!run },
    flyTo, skip, step, onPress, onKey, hides,
  }
}
