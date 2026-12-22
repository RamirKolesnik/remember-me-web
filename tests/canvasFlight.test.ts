import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEART } from '../app/shared/wall.ts'
import { createCamera, type Camera } from '../app/canvas/camera.ts'
import {
  centerOf, createFlights, endScale, flightAt, HOP_MS, keySkips, planFlight, rippleLift,
  type FlightDeps, type FlightPlan,
} from '../app/canvas/flight.ts'
import { drawFlight, drawFlightGlow, type FlightInput } from '../app/canvas/layers/flight.ts'
import { LOCKET, makeScene } from '../app/canvas/layers/scene.ts'
import type { FlightSound } from '../app/canvas/heartFx.ts'
import type { Wave } from '../app/canvas/layers/waves.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

/** A laptop screen, the view on a frame a little off the heart. */
function screen(over: Partial<Camera> = {}): Camera {
  return { ...createCamera(14), width: 1440, height: 900, cx: 470.5, cy: 480.5, ...over }
}
const NEIGHBOUR = { id: 6, x: 472, y: 481, size: 1 }
const MID = { id: 7, x: 430, y: 440, size: 1 }
const FAR = { id: 9, x: 120, y: 860, size: 1 }
const OWN_HEART = { id: 10, x: HEART.x, y: HEART.y, size: HEART.size }

test('plan: the timeline in order; the card opens 1.7-2.9 s after the start, sooner for a neighbour', () => {
  for (const f of [NEIGHBOUR, MID, FAR]) {
    const { T } = planFlight(screen(), f)
    assert.ok(T.go0 < T.lift && T.lift - 50 <= T.land0 && T.land0 < T.go1 && T.go1 < T.land1, 'up, across, down')
    assert.ok(T.hop < T.land1 && T.land1 < T.arrive && T.arrive < T.answer && T.answer < T.end, 'the hop, the card, the answer')
    assert.ok(T.arrive >= 1700 && T.arrive <= 2850)
  }
  assert.ok(planFlight(screen(), NEIGHBOUR).T.arrive < planFlight(screen(), FAR).T.arrive)
})

test('plan: the wall turns so the frame lies straight up the screen; a neighbour\'s barely tilts and does not turn', () => {
  for (const f of [MID, FAR]) {
    const p = planFlight(screen(), f)
    const dx = p.c.x - p.start.x, dy = p.c.y - p.start.y
    const rx = dx * Math.cos(p.theta) - dy * Math.sin(p.theta), ry = dx * Math.sin(p.theta) + dy * Math.cos(p.theta)
    assert.ok(Math.abs(rx) < 1e-9, 'straight ahead')
    assert.ok(ry < 0, 'up the screen')
    assert.ok(Math.abs(p.theta) <= Math.PI)
  }
  const near = planFlight(screen(), NEIGHBOUR), far = planFlight(screen(), FAR)
  assert.ok(Math.abs(near.theta) < 1e-12)
  assert.ok(near.k < 0.35 && far.k === 1)
  assert.ok(near.alpha < far.alpha / 3)
  // A narrow screen tilts a little less.
  assert.ok(planFlight(screen({ width: 390, height: 760 }), FAR).alpha < far.alpha)
})

test('plan: from the view as it is to the frame\'s view, low over the wall; the heart\'s own frame', () => {
  const cam = screen()
  const p = planFlight(cam, MID)
  assert.deepEqual(p.start, { x: cam.cx, y: cam.cy, s: cam.s })
  assert.deepEqual(p.view, { x: 430.5, y: 440.5, s: endScale(cam, 1) })
  assert.ok(p.sCruise >= 4.5 && p.sCruise <= Math.min(18, cam.s * 0.85) + 1e-9)
  assert.ok(p.PW > 2 * p.W && p.PH > 2 * p.H && p.AY < p.PH && p.R >= Math.hypot(p.AX, p.AY))
  assert.equal(p.beam.w % 4, 0)
  assert.deepEqual(p.cues.map((c) => c[1]), ['up', 'down', 'knock', 'answer'])
  const own = planFlight(cam, OWN_HEART)
  assert.deepEqual(own.c, { x: HEART.cx, y: HEART.cy })
  assert.deepEqual(own.box, LOCKET)
  assert.ok(own.onHeart)
  assert.deepEqual(centerOf(FAR), { x: 120.5, y: 860.5 })
})

