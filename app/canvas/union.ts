/**
 * A community is named: the finale "blood joins" (the owner's pick,
 * 27.12.2026). The view flies to the group and the wall round it darkens; the
 * heart beats, and blood runs from the head's frame along the seams between
 * the cells: each cell it reaches hops and lights up. Once it holds them all,
 * the whole group jumps at once, on one beat, and a wax seal with two linked
 * hearts comes down on it. Then its name; then its plate opens. ~7–8 s.
 *
 * Pure: planUnion (the way the blood runs, the view, the timeline) and
 * unionAt(plan, t) (how one moment looks). createUnion(deps) plays it: the
 * camera, its cues (sounds and effects), skip. Like the purchase finale
 * (monument.ts) it plays with the effects off, only without waves, wax specks
 * and glows; with reduced motion the view jumps to the group. Drawn by
 * layers/union.ts. Covered by tests/union.test.ts.
 */
import { smoothZoom } from '../shared/flight.ts'
import { clampCenter, clampScale, type Camera } from './camera.ts'
import { keySkips } from './flight.ts'
import type { DeedSound, FinaleSound } from './heartFx.ts'
import type { Drop } from './layers/heart.ts'
import type { Wave } from './layers/waves.ts'
import { clamp, cruise, easeOutBack, lerp, smooth, span } from './motion.ts'

/** The group: its frames, the head first. */
export interface UnionGroup {
  id: number
  name: string
  cells: readonly { id: number; x: number; y: number }[]
}

/** A stretch of seam one cell long, corner to corner, and when the blood runs along it (ms from the start). */
export interface Vein { ax: number; ay: number; bx: number; by: number; from: number; to: number }

export interface UnionPlan {
  id: number
  name: string
  /** The frames and when the blood has reached each, ms from the start; the head first. */
  cells: { id: number; x: number; y: number; at: number }[]
  veins: Vein[]
  /** The group's middle, in cells, and the view on it. */
  c: { x: number; y: number }
  view: { x: number; y: number; s: number }
  zoomIn: ReturnType<typeof smoothZoom>
  W: number
  H: number
  /** The seal's side on screen, px (the wax's own is SEAL_ART.n art px). */
  seal: number
  /** The timeline, ms from the start: the first beat, the blood sets off, it holds everyone, they jump and land, the seal hits, the end. */
  t: { beat: number; blood: number; joined: number; land: number; hit: number; end: number }
}

/** The parts that are the same for every group, ms. */
export const UNION_T = {
  /** The view flies to the group; the wall round it darkens. */
  move: 1350, dim0: 350, dim1: 1250,
  beat: 1300, blood: 1430,
  /** The blood's whole way: never longer, however big the group; and one cell's worth, never slower. */
  run: 2500, step: 400,
  /** A cell's hop. */
  hop: 420,
  /** From everyone joined to their jump, in the air, then the seal falls and hits. */
  breath: 260, jump: 620, seal: 820, fall: 260,
  /** The seal and the name stay; the wall lights up again at the end. */
  stay: 2900, out: 500,
} as const
const T = UNION_T
/** How dark the wall round the group gets. */
export const UNION_DIM = 0.8

const corner = (x: number, y: number) => `${x},${y}`

/** Plans the finale from the camera as it is now. */
export function planUnion(cam: Camera, group: UnionGroup): UnionPlan {
  const W = cam.width, H = cam.height
  const xs = group.cells.map((c) => c.x), ys = group.cells.map((c) => c.y)
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1
  const c = { x: x0 + w / 2, y: y0 + h / 2 }
  const s = clampScale(Math.min((W * 0.62) / w, (H * 0.5) / h, 64))
  // The name goes over it: the group a little under the middle.
  const view = { x: c.x, y: c.y - (H * 0.05) / s, s }

  // The seams: every side of every cell, once; which corners they join.
  const near = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b)
  }
  const cornersOf = (x: number, y: number) => [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]] as const
  for (const { x, y } of group.cells) {
    const k = cornersOf(x, y).map(([a, b]) => corner(a, b))
    k.forEach((a, i) => { const b = k[(i + 1) % 4]!; link(a, b); link(b, a) })
  }
  // How far each corner is from the head's frame along them, in cells.
  const far = new Map<string, number>()
  const head = group.cells[0]!
  let edge = cornersOf(head.x, head.y).map(([a, b]) => corner(a, b))
  for (const k of edge) far.set(k, 0)
  let most = 0
  for (let d = 1; edge.length; d++) {
    const next: string[] = []
    for (const a of edge) {
      for (const b of near.get(a)!) {
        if (far.has(b)) continue
        far.set(b, d)
        most = d
        next.push(b)
      }
    }
    edge = next
  }
  // The head's own seams first, then a step for every cell of the way.
  const step = Math.min(T.step, T.run / (most + 1))
  const at = (d: number) => T.blood + (d + 1) * step
  const veins: Vein[] = []
  for (const [a, to] of near) {
    for (const b of to) {
      const da = far.get(a), db = far.get(b)
      // One way only: from the nearer corner (of two as near, from the first).
      if (da === undefined || db === undefined || da > db || (da === db && a > b)) continue
      const [ax, ay] = a.split(',').map(Number) as [number, number], [bx, by] = b.split(',').map(Number) as [number, number]
      const from = da === 0 && db === 0 ? T.blood : at(da)
      veins.push({ ax, ay, bx, by, from, to: from + step })
    }
  }
  const cells = group.cells.map((f, i) => {
    const d = Math.min(...cornersOf(f.x, f.y).map(([a, b]) => far.get(corner(a, b)) ?? most))
    return { id: f.id, x: f.x, y: f.y, at: i ? at(d) + step * 0.5 : T.blood }
  })
  const joined = Math.max(...veins.map((v) => v.to), ...cells.map((k) => k.at)) + T.breath
  const hit = joined + T.seal + T.fall
  return {
    id: group.id, name: group.name, cells, veins, c, view, W, H,
    zoomIn: smoothZoom({ x: cam.cx, y: cam.cy, w: W / cam.s }, { x: view.x, y: view.y, w: W / s }),
    seal: Math.round(clamp(Math.min(w, h) * s * 0.72, 124, Math.min(W, H) * 0.32)),
    t: { beat: T.beat, blood: T.blood, joined, land: joined + T.jump, hit, end: hit + T.stay },
  }
}

