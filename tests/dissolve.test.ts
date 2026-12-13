import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dissolveCut, dissolveRanks } from '../app/shared/dissolve.ts'

test('every block gets its own place in the order', () => {
  const ranks = dissolveRanks(153)
  assert.equal(ranks.length, 153)
  assert.deepEqual([...ranks].sort((a, b) => a - b), Array.from({ length: 153 }, (_, i) => i))
})

test('the order is shuffled, and the same every time', () => {
  const ranks = dissolveRanks(100)
  assert.deepEqual(dissolveRanks(100), ranks)
  assert.notDeepEqual(ranks, Array.from({ length: 100 }, (_, i) => i))
})

test('the new tab fills up frame by frame, whole at the last', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((f) => dissolveCut(100, f)), [0, 20, 40, 60, 80, 100])
  assert.equal(dissolveCut(100, 9), 100)
  assert.equal(dissolveCut(0, 3), 0)
})