test('a moment: flat at the start; tilted, turned and lit on the way; flat on the frame as the card opens', () => {
  const cam = screen()
  const p = planFlight(cam, FAR)
  const { T } = p
  const start = flightAt(p, 0)
  assert.equal(start.tilted, false)
  assert.deepEqual([start.cx, start.cy, start.ay], [cam.cx, cam.cy, p.H / 2])
  assert.ok(Math.abs(start.s - cam.s) < 1e-9)
  assert.equal(start.beam, null)
  // On the way: tilted all the way and turned, the far wall in the dark, the pillar over the frame.
  const mid = flightAt(p, (T.lift + T.land0) / 2)
  assert.ok(mid.tilted)
  assert.ok(Math.abs(mid.alpha - p.alpha) < 1e-9 && Math.abs(mid.theta - p.theta) < 1e-9)
  assert.ok(Math.abs(mid.ay - p.H * 0.7) < 1e-9 && mid.fog === 1)
  assert.deepEqual(mid.beam && [mid.beam.x, mid.beam.y], [p.c.x, p.c.y])
  assert.ok(mid.mark > 0.99)
  // The view goes straight to the frame, never back.
  let last = Infinity
  for (let t = 0; t <= T.arrive; t += 50) {
    const l = flightAt(p, t)
    const d = Math.hypot(l.cx - p.c.x, l.cy - p.c.y)
    assert.ok(d <= last + 1e-9)
    last = d
  }
  // Landed: flat, the frame's view, the pillar out.
  const end = flightAt(p, T.arrive)
  assert.equal(end.tilted, false)
  assert.ok(Math.abs(end.cx - p.c.x) < 1e-9 && Math.abs(end.cy - p.c.y) < 1e-9)
  assert.ok(Math.abs(end.s - p.view.s) < 1e-9)
  assert.equal(end.beam, null)
})

test('the landing: the frame hops back into its cell, the ripple spreads from it, the mark gives way to the card\'s rim', () => {
  const p = planFlight(screen(), MID)
  const { T } = p
  assert.equal(flightAt(p, T.hop - 1).hop, 0)
  assert.equal(flightAt(p, T.hop - 1).ripple, null)
  const up = flightAt(p, T.hop + HOP_MS / 2)
  assert.ok(up.hop > 0.5 && up.hop <= 0.8)
  assert.equal(flightAt(p, T.hop + HOP_MS).hop, 0)
  assert.ok(Math.abs(flightAt(p, T.hop + 1000).ripple! - 450) < 1e-9)
  assert.equal(flightAt(p, T.hop + 1300).ripple, null)
  assert.ok(flightAt(p, T.hop + 300).mark > 0.99)
  assert.equal(flightAt(p, T.hop + 640).mark, 0)
  // The heart's own frame stays in the locket.
  const own = planFlight(screen(), OWN_HEART)
  assert.equal(flightAt(own, own.T.hop + HOP_MS / 2).hop, 0)
  // The ripple lifts most where it is passing, less the further it has gone.
  assert.ok(rippleLift(100, 100, 20) > rippleLift(100, 160, 20))
  assert.ok(rippleLift(100, 100, 20) > rippleLift(400, 400, 20))
  assert.equal(rippleLift(100, 400, 20), 0)
})

/** The heart the flight talks to: its beat clock, its waves, the sounds it was asked for. */
function fakeHeart() {
  const sounds: [FlightSound, number | undefined][] = []
  const heart = { lastBeat: 0, waves: [] as Wave[], flightSound: (k: FlightSound, level?: number) => { sounds.push([k, level]) } }
  return { heart, sounds }
}

/** Flights on a clock the test moves by hand. */
function setup(over: Partial<FlightDeps> = {}) {
  const clock = { t: 10_000 }
  const cam = screen()
  const { heart, sounds } = fakeHeart()
  const log = { listen: [] as boolean[], stage: [] as (FlightPlan | null)[], draws: 0 }
  const flights = createFlights({
    cam,
    heart,
    still: () => false,
    reduced: () => false,
    stage: (p) => { log.stage.push(p) },
    redraw: () => { log.draws++ },
    listen: (on) => { log.listen.push(on) },
    now: () => clock.t,
    ...over,
  })
  return { flights, cam, clock, heart, sounds, log }
}

const kinds = (sounds: [FlightSound, number | undefined][]) => sounds.map((s) => s[0])

