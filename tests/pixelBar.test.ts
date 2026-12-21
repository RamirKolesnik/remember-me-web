import { test } from 'node:test'
import assert from 'node:assert/strict'
import { segmentFill, segmentWidth } from '../app/shared/pixelBar.ts'

test('segments fill left to right, one after another', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => segmentFill(0.5, i)), [1, 1, 0.5, 0, 0])
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => segmentFill(1, i)), [1, 1, 1, 1, 1])
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => segmentFill(0, i)), [0, 0, 0, 0, 0])
})

test('a share out of range or not a number is clamped', () => {
  assert.equal(segmentFill(2, 4), 1)
  assert.equal(segmentFill(-1, 0), 0)
  assert.equal(segmentFill(NaN, 0), 0)
})

test('a started segment is never invisible; the ribbon keeps inside the groove', () => {
  assert.equal(segmentWidth(0.001, 0), 'max(2px, 0.5% - 4px)')
  assert.equal(segmentWidth(0.001, 1), '0')
  assert.equal(segmentWidth(0.375, 1, 4), 'max(2px, 50% - 4px)')
  assert.equal(segmentWidth(1, 0, 1), 'max(2px, 100% - 4px)')
})
