import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCamera, screenX, screenY } from '../app/canvas/camera.ts'
import { centerOf, planFlight, type Flight } from '../app/canvas/flight.ts'
import { cellBox, createFinale, SYNC_AUTO_MS, SYNC_BEAT_MS, SYNC_HOLD_MS, SYNC_IN_MS, SYNC_OUT_MS, SYNC_RETURN_MS, type FinaleDeps } from '../app/canvas/finale.ts'
import { drawFinale } from '../app/canvas/layers/finale.ts'
import { makeScene } from '../app/canvas/layers/scene.ts'

const FAR = { id: 7, x: 300, y: 320, size: 1 }

/** A purchase flight that has just handed over to the game, on a clock the test moves by hand. */
function setup(over: Partial<FinaleDeps> = {}) {
  const clock = { t: 50_000 }
  const cam = createCamera(4)
  cam.width = 1000; cam.height = 800
  const f: Flight = { ...planFlight(cam, FAR, 'birth', 0), done: () => {} }
  const c = centerOf(f)
  cam.cx = c.x; cam.cy = c.y; cam.s = f.sClose
  const log = { thumps: [] as number[], chimes: [] as number[], celebrated: 0, landed: 0, draws: 0 }
  const heart = {
    lastBeat: 0,
    ceremonyThump(k = 1) { log.thumps.push(k) },
    chime(i: number) { log.chimes.push(i) },
  }
  let current: Flight | null = f
  const game = createFinale({
    cam,
    heart,
    flight: () => current,
    celebrate: () => { log.celebrated++ },
    land: () => { log.landed++; current = null },
    redraw: () => { log.draws++ },
    now: () => clock.t,
    ...over,
  })
  /** Moves the clock and runs the game a frame. */
  const at = (t: number) => { clock.t = t; if (current) game.step(f, t) }
  return { game, cam, f, clock, heart, log, at }
}

test('the view widens to the whole way, then the game goes live and the big heart beats', () => {
  const { game, cam, f, log, at } = setup()
  const t0 = 50_000
  at(t0)
  assert.ok(f.sync)
  assert.ok(!game.live())
  at(t0 + SYNC_IN_MS / 2)
  assert.ok(cam.s > f.syncView.s && cam.s < f.sClose)
  at(t0 + SYNC_IN_MS)
  assert.ok(game.live())
  assert.ok(Math.abs(cam.s - f.syncView.s) < 1e-6)
  assert.equal(log.thumps.length, 0)
  at(t0 + SYNC_IN_MS + 500)
  at(t0 + SYNC_IN_MS + 500 + SYNC_BEAT_MS)
  assert.deepEqual(log.thumps, [0.7, 0.7])
})

test('taps: a double tap is one, three at most; each sends blood back that beats the heart on arrival', () => {
  const { game, f, log, at, clock, heart } = setup()
  const live = 50_000 + SYNC_IN_MS
  at(50_000)
  // Before the game is live a tap does nothing.
  game.tap()
  assert.equal(log.chimes.length, 0)
  at(live)
  game.tap()
  clock.t += 100
  game.tap()
  assert.equal(f.sync!.hits, 1)
  for (let i = 0; i < 4; i++) { clock.t += 300; game.tap() }
  assert.equal(f.sync!.hits, 3)
  assert.deepEqual(log.chimes, [0, 1, 2])
  // The third arrival closes the circle: the celebration, once.
  at(clock.t + SYNC_RETURN_MS)
  assert.equal(log.celebrated, 1)
  assert.ok(f.sync!.doneAt > 0)
  assert.equal(heart.lastBeat, f.sync!.doneAt)
  assert.ok(!game.live())
  assert.ok(log.thumps.filter((k) => k === 1).length === 3)
})

test('no taps: the heart finishes by itself, then the view closes in and the game lands', () => {
  const { cam, f, log, at } = setup()
  const live = 50_000 + SYNC_IN_MS
  at(50_000)
  at(live)
  at(live + SYNC_AUTO_MS - 10)
  assert.equal(log.celebrated, 0)
  const done = live + SYNC_AUTO_MS + 1
  at(done)
  assert.equal(log.celebrated, 1)
  // The congratulation holds, then the view closes in on the frame.
  const s = cam.s
  at(done + SYNC_HOLD_MS - 10)
  assert.equal(cam.s, s)
  at(done + SYNC_HOLD_MS + SYNC_OUT_MS / 2)
  assert.ok(cam.s > s && cam.s < f.sEnd)
  assert.equal(log.landed, 0)
  at(done + SYNC_HOLD_MS + SYNC_OUT_MS)
  assert.equal(log.landed, 1)
})

test('hit: only on the little heart (with slack), only while the game waits for taps', () => {
  const { game, cam, f, at } = setup()
  at(50_000)
  const c = centerOf(f)
  const x = screenX(cam, c.x), y = screenY(cam, c.y)
  assert.ok(game.hit(x, y))
  // A desktop heart is at least 72 px, plus 10 px of slack.
  assert.ok(game.hit(x + 45, y - 45))
  assert.ok(!game.hit(x + 47, y))
  f.sync!.doneAt = 1
  assert.ok(!game.hit(x, y))
})

test('cellBox: at least 44 px on a phone, 72 on a desktop, the frame itself when bigger', () => {
  const view = (s: number, width: number) => ({ s, width, sx: (x: number) => x * s, sy: (y: number) => y * s })
  assert.equal(cellBox(view(2, 400), FAR).cs, 44)
  assert.equal(cellBox(view(2, 400), FAR).r, 22 + 16)
  assert.equal(cellBox(view(2, 1000), FAR).cs, 72)
  assert.equal(cellBox(view(2, 1000), { x: 0, y: 0, size: 50 }).cs, 100)
  assert.deepEqual([cellBox(view(2, 1000), FAR).x, cellBox(view(2, 1000), FAR).y], [601, 641])
})

/** A 2D context that only writes down what it is asked to do. */
function recorder() {
  const calls: string[] = []
  const texts: string[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === 'measureText') return (t: string) => ({ width: t.length * 7 })
      if (name === 'fillText') return (t: string) => { texts.push(t); calls.push(name) }
      return () => { calls.push(name) }
    },
    set(target, name: string, value) { target[name] = value; return true },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, texts }
}

test('drawFinale: nothing without the game; blood back and the sleeping heart; then the number', () => {
  const { cam, f, game, at, clock } = setup()
  const scene = () => makeScene(cam, { min: 0, max: 1001 }, 0, false)
  const numberOf = (id: number) => (id === FAR.id ? 1234 : null)
  const empty = recorder()
  drawFinale(empty.ctx, scene(), { flight: f, numberOf, now: 0, dpr: 1 })
  assert.equal(empty.calls.length, 0)

  at(50_000)
  at(50_000 + SYNC_IN_MS)
  game.tap()
  const mid = recorder()
  drawFinale(mid.ctx, scene(), { flight: f, numberOf, now: clock.t + SYNC_RETURN_MS / 2, dpr: 1 })
  assert.ok(mid.calls.includes('stroke'))
  assert.ok(mid.calls.includes('fillRect'))
  assert.equal(mid.texts.length, 0)

  f.sync!.doneAt = clock.t
  const end = recorder()
  drawFinale(end.ctx, scene(), { flight: f, numberOf, now: clock.t + SYNC_HOLD_MS / 2, dpr: 1 })
  assert.ok(end.texts.some((t) => t.includes('1,234')))
})