test('a flight: the camera over the tilted wall, the card as it lands, then the landing\'s tail', async () => {
  const { flights, cam, clock, heart, sounds, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(MID).then((a) => { arrived = a })
  const p = flights.flight!
  const t0 = clock.t
  assert.deepEqual(log.listen, [true])
  assert.deepEqual(log.stage, [p])
  assert.equal(flights.look?.tilted, false)
  // On the way: the camera follows the flight; the air goes up, then down.
  flights.step(t0 + 40)
  flights.step(t0 + (p.T.lift + p.T.land0) / 2)
  const look = flights.look!
  assert.ok(look.tilted)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [look.cx, look.cy, look.s])
  assert.deepEqual(kinds(sounds), ['up'])
  assert.ok(sounds[0]![1]! > 0.5, 'a long flight: louder')
  flights.step(t0 + p.T.land0 + 10)
  assert.deepEqual(kinds(sounds), ['up', 'down'])
  // The frame hops: its knock and a light ring from it; its cell is left to the hop.
  flights.step(t0 + p.T.hop + 50)
  assert.deepEqual(kinds(sounds), ['up', 'down', 'knock'])
  assert.equal(heart.waves.length, 1)
  assert.deepEqual([heart.waves[0]!.x, heart.waves[0]!.y, heart.waves[0]!.at], [p.c.x, p.c.y, t0 + p.T.hop + 40])
  assert.ok(flights.hides(MID.id))
  assert.ok(!flights.hides(MID.id + 1))
  // The card: the view on the frame, the camera the visitor's again, the stage let go.
  flights.step(t0 + p.T.arrive)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.equal(flights.flight, null)
  assert.ok(flights.active)
  assert.deepEqual(log.listen, [true, false])
  assert.deepEqual(log.stage, [p, null])
  assert.deepEqual([cam.cx, cam.cy, cam.s], [p.view.x, p.view.y, p.view.s])
  // The tail: the heart answers; the camera stays where the visitor puts it.
  cam.cx = 300
  flights.step(t0 + p.T.answer + 5)
  assert.equal(heart.lastBeat, t0 + p.T.answer)
  assert.equal(heart.waves.length, 2)
  assert.deepEqual(kinds(sounds), ['up', 'down', 'knock', 'answer'])
  assert.equal(cam.cx, 300)
  // The hop is over: the frame is back in its cell.
  flights.step(t0 + p.T.hop + HOP_MS + 10)
  assert.ok(!flights.hides(MID.id))
  // All over at T.end.
  flights.step(t0 + p.T.end)
  assert.ok(!flights.active)
  assert.equal(flights.look, null)
  assert.deepEqual(log.stage, [p, null])
})

test('with the effects off: no waves; the sounds and the heart\'s beat still', () => {
  const { flights, clock, heart, sounds } = setup({ still: () => true })
  const t0 = clock.t
  flights.flyTo(MID)
  const p = flights.plan!
  for (let t = 0; t < p.T.end; t += 100) flights.step(t0 + t)
  flights.step(t0 + p.T.end)
  assert.equal(heart.waves.length, 0)
  assert.deepEqual(kinds(sounds), ['up', 'down', 'knock', 'answer'])
  assert.equal(heart.lastBeat, t0 + p.T.answer)
  assert.ok(!flights.active)
})

test('back from a hidden tab: what was due happens in silence, and the card opens', async () => {
  const { flights, clock, heart, sounds } = setup()
  let arrived: boolean | null = null
  flights.flyTo(MID).then((a) => { arrived = a })
  const p = flights.plan!
  flights.step(clock.t + p.T.end + 5000)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.equal(sounds.length, 0)
  assert.equal(heart.lastBeat, clock.t + p.T.answer)
  assert.ok(!flights.active)
})

test('skip: the view jumps to the frame and nothing more plays; a new flight replaces the old one, which did not arrive', async () => {
  const { flights, cam, clock, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(MID).then((a) => { arrived = a })
  flights.step(clock.t + 500)
  flights.skip()
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.ok(!flights.active)
  assert.deepEqual([cam.cx, cam.cy], [430.5, 440.5])
  assert.deepEqual(log.listen, [true, false])
  assert.equal(log.stage.at(-1), null)
  let first: boolean | null = null
  flights.flyTo(MID).then((a) => { first = a })
  flights.flyTo(FAR)
  await Promise.resolve()
  assert.equal(first, false)
  assert.equal(flights.flight?.id, FAR.id)
})

test('once the card is open, a press or the wheel leaves the landing be; something new ends it', () => {
  const { flights, clock } = setup()
  flights.flyTo(MID)
  const p = flights.plan!
  flights.step(clock.t + p.T.arrive)
  flights.skip()
  assert.ok(flights.active)
  flights.onPress()
  assert.ok(flights.active)
  flights.skip(false)
  assert.ok(!flights.active)
})

test('reduced motion (or no canvas yet): the view jumps, no flight', async () => {
  const { flights, cam, log } = setup({ reduced: () => true })
  assert.equal(await flights.flyTo(FAR), true)
  assert.equal(flights.flight, null)
  assert.ok(!flights.active)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [120.5, 860.5, endScale(cam, 1)])
  assert.deepEqual(log.listen, [])
  assert.deepEqual(log.stage, [])
})

