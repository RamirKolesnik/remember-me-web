import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addPoint, HEART_MARK, inkLength, inkTo, isMark, isSigned, parseSignature, pointsOf, SIGN, type Stroke } from '../app/shared/signature.ts'

test('the pen: whole units, kept on the pad, points too close left out', () => {
  const s: Stroke = []
  assert.equal(addPoint(s, 10.4, 20.6), true)
  assert.deepEqual(s, [10, 21])
  assert.equal(addPoint(s, 11, 21), false, 'one unit away is the same place')
  assert.equal(addPoint(s, 12, 21), true)
  assert.equal(addPoint(s, -50, 500), true)
  assert.equal(addPoint(s, 9999, -3), true)
  assert.deepEqual(s, [10, 21, 12, 21, 0, SIGN.h, SIGN.w, 0])
})

test('a dot or a slip of the hand is no signature', () => {
  assert.equal(isSigned([]), false)
  assert.equal(isSigned([[10, 10]]), false)
  assert.equal(isSigned([[10, 10, 20, 10]]), false)
  assert.equal(isSigned([[10, 10, 10 + SIGN.min, 10]]), true)
  // Short lines count together.
  assert.equal(isSigned([[0, 0, SIGN.min / 2, 0], [0, 9, SIGN.min / 2, 9]]), true)
})

test('the ink as far as the pen has come', () => {
  const s: Stroke[] = [[0, 0, 10, 0], [0, 10, 0, 40]]
  assert.equal(inkLength(s), 40)
  assert.deepEqual(inkTo(s, 0), [])
  assert.deepEqual(inkTo(s, 0.125), [[0, 0, 5, 0]])
  assert.deepEqual(inkTo(s, 0.5), [[0, 0, 10, 0], [0, 10, 0, 20]])
  assert.deepEqual(inkTo(s, 1), s)
  for (const k of [0.1, 0.35, 0.8]) assert.ok(Math.abs(inkLength(inkTo(HEART_MARK, k)) - k * inkLength(HEART_MARK)) < 1e-6)
})

test('the mark: a heart that counts as a signature, on the pad', () => {
  assert.equal(isSigned(HEART_MARK), true)
  assert.equal(isMark(HEART_MARK), true)
  assert.deepEqual(parseSignature(JSON.parse(JSON.stringify(HEART_MARK))), HEART_MARK)
  // A line more, or one point moved, and it is the visitor's own hand.
  assert.equal(isMark([...HEART_MARK, [1, 1, 40, 40]]), false)
  const own = HEART_MARK.map((s) => [...s])
  own[0]![0]! += 1
  assert.equal(isMark(own), false)
  assert.equal(isMark([]), false)
})

test('what is not a signature is an empty pad', () => {
  const s = [[0, 0, SIGN.w, SIGN.h]]
  assert.deepEqual(parseSignature(s), s)
  for (const v of [undefined, null, 'x', {}, [1, 2], [[1]], [[1, 2, 3]], [['1', 2]], [[-1, 0]], [[0, SIGN.h + 1]], [[SIGN.w + 1, 0]], [[0, null]]]) {
    assert.deepEqual(parseSignature(v), [], JSON.stringify(v))
  }
  const endless = [Array.from({ length: 2 * (SIGN.points + 1) }, (_, i) => i % 2)]
  assert.equal(pointsOf(endless), SIGN.points + 1)
  assert.deepEqual(parseSignature(endless), [])
})