export interface UnionLook {
  /** ms from the start. */
  t: number
  cx: number; cy: number; s: number
  /** How dark the wall round the group is, 0..UNION_DIM. */
  dim: number
  /** The group's jump: how high it is, 0..1; how much its seams shine with the beat, 0..1. */
  jump: number
  shine: number
  /** The blood in the seams, 1 while it is there → 0 at the end. */
  blood: number
  /** The seal: how big (1 lying there), how much of it shows, its shake; null before it falls. */
  seal: { k: number; a: number; hit: number | null } | null
  /** The name's plate, 0..1. */
  plate: number
}

/** How one moment of the finale looks, t ms from its start. */
export function unionAt(p: UnionPlan, t: number): UnionLook {
  const v = p.zoomIn.at(cruise(span(t, 0, T.move), 0.3))
  const { joined, land, hit, end } = p.t
  const out = 1 - smooth(span(t, end - T.out, end))
  const fall = span(t, hit - T.fall, hit)
  return {
    t, cx: v.x, cy: v.y, s: p.W / v.w,
    dim: UNION_DIM * smooth(span(t, T.dim0, T.dim1)) * out,
    jump: t >= joined && t < land ? Math.sin(Math.PI * span(t, joined, land)) : 0,
    shine: Math.max(0, ...[joined, hit].map((at) => (t < at ? 0 : Math.exp(-(t - at) / 340)))),
    blood: out,
    seal: t < hit - T.fall ? null : { k: lerp(2.6, 1, fall ** 2), a: Math.min(1, fall * 3) * out, hit: t < hit ? null : t - hit },
    plate: easeOutBack(span(t, hit + 250, hit + 650)) * out,
  }
}

/** How high a cell hops, `age` ms after the blood reached it: one hop and a small one after it, 0..1. */
export function hopAt(age: number): number {
  if (age <= 0 || age >= T.hop * 1.5) return 0
  return age < T.hop ? Math.sin((Math.PI * age) / T.hop) : 0.22 * Math.sin((Math.PI * (age - T.hop)) / (T.hop / 2))
}

/** What the finale needs of the heart (canvas/heartFx.ts). */
export interface UnionHeart {
  lastBeat: number
  waves: Wave[]
  drops: Drop[]
  thump(level: number): void
  finaleSound(kind: FinaleSound, secs?: number): void
  deedSound(kind: DeedSound): void
  fanfare(): void
}

export interface UnionDeps {
  cam: Camera
  heart: UnionHeart
  /** Effects off (or reduced motion): no waves, no specks of wax. */
  still(): boolean
  /** The system asks for less motion: no finale, the view jumps to the group. */
  reduced(): boolean
  redraw(): void
  /** Window listeners for onKey / onPress: on while the finale plays. */
  listen(on: boolean): void
  now?: () => number
}

/** A cue this late (the tab was hidden) still happens, in silence. */
const LATE_MS = 600
/** Never more drips than this, however many cells the blood reaches. */
const DRIPS = 10

type Cue = 'move' | 'beat' | 'drip' | 'joined' | 'land' | 'fall' | 'hit' | 'joy'

/** What sounds and what sets off, when (ms from the start), in order. */
export function unionCues(p: UnionPlan): [number, Cue][] {
  const reached = p.cells.map((c) => c.at).sort((a, b) => a - b)
  const every = Math.max(1, Math.ceil(reached.length / DRIPS))
  const drips = reached.filter((_, i) => i % every === 0)
  return ([
    [0, 'move'], [p.t.beat, 'beat'], ...drips.map((at): [number, Cue] => [at, 'drip']),
    [p.t.joined, 'joined'], [p.t.land, 'land'], [p.t.hit - T.fall, 'fall'], [p.t.hit, 'hit'], [p.t.hit + 280, 'joy'],
  ] as [number, Cue][]).sort((a, b) => a[0] - b[0])
}

