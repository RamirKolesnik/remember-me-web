import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEART } from '../app/shared/wall.ts'
import { createCamera, heartFitPx } from '../app/canvas/camera.ts'
import { ARRIVE_MS, BUY_TOTAL_MS, centerOf, createFlights, endScale, FINALE_MS, planFlight, type Flight, type FlightDeps } from '../app/canvas/flight.ts'
import { drawFlight } from '../app/canvas/layers/flight.ts'
import { makeScene } from '../app/canvas/layers/scene.ts'

const FAR = { id: 7, x: 300, y: 320, size: 1 }

/** A camera far from the heart, and flights on a clock the test moves by hand. */
function setup(over: Partial<FlightDeps> = {}) {
  const clock = { t: 10_000 }
  const cam = createCamera(4)
  cam.width = 1000; cam.height = 800; cam.cx = 100; cam.cy = 100
  const heart = { lastBeat: 0, drops: 0, dropSound() { this.drops++ } }
  const log = { listen: [] as boolean[], celebrated: 0, game: 0, presses: 0, beats: 0, draws: 0 }
  const timers: (() => void)[] = []
  const flights = createFlights({
    cam,
    heart,
    celebrate: () => { log.celebrated++ },
    redraw: () => { log.draws++ },
    reduced: () => false,
    listen: (on) => { log.listen.push(on) },
    game: { step: () => { log.game++ }, press: () => { log.presses++ }, beat: () => { log.beats++ } },
    now: () => clock.t,
    later: (fn) => { timers.push(fn) },
    ...over,
  })
  return { flights, cam, clock, heart, log, timers }
}

const key = (k: string, tag = 'BODY') => {
  const e = { key: k, target: { tagName: tag, isContentEditable: false }, stopped: false, preventDefault() {}, stopPropagation() { e.stopped = true } }
  return e as unknown as KeyboardEvent & { stopped: boolean }
}
const press = {} as PointerEvent

