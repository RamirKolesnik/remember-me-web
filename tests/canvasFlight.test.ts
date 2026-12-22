import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEART } from '../app/shared/wall.ts'
import { createCamera, heartFitPx } from '../app/canvas/camera.ts'
import { ARRIVE_MS, centerOf, createFlights, endScale, keySkips, planFlight, type FlightDeps } from '../app/canvas/flight.ts'
import { drawFlight } from '../app/canvas/layers/flight.ts'
import { makeScene } from '../app/canvas/layers/scene.ts'

const FAR = { id: 7, x: 300, y: 320, size: 1 }

/** A camera far from the heart, and flights on a clock the test moves by hand. */
function setup(over: Partial<FlightDeps> = {}) {
  const clock = { t: 10_000 }
  const cam = createCamera(4)
  cam.width = 1000; cam.height = 800; cam.cx = 100; cam.cy = 100
  const heart = { lastBeat: 0 }
  const log = { listen: [] as boolean[], draws: 0 }
  const flights = createFlights({
    cam,
    heart,
    redraw: () => { log.draws++ },
    reduced: () => false,
    listen: (on) => { log.listen.push(on) },
    now: () => clock.t,
    ...over,
  })
  return { flights, cam, clock, heart, log }
}

const key = (k: string, tag = 'BODY') => {
  const e = { key: k, target: { tagName: tag, isContentEditable: false }, stopped: false, prevented: false, preventDefault() { e.prevented = true }, stopPropagation() { e.stopped = true } }
  return e as unknown as KeyboardEvent & { stopped: boolean; prevented: boolean }
}

test('plan: phases in order, 7-10 s; the view widens along the way', () => {
  const cam = createCamera(4)
  cam.width = 1000; cam.height = 800
  const f = planFlight(cam, FAR, 0)
  assert.ok(f.aEnd < f.beatEnd && f.beatEnd < f.bEnd && f.bEnd < f.cEnd)
  assert.ok(f.cEnd > 6000 && f.cEnd < 10000)
  assert.ok(f.sPeak <= f.sClose)
  // Time share → share of the way: from 0 to 1, never back.
  assert.equal(f.pace[0], 0)
  assert.equal(f.pace[f.pace.length - 1], 1)
  for (let i = 1; i < f.pace.length; i++) assert.ok(f.pace[i]! >= f.pace[i - 1]!)
  assert.equal(f.sEnd, endScale(cam, 1))
})

test('the heart\'s own frame: the view ends on the heart\'s center', () => {
  assert.deepEqual(centerOf({ x: HEART.x, y: HEART.y, size: HEART.size }), { x: HEART.cx, y: HEART.cy })
  assert.deepEqual(centerOf(FAR), { x: 300.5, y: 320.5 })
})

test('reduced motion (or no canvas yet): the view jumps, no flight', async () => {
  const { flights, cam, log } = setup({ reduced: () => true })
  assert.equal(await flights.flyTo(FAR), true)
  assert.equal(flights.flight, null)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [300.5, 320.5, endScale(cam, 1)])
  assert.deepEqual(log.listen, [])
})

test('a flight: to the heart, its beat, along the way, in to the frame, then the card', async () => {
  const { flights, cam, clock, heart, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(FAR).then((a) => { arrived = a })
  const f = flights.flight!
  assert.deepEqual(log.listen, [true])
  // Halfway to the heart the view has moved off its start.
  flights.step(clock.t + f.aEnd / 2)
  assert.ok(cam.cx > 100 && cam.cx < HEART.cx)
  // On the heart: the heart beats once.
  flights.step(clock.t + f.aEnd + 10)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [HEART.cx, HEART.cy, Math.min(heartFitPx(cam), f.sEnd)])
  assert.equal(heart.lastBeat, clock.t + f.aEnd)
  // Along the way the view follows the drop.
  flights.step(clock.t + (f.beatEnd + f.bEnd) / 2)
  assert.ok(Math.hypot(cam.cx - HEART.cx, cam.cy - HEART.cy) > 5)
  // The end: the view on the frame, the arrival plays, the card opens at once.
  const end = clock.t + f.cEnd + 1
  flights.step(end)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.equal(flights.flight, null)
  assert.deepEqual(log.listen, [true, false])
  assert.deepEqual([cam.cx, cam.cy, cam.s], [300.5, 320.5, f.sEnd])
  assert.equal(flights.arrival?.at, end)
  assert.ok(flights.active)
  // The arrival fades out after ARRIVE_MS.
  flights.step(end + ARRIVE_MS)
  assert.equal(flights.arrival, null)
  assert.ok(!flights.active)
})

test('skip: the view jumps to the frame; a new flight replaces the old one, which did not arrive', async () => {
  const { flights, cam } = setup()
  let arrived: boolean | null = null
  flights.flyTo(FAR).then((a) => { arrived = a })
  flights.skip()
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.deepEqual([cam.cx, cam.cy], [300.5, 320.5])
  let first: boolean | null = null
  flights.flyTo(FAR).then((a) => { first = a })
  flights.flyTo({ x: 600, y: 600, size: 2 })
  await Promise.resolve()
  assert.equal(first, false)
  assert.equal(flights.flight?.x, 600)
})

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

/** A 2D context that only counts what is drawn. */
function recorder() {
  const calls: string[] = []
  return {
    calls,
    ctx: new Proxy({} as Record<string, unknown>, {
      get: (o, k) => (k in o ? o[k as string] : (...a: unknown[]) => { calls.push(String(k)); return a }),
      set: (o, k, v) => { o[k as string] = v; return true },
    }) as unknown as CanvasRenderingContext2D,
  }
}

test('drawFlight: nothing without a flight; the drop and the way during it; the ring on arrival', () => {
  const { flights, cam, clock } = setup()
  const sc = () => makeScene(cam, { min: 0, max: 1001 }, 0, false)
  const none = recorder()
  drawFlight(none.ctx, sc(), null, null, clock.t)
  assert.equal(none.calls.length, 0)

  flights.flyTo(FAR)
  const f = flights.flight!
  const mid = clock.t + (f.beatEnd + f.bEnd) / 2
  flights.step(mid)
  const way = recorder()
  drawFlight(way.ctx, sc(), flights.flight, null, mid)
  assert.ok(way.calls.filter((c) => c === 'stroke').length >= 2)

  const end = clock.t + f.cEnd + 1
  flights.step(end)
  const ring = recorder()
  drawFlight(ring.ctx, sc(), null, flights.arrival, end + 100)
  assert.ok(ring.calls.includes('arc'))
  const gone = recorder()
  drawFlight(gone.ctx, sc(), null, flights.arrival, end + ARRIVE_MS)
  assert.equal(gone.calls.length, 0)
})
