import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLifts, LIFT_MS } from '../app/canvas/lifts.ts'

test('what is pointed at rises, what is left lies down again, from wherever it was', () => {
  const l = createLifts()
  assert.equal(l.step([null], 0), false, 'nothing to do')
  assert.equal(l.step([7], 0), true)
  assert.equal(l.of(7), 0)
  assert.equal(l.step([7], LIFT_MS / 2), true)
  const half = l.of(7)
  assert.ok(half > 0.4 && half < 0.6)
  // Turned round half way: no jump.
  l.step([null], LIFT_MS / 2)
  assert.equal(l.of(7), half)
  l.step([null], LIFT_MS)
  assert.ok(l.of(7) < half)
  assert.equal(l.step([null], LIFT_MS * 2), false)
  assert.equal(l.of(7), 0)
})

test('two at once: the one under the pointer and the open one', () => {
  const l = createLifts()
  l.step([1, 2], 0)
  assert.equal(l.step([1, 2], LIFT_MS), false)
  assert.deepEqual([l.of(1), l.of(2), l.of(3)], [1, 1, 0])
  l.step([null, 2], LIFT_MS)
  l.step([null, 2], 3 * LIFT_MS)
  assert.deepEqual([l.of(1), l.of(2)], [0, 1])
  // The same one twice is one.
  assert.equal(l.step([2, 2], 4 * LIFT_MS), false)
})

test('with nothing moving it is simply up or down', () => {
  const l = createLifts()
  assert.equal(l.step([5], 0, true), false)
  assert.equal(l.of(5), 1)
  assert.equal(l.step([null], 1, true), false)
  assert.equal(l.of(5), 0)
})
