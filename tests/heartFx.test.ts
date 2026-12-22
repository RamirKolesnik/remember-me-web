import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { BOOM_MS, createHeartFx, EPIC_MS, HOLD_MS, type HeartFxDeps } from '../app/canvas/heartFx.ts'

/** A heart on a clock the test moves by hand. */
function setup(over: Partial<HeartFxDeps> = {}) {
  const clock = { t: 10_000 }
  let draws = 0
  const fx = createHeartFx({
    still: () => false,
    cellPx: () => 10,
    sound: () => true,
    ceremonySound: () => true,
    finaleLive: () => false,
    redraw: () => { draws++ },
    now: () => clock.t,
    ...over,
  })
  return { fx, clock, draws: () => draws }
}

test('pace: the wall’s own, quicker on hover, racing as a hold climbs, none during the purchase finale', () => {
  const { fx, clock } = setup()
  fx.beatEvery = 6
  assert.equal(fx.paceNow(clock.t), 6)
  fx.hover = true
  assert.equal(fx.paceNow(clock.t), 0.9)
  fx.hover = false
  fx.startHold()
  // A short press is still a tap: hover pace.
  assert.equal(fx.paceNow(clock.t + HOLD_MS - 1), 0.9)
  const early = fx.paceNow(clock.t + HOLD_MS + 1)
  const late = fx.paceNow(clock.t + EPIC_MS)
  assert.ok(early < 0.86 && early > late)
  assert.ok(Math.abs(late - 0.25) < 1e-9)
  fx.endHold()
  const finale = setup({ finaleLive: () => true })
  assert.equal(finale.fx.paceNow(0), 1e6)
})

test('step: a beat when due; under the pointer each beat sends blood', () => {
  const { fx, clock } = setup()
  fx.beatEvery = 10
  fx.lastBeat = clock.t - 5000
  fx.step(clock.t)
  assert.equal(fx.lastBeat, clock.t - 5000)
  fx.hover = true
  fx.step(clock.t)
  assert.equal(fx.lastBeat, clock.t)
  assert.equal(fx.bloods.length, 1)
  assert.equal(fx.bloods[0]!.speed, 48) // 480 screen px/s at 10 px a cell
})

test('step: queued beats of other people’s frames, in their time', () => {
  const { fx, clock } = setup()
  fx.lastBeat = clock.t
  fx.queueBeat(clock.t + 500)
  fx.step(clock.t + 100)
  assert.equal(fx.lastBeat, clock.t)
  fx.step(clock.t + 600)
  assert.equal(fx.lastBeat, clock.t + 500)
})

test('step: the glow eases in and out; still, it rests', () => {
  const { fx, clock } = setup()
  fx.hover = true
  fx.step(clock.t)
  assert.equal(fx.stir, 0)
  for (let i = 1; i <= 10; i++) fx.step(clock.t + i * 16)
  assert.ok(fx.stir > 0 && fx.stir < 0.55)
  for (let i = 11; i <= 200; i++) fx.step(clock.t + i * 16)
  assert.equal(fx.stir, 0.55)
  assert.ok(fx.moving())
  fx.hover = false
  for (let i = 201; i <= 400; i++) fx.step(clock.t + i * 16)
  assert.equal(fx.stir, 0)
  const still = setup({ still: () => true })
  still.fx.hover = true
  still.fx.lastBeat = -Infinity
  const f = still.fx.step(0)
  assert.equal(f.stir, 0)
  assert.equal(still.fx.lastBeat, -Infinity)
})

test('a tap: one beat, blood and a wave; the card still opens', () => {
  const { fx, clock, draws } = setup()
  fx.press(true)
  clock.t += 100
  assert.equal(fx.release(true), false)
  assert.equal(fx.lastBeat, clock.t)
  assert.equal(fx.bloods.length, 1)
  assert.equal(fx.waves.length, 1)
  assert.equal(fx.waves[0]!.speed, 700)
  assert.ok(draws() >= 2)
  assert.equal(fx.hold, null)
})

test('let go after a hold: a stronger wave, and the gesture is the heart’s', () => {
  const { fx, clock } = setup()
  fx.press(true)
  clock.t += EPIC_MS / 2
  assert.equal(fx.release(true), true)
  assert.equal(fx.waves[0]!.speed, 850)
  assert.equal(fx.bloods[0]!.power, 1.5)
  fx.endHold()
})

test('a press elsewhere, or a drag: no beat', () => {
  const { fx } = setup()
  fx.press(false)
  assert.equal(fx.hold, null)
  assert.equal(fx.release(true), false)
  fx.press(true)
  assert.equal(fx.release(false), false)
  assert.equal(fx.waves.length, 0)
})