const key = (k: string, tag = 'BODY') => {
  const e = { key: k, target: { tagName: tag, isContentEditable: false }, stopped: false, prevented: false, preventDefault() { e.prevented = true }, stopPropagation() { e.stopped = true } }
  return e as unknown as KeyboardEvent & { stopped: boolean; prevented: boolean }
}

test('keys: the starting Enter passes, typing does not skip, Esc does and goes no further', () => {
  const { flights, clock } = setup()
  flights.flyTo(FAR)
  flights.onKey(key('Enter'))
  assert.ok(flights.flight)
  clock.t += 200
  flights.onKey(key('a', 'INPUT'))
  assert.ok(flights.flight)
  const esc = key('Escape')
  flights.onKey(esc)
  assert.ok(esc.stopped && esc.prevented)
  assert.equal(flights.flight, null)
  // Any other key skips too, and goes on to the page.
  const other = key('ArrowLeft')
  assert.equal(keySkips(other, 1000), true)
  assert.ok(!other.stopped)
  assert.equal(keySkips(key('Escape', 'TEXTAREA'), 1000), true)
})

test('presses: a quick one right after the start passes; a later one skips', () => {
  const { flights, clock } = setup()
  flights.flyTo(FAR)
  flights.onPress()
  assert.ok(flights.flight)
  clock.t += 300
  flights.onPress()
  assert.equal(flights.flight, null)
})

/** A 2D context that records what is drawn. */
function recorder() {
  const calls: { name: string; args: unknown[] }[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === 'measureText') return (t: string) => ({ width: t.length * 7 })
      if (name === 'createRadialGradient' || name === 'createLinearGradient') {
        return (...args: unknown[]) => { calls.push({ name, args }); return { addColorStop() {} } }
      }
      return (...args: unknown[]) => { calls.push({ name, args }) }
    },
    set(target, name: string, value) {
      target[name] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const count = (name: string) => calls.filter((c) => c.name === name).length
  return { ctx, calls, count }
}

const wallFrame = (over: Partial<WallFrame> = {}): WallFrame => ({
  id: 100, number: 12, x: 440, y: 440, size: 1, name: 'Bo', note: '', color: '#345678', ink: '#fff', initials: 'B',
  placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null as unknown as WallFrame['gift'], community: null, ...over,
})

test('drawFlight: the light\'s foot and the mark on the way; the frame hopping; the neighbours the ripple lifts', () => {
  const p = planFlight(screen(), MID)
  const target = wallFrame({ id: MID.id, x: MID.x, y: MID.y })
  const neighbour = wallFrame({ id: 100, x: MID.x + 3, y: MID.y })
  const run = (t: number, over: Partial<FlightInput> = {}, calm = false) => {
    const look = flightAt(p, t)
    const sc = makeScene({ cx: look.cx, cy: look.cy, s: look.s, width: 1440, height: 900 }, { min: 351, max: 650 }, 0, calm)
    const input: FlightInput = { plan: p, look, frame: target, near: () => [neighbour, target], photo: () => null, still: false, ...over }
    const under = recorder(), top = recorder()
    drawFlightGlow(under.ctx, sc, input)
    drawFlight(top.ctx, sc, input)
    return { under, top }
  }
  // At the very start: nothing yet.
  const start = run(0)
  assert.equal(start.under.calls.length, 0)
  assert.equal(start.top.calls.length, 0)
  // On the way: the glow under the frame and the rim over it; with the effects off, the rim alone.
  const way = run(p.T.lift)
  assert.equal(way.under.count('createRadialGradient'), 1)
  assert.equal(way.top.count('strokeRect'), 1)
  const calm = run(p.T.lift, {}, true)
  assert.equal(calm.under.calls.length, 0)
  assert.equal(calm.top.count('strokeRect'), 1)
  // The hop: the frame lifted (its shadow, face and light, its rim) and the neighbour the ripple has reached.
  const hop = run(p.T.hop + 260)
  assert.equal(hop.top.count('strokeRect'), 2)
  assert.ok(hop.top.count('fillRect') >= 6)
  // With the effects off no ripple; a frame not on the wall's list is only marked.
  assert.equal(run(p.T.hop + 260, { still: true }).top.count('strokeRect'), 1)
  const unknown = run(p.T.hop + 260, { still: true, frame: null })
  assert.equal(unknown.top.count('strokeRect'), 1)
  assert.equal(unknown.top.count('fillRect'), 0)
  // Long after: nothing left.
  assert.equal(run(p.T.hop + 1300).top.calls.length, 0)
})