export type Union = ReturnType<typeof createUnion>

export function createUnion(deps: UnionDeps) {
  const { cam, heart } = deps
  const now = deps.now ?? (() => performance.now())
  let run: { plan: UnionPlan; t0: number; cues: [number, Cue][]; cue: number; done: (arrived: boolean) => void } | null = null
  let look: UnionLook | null = null

  function toEnd(p: UnionPlan) {
    cam.cx = p.view.x; cam.cy = p.view.y; cam.s = p.view.s
    clampCenter(cam)
  }
  function stop() {
    run = null
    look = null
    deps.listen(false)
  }

  /** Plays the finale for a group; true once it is over (false: something else replaced it). */
  function play(group: UnionGroup): Promise<boolean> {
    skip(false)
    if (!cam.width || !group.cells.length) return Promise.resolve(true)
    const plan = planUnion(cam, group)
    if (deps.reduced()) {
      toEnd(plan)
      heart.fanfare()
      deps.redraw()
      return Promise.resolve(true)
    }
    return new Promise((resolve) => {
      run = { plan, t0: now(), cues: unionCues(plan), cue: 0, done: resolve }
      look = unionAt(plan, 0)
      deps.listen(true)
      deps.redraw()
    })
  }

  /** Ends it now, the view on the group. `arrived` false: something else replaces it. */
  function skip(arrived = true) {
    const r = run
    if (!r) return
    const joyed = now() - r.t0 >= r.plan.t.hit + 280
    stop()
    if (arrived) {
      toEnd(r.plan)
      if (!joyed) heart.fanfare()
    }
    deps.redraw()
    r.done(arrived)
  }

  /** Moves it on, once a frame before drawing: its cues, its look, the camera. */
  function step(t1: number) {
    const r = run
    if (!r) return
    const t = t1 - r.t0
    while (r.cue < r.cues.length && r.cues[r.cue]![0] <= t) {
      const [at, cue] = r.cues[r.cue++]!
      fire(r.plan, cue, r.t0 + at, t - at > LATE_MS)
    }
    if (t >= r.plan.t.end) {
      stop()
      toEnd(r.plan)
      r.done(true)
      return
    }
    look = unionAt(r.plan, t)
    cam.cx = look.cx; cam.cy = look.cy; cam.s = look.s
  }

  /** One cue: its effects (unless still) at `at`, its sound (unless late). */
  function fire(p: UnionPlan, cue: Cue, at: number, late: boolean) {
    const fxOn = !deps.still()
    const wave = (speed: number, a: number, w: number, rgb: string, max = 900) => {
      if (fxOn) heart.waves.push({ at, speed, max, a, w, rgb, x: p.c.x, y: p.c.y })
    }
    switch (cue) {
      case 'move':
        if (!late) heart.finaleSound('tilt')
        break
      case 'beat':
        heart.lastBeat = at
        if (!late) heart.thump(1)
        break
      case 'drip':
        if (!late) heart.deedSound('drip')
        break
      case 'joined':
        heart.lastBeat = at
        if (!late) heart.thump(1.4)
        break
      case 'land':
        wave(520, 0.5, 12, '255, 90, 112')
        if (!late) heart.finaleSound('slam')
        break
      case 'fall':
        if (!late) heart.finaleSound('whistle', T.fall / 1000)
        break
      case 'hit':
        heart.lastBeat = at
        wave(640, 0.5, 10, '255, 170, 140')
        if (fxOn) {
          // Specks of wax thrown out from under it.
          const colors = ['#D24B3E', '#9A2124', '#EC7F69', '#7B171D', '#B7302B']
          for (let i = 0; i < 46; i++) {
            const a = Math.random() * Math.PI * 2, sp = (110 + Math.random() * 330) / p.view.s
            heart.drops.push({
              at, ox: p.c.x + (Math.cos(a) * p.seal * 0.36) / p.view.s, oy: p.c.y + (Math.sin(a) * p.seal * 0.36) / p.view.s,
              vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 420 + Math.random() * 520, size: 3 + Math.floor(Math.random() * 3) * 2, color: colors[i % colors.length]!,
            })
          }
        }
        if (!late) heart.deedSound('stamp')
        break
      case 'joy':
        if (!late) heart.fanfare()
        break
    }
  }

  return {
    get look() { return look },
    get plan() { return run?.plan ?? null },
    /** It is playing: keep drawing. */
    get active() { return !!run },
    play, skip, step,
    /** A click or a tap anywhere skips it (not right at its start). */
    onPress() {
      if (run && now() - run.t0 >= 250) skip()
    },
    onKey(e: KeyboardEvent) {
      if (run && keySkips(e, now() - run.t0)) skip()
    },
  }
}