test('still: a tap still sounds, nothing moves', () => {
  const { fx } = setup({ still: () => true })
  fx.press(true)
  fx.release(true)
  assert.equal(fx.waves.length, 0)
  assert.equal(fx.bloods.length, 0)
})

test('held to the end: the heart explodes by itself, letting go does nothing more', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const { fx, clock } = setup()
    fx.press(true)
    clock.t += EPIC_MS
    mock.timers.tick(EPIC_MS)
    assert.equal(fx.hold, null)
    assert.ok(fx.boom)
    assert.equal(fx.waves.length, 4)
    assert.equal(fx.bloods.length, 4)
    assert.equal(fx.drops.length, 180)
    // Silent a moment after the blast.
    assert.equal(fx.voice(1, 'tap'), false)
    assert.equal(fx.release(true), true)
    assert.equal(fx.waves.length, 4)
    const f = fx.step(clock.t + 100)
    assert.ok(f.shake > 10 && f.pump > 0 && f.boomBeat > 1)
    fx.step(clock.t + BOOM_MS)
    assert.equal(fx.boom, null)
    fx.clear()
    assert.equal(fx.drops.length + fx.waves.length + fx.bloods.length, 0)
  } finally {
    mock.timers.reset()
  }
})

test('let go before the end: no explosion later', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const { fx, clock } = setup()
    fx.press(true)
    clock.t += 1000
    fx.release(true)
    mock.timers.tick(EPIC_MS)
    assert.equal(fx.boom, null)
  } finally {
    mock.timers.reset()
  }
})

test('the pointer arriving on the heart: a beat at once, not twice', () => {
  const { fx, clock } = setup()
  fx.pointerOnHeart(true)
  assert.equal(fx.hover, true)
  assert.equal(fx.lastBeat, clock.t)
  clock.t += 100
  fx.pointerOnHeart(true)
  assert.equal(fx.lastBeat, clock.t - 100)
  fx.pointerOnHeart(false)
  assert.equal(fx.hover, false)
})

test('one voice: no two beats on top of each other; a tap sooner; off, hidden: silent', () => {
  const { fx, clock } = setup()
  assert.equal(fx.voice(0.3, 'wall'), true)
  clock.t += 300
  assert.equal(fx.voice(0.3, 'wall'), false)
  assert.equal(fx.voice(1, 'tap'), true)
  clock.t += 200
  // Held, a quicker beat is heard sooner.
  assert.equal(fx.voice(0.5, 'hold', 0.25), true)
  assert.equal(setup({ sound: () => false }).fx.voice(1, 'tap'), false)
  assert.equal(setup({ hidden: () => true }).fx.voice(1, 'tap'), false)
})

test('the visitor’s own frame: joy, a red wave from it, blood and confetti', () => {
  const { fx } = setup()
  fx.celebrateAt(100, 200, 5000)
  assert.deepEqual(fx.joy, { at: 5000, x: 100, y: 200 })
  assert.equal(fx.lastBeat, 5000)
  assert.equal(fx.waves.length, 1)
  assert.equal(fx.waves[0]!.x, 100)
  assert.equal(fx.bloods.length, 2)
  assert.equal(fx.drops.length, 240)
  assert.ok(fx.drops.every((d) => d.ox === 100 && d.oy === 200))
})

test('confetti alone (the purchase finale’s celebration): drops from the frame, nothing else', () => {
  const { fx } = setup()
  fx.confettiAt(30, 40, 7000)
  assert.equal(fx.drops.length, 240)
  assert.ok(fx.drops.every((d) => d.ox === 30 && d.oy === 40 && d.at >= 7000 && d.g! > 0))
  assert.equal(fx.waves.length, 0)
  assert.equal(fx.bloods.length, 0)
  assert.equal(fx.joy, null)
  // With no Web Audio the finale's sounds are silent, and harmless.
  fx.thump(1.4)
  fx.finaleSound('slam')
  fx.fanfare()
})

test('the flight\'s sounds: harmless without Web Audio; the heart\'s answer is its one voice', () => {
  const { fx, clock } = setup()
  fx.flightSound('up', 0.7)
  fx.flightSound('down')
  fx.flightSound('knock')
  fx.flightSound('answer')
  // The answer was a beat: another right on top of it is dropped.
  assert.equal(fx.voice(1, 'tap'), false)
  clock.t += 300
  assert.equal(fx.voice(1, 'tap'), true)
})

test('pace follows purchases in the last hour', () => {
  const { fx } = setup()
  const now = Date.parse('2026-12-13T12:00:00Z')
  fx.countPurchases([], now)
  assert.equal(fx.beatEvery, 10)
  const recent = [{ liveAt: now - 60_000 }]
  fx.countPurchases(recent, now)
  assert.equal(fx.beatEvery, 6)
})
