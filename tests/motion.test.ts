import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beatShape, clamp, cruise, easeOutBack, lerp, smooth, span } from '../app/canvas/motion.ts'

test('cruise starts at 0, ends at 1 and never goes back', () => {
  assert.equal(cruise(0), 0)
  assert.ok(Math.abs(cruise(1) - 1) < 1e-9)
  let last = -1
  for (let i = 0; i <= 100; i++) {
    const v = cruise(i / 100)
    assert.ok(v >= last)
    last = v
  }
  assert.equal(cruise(-1), 0)
  assert.ok(Math.abs(cruise(2) - 1) < 1e-9)
})

test('smooth and clamp keep to their range', () => {
  assert.equal(smooth(-1), 0)
  assert.equal(smooth(2), 1)
  assert.equal(smooth(0.5), 0.5)
  assert.equal(clamp(5, 0, 3), 3)
})

test('easeOutBack springs a little past 1 and settles on it', () => {
  assert.equal(easeOutBack(0), 0)
  assert.equal(easeOutBack(1), 1)
  assert.equal(easeOutBack(-1), 0)
  assert.equal(easeOutBack(2), 1)
  const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100)))
  assert.ok(peak > 1.05 && peak < 1.2)
})

test('lerp and span: between two values; where a time is between two times', () => {
  assert.equal(lerp(2, 6, 0.25), 3)
  assert.equal(span(150, 100, 200), 0.5)
  assert.equal(span(50, 100, 200), 0)
  assert.equal(span(250, 100, 200), 1)
})

test('a beat is lub, then a softer dub', () => {
  assert.ok(beatShape(0.07) > beatShape(0.33))
  assert.ok(beatShape(0.33) > beatShape(0.2))
  assert.ok(beatShape(1.2) < 0.01)
})
