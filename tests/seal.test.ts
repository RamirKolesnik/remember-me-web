import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AWAY, beatGlow, HOVER, SEAL_ART, SEAL_CUES, SEAL_T, sealAt, waxKey } from '../app/canvas/seal.ts'

const T = SEAL_T

test('the sealing begins and ends with nothing in the air', () => {
  const first = sealAt(0), last = sealAt(T.end)
  assert.equal(first.stick, AWAY)
  assert.deepEqual([first.pool, first.stamp, first.pressed, first.hit, first.beat], [0, null, false, null, null])
  assert.deepEqual([last.stick, last.stamp, last.drops, last.pool], [null, null, [], 0])
  assert.equal(last.pressed, true)
  assert.equal(last.heat, 0, 'the wax is cold')
  assert.ok(last.shake < 0.01)
})

test('the wax: each drop makes the pool wider, as wide as the die by the last', () => {
  let last = 0
  for (let t = 0; t < T.hit; t += 5) {
    const { pool } = sealAt(t)
    assert.ok(pool >= last - 1e-9, `at ${t}: ${pool} after ${last}`)
    last = pool
  }
  assert.ok(last > SEAL_ART.die - 2 && last < SEAL_ART.wax)
  // The first drop has to fall before there is any wax.
  assert.equal(sealAt(T.drops[0]! + T.fall - 1).pool, 0)
  assert.equal(sealAt(T.drops[0]! + 1).drops.length, 1)
})

test('the wax covers the circle that waits for it', () => {
  assert.ok(SEAL_ART.place / 2 < SEAL_ART.wax - 2)
  assert.equal(SEAL_ART.place % 2, 0, 'its middle falls between two pixels, like the wax does')
})

test('the stick is there while it drips and gone when the stamp aims', () => {
  for (const at of T.drops) assert.ok(sealAt(at).stick! < 1, `the drop at ${at}`)
  assert.equal(sealAt(T.stamp1).stick, null)
  assert.ok(T.out1 < T.aim)
})

test('the stamp: down on the wax exactly when it is heard, held, and away before the heart beats', () => {
  assert.equal(sealAt(T.stamp0).stamp, AWAY)
  assert.ok(Math.abs(sealAt(T.stamp1).stamp! - HOVER) < 1e-9)
  assert.ok(sealAt(T.hit - 1).stamp! < 2)
  assert.equal(sealAt(T.hit).stamp, 0)
  assert.equal(sealAt(T.hold - 1).stamp, 0)
  assert.ok(sealAt(T.gone - 1).stamp! > AWAY * 0.98)
  assert.equal(sealAt(T.gone).stamp, null)
  assert.ok(T.gone < T.beat && T.beat < T.end)
  // Nothing jumps on its way.
  let last = sealAt(T.stamp0).stamp!
  for (let t = T.stamp0; t < T.gone; t += 4) {
    const h = sealAt(t).stamp!
    assert.ok(h >= 0 && Math.abs(h - last) < 6, `at ${t}: ${h} after ${last}`)
    last = h
  }
})

test('the seal is pressed from the hit on, hot at first, and only cools', () => {
  assert.equal(sealAt(T.hit - 1).pressed, false)
  assert.equal(sealAt(T.hit).pressed, true)
  assert.equal(sealAt(T.hit).heat, 1)
  assert.equal(sealAt(T.cold).heat, 0)
  let last = 1
  for (let t = T.hit; t <= T.end; t += 10) {
    const { heat } = sealAt(t)
    assert.ok(heat <= last + 1e-9)
    last = heat
  }
  assert.ok(sealAt(T.hit).shake > 3 && sealAt(T.hit + 500).shake < 0.1, 'the blow is short')
})

test('the sounds, in order, each with what is seen', () => {
  assert.deepEqual(SEAL_CUES.map(([, k]) => k), ['drip', 'drip', 'drip', 'drip', 'stamp', 'beat'])
  const at = SEAL_CUES.map(([t]) => t)
  assert.deepEqual(at, [...at].sort((a, b) => a - b))
  assert.equal(SEAL_CUES.find(([, k]) => k === 'stamp')![0], T.hit)
  assert.equal(SEAL_CUES.find(([, k]) => k === 'beat')![0], T.beat)
  assert.ok(at.every((t) => t > 0 && t < T.end))
})

test('the heart in the seal glows twice, lub and dub, and goes out', () => {
  assert.equal(beatGlow(null), 0)
  assert.equal(beatGlow(0), 0)
  assert.ok(beatGlow(90) === 1)
  assert.ok(beatGlow(330) > 0.6 && beatGlow(330) < 0.8)
  assert.ok(beatGlow(210) < 0.1)
  assert.equal(beatGlow(500), 0)
})

test('the wax is drawn again only while it changes', () => {
  // Cold, its heart quiet: as it will stay.
  const quiet = waxKey(sealAt(T.end))
  for (let t = T.beat + 500; t < T.end; t += 16) assert.equal(waxKey(sealAt(t)), quiet, `at ${t}`)
  // Before the first drop there is nothing to draw.
  assert.equal(waxKey(sealAt(0)), waxKey(sealAt(T.drops[0]!)))
  assert.notEqual(waxKey(sealAt(T.hit - 1)), waxKey(sealAt(T.hit)))
  assert.notEqual(waxKey(sealAt(T.beat)), waxKey(sealAt(T.beat + 90)))
})