test('plan: phases in order; a purchase falls, beats and takes ~14 s, a search is quicker', () => {
  const cam = createCamera(4)
  cam.width = 1000; cam.height = 800
  const buy = planFlight(cam, FAR, 'birth', 0)
  assert.ok(buy.fall)
  assert.ok(buy.aEnd < buy.fallEnd && buy.fallEnd < buy.beatEnd && buy.beatEnd < buy.bEnd && buy.bEnd < buy.cEnd)
  assert.ok(buy.cEnd >= BUY_TOTAL_MS - 1 && buy.cEnd < BUY_TOTAL_MS + 3000)
  // A purchase follows the drop close all the way.
  assert.equal(buy.sPeak, buy.sClose)
  const look = planFlight(cam, FAR, 'select', 0)
  assert.ok(!look.fall)
  assert.equal(look.fallEnd, look.aEnd)
  assert.ok(look.cEnd > 6000 && look.cEnd < 10000)
  assert.ok(look.sPeak <= look.sClose)
  // Time share → share of the way: from 0 to 1, never back.
  assert.equal(look.pace[0], 0)
  assert.equal(look.pace[look.pace.length - 1], 1)
  for (let i = 1; i < look.pace.length; i++) assert.ok(look.pace[i]! >= look.pace[i - 1]!)
  // The game's view holds the heart and the frame.
  const v = buy.syncView
  for (const x of [HEART.cx, FAR.x]) assert.ok(Math.abs(x - v.x) * v.s < cam.width / 2)
  assert.equal(buy.sEnd, endScale(cam, 1))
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

test('a search flight: to the heart, its beat, along the way, in to the frame, then the card', async () => {
  const { flights, cam, clock, heart, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(FAR).then((a) => { arrived = a })
  const f = flights.flight!
  assert.deepEqual(log.listen, [true])
  // Halfway to the heart the view has moved off its start.
  flights.step(clock.t + f.aEnd / 2)
  assert.ok(cam.cx > 100 && cam.cx < HEART.cx)
  // On the heart: the heart beats once, no drop sound for a search.
  flights.step(clock.t + f.aEnd + 10)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [HEART.cx, HEART.cy, Math.min(heartFitPx(cam), f.sEnd)])
  assert.equal(heart.lastBeat, clock.t + f.fallEnd)
  assert.equal(heart.drops, 0)
  // Along the way the view follows the drop.
  flights.step(clock.t + (f.beatEnd + f.bEnd) / 2)
  assert.ok(Math.hypot(cam.cx - HEART.cx, cam.cy - HEART.cy) > 5)
  assert.equal(flights.finaleState(7, clock.t), null)
  // The end: the view on the frame, the arrival plays, the card opens at once.
  const end = clock.t + f.cEnd + 1
  flights.step(end)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.equal(flights.flight, null)
  assert.deepEqual(log.listen, [true, false])
  assert.deepEqual([cam.cx, cam.cy, cam.s], [300.5, 320.5, f.sEnd])
  assert.equal(flights.arrival?.at, end)
  assert.equal(log.celebrated, 0)
  assert.ok(flights.active)
  // The arrival fades out after ARRIVE_MS.
  flights.step(end + ARRIVE_MS)
  assert.equal(flights.arrival, null)
  assert.ok(!flights.active)
})

test('a purchase: the drop falls with its sound, then the game takes over', () => {
  const { flights, clock, heart, log } = setup()
  flights.flyTo(FAR, 'birth')
  const f = flights.flight!
  assert.deepEqual(flights.finaleState(7, clock.t), { hide: true })
  assert.equal(flights.finaleState(8, clock.t), null)
  flights.step(clock.t + f.fallEnd + 1)
  assert.equal(heart.drops, 1)
  flights.step(clock.t + f.fallEnd + 2)
  assert.equal(heart.drops, 1)
  flights.step(clock.t + f.bEnd + 1)
  assert.equal(log.game, 1)
  assert.ok(flights.flight)
})

test('a gift: wrapped during the flight; once the game is won the photo comes out of a flash', () => {
  const { flights, clock } = setup()
  flights.flyTo(FAR, 'unwrap')
  assert.deepEqual(flights.finaleState(7, clock.t), { box: true })
  const f = flights.flight!
  // The game's celebration: the photo comes out of a flash.
  f.sync = { doneAt: clock.t } as Flight['sync']
  assert.deepEqual(flights.finaleState(7, clock.t + 350), { k: 0.5, kind: 'birth' })
  assert.equal(flights.finaleState(7, clock.t + 700), null)
})

test('land: the game is over, the view on the frame, done', async () => {
  const { flights, cam, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(FAR, 'birth').then((a) => { arrived = a })
  const f = flights.flight!
  flights.land(f)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.equal(flights.flight, null)
  assert.deepEqual(log.listen, [true, false])
  assert.deepEqual([cam.cx, cam.cy], [300.5, 320.5])
})

test('skip: the view jumps to the frame; a purchase still celebrates, unless the game already did', async () => {
  const { flights, cam, log } = setup()
  let arrived: boolean | null = null
  flights.flyTo(FAR, 'birth').then((a) => { arrived = a })
  flights.skip()
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.deepEqual([cam.cx, cam.cy], [300.5, 320.5])
  assert.equal(log.celebrated, 1)
  flights.flyTo(FAR, 'birth')
  flights.flight!.sync = { doneAt: 1 } as Flight['sync']
  flights.skip()
  assert.equal(log.celebrated, 1)
  // A new flight replaces the old one: the old one did not arrive.
  let first: boolean | null = null
  flights.flyTo(FAR).then((a) => { first = a })
  flights.flyTo({ x: 600, y: 600, size: 2 })
  await Promise.resolve()
  assert.equal(first, false)
  assert.equal(flights.flight?.x, 600)
})

test('keys: the starting Enter passes, Esc skips, typing does not; in the game Space beats', () => {
  const { flights, clock, log } = setup()
  flights.flyTo(FAR)
  flights.onKey(key('Enter'))
  assert.ok(flights.flight)
  clock.t += 200
  flights.onKey(key('a', 'INPUT'))
  assert.ok(flights.flight)
  const esc = key('Escape')
  flights.onKey(esc)
  assert.ok(esc.stopped)
  assert.equal(flights.flight, null)

  flights.flyTo(FAR, 'birth')
  clock.t += 200
  flights.flight!.sync = { doneAt: 0 } as Flight['sync']
  flights.onKey(key(' '))
  flights.onKey(key('x'))
  assert.equal(log.beats, 1)
  assert.ok(flights.flight)
  flights.onKey(key('Escape'))
  assert.equal(flights.flight, null)
})

test('presses: a quick one right after the start passes; later one skips; in the game it goes to the game', () => {
  const { flights, clock, log } = setup()
  flights.flyTo(FAR)
  flights.onPress(press)
  assert.ok(flights.flight)
  clock.t += 300
  flights.onPress(press)
  assert.equal(flights.flight, null)

  flights.flyTo(FAR, 'birth')
  clock.t += 300
  flights.flight!.sync = { doneAt: 0 } as Flight['sync']
  flights.onPress(press)
  assert.equal(log.presses, 1)
  assert.ok(flights.flight)
})

test('a plain-arrival birth: the light fades over FINALE_MS, the card after it', async () => {
  // A flight to the heart has no way to travel: the "birth" goes straight to the game,
  // so the timed finale is tested on an arrival made by hand through a search.
  const { flights, clock, timers } = setup()
  flights.flyTo(FAR)
  const f = flights.flight!
  f.finale = 'birth'
  f.fall = false
  flights.step(clock.t + f.cEnd + 1)
  const at = flights.arrival!.at
  assert.equal(timers.length, 1)
  assert.deepEqual(flights.finaleState(7, at + FINALE_MS.birth / 2), { k: 0.5, kind: 'birth' })
  assert.equal(flights.finaleState(7, at + FINALE_MS.birth), null)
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
