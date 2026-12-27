import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellChoice, deedGaps, GAP_NAMES, type DeedState } from '../app/shared/deed.ts'

const done: DeedState = { gift: false, photo: true, nameError: '', noteError: '', spot: true, signed: true }

test('what the deed lacks, in the order it is filled in: "Pay" is off until there is nothing', () => {
  assert.deepEqual(deedGaps(done), [])
  assert.deepEqual(
    deedGaps({ gift: false, photo: false, nameError: 'Add a name', noteError: 'No links', spot: false, signed: false }),
    ['name', 'photo', 'note', 'spot', 'signature'],
  )
  assert.deepEqual(deedGaps({ ...done, signed: false }), ['signature'])
})

test("a gift's face and words are its recipient's: only the cell and the signature are asked for", () => {
  const blank: DeedState = { gift: true, photo: false, nameError: 'Add a name', noteError: 'No links', spot: false, signed: false }
  assert.deepEqual(deedGaps(blank), ['spot', 'signature'])
  assert.deepEqual(deedGaps({ ...blank, spot: true, signed: true }), [])
})

test('everything the deed can lack has a name of its own', () => {
  const names = Object.values(GAP_NAMES)
  assert.equal(new Set(names).size, 5)
  // The note is called what its label says.
  assert.equal(GAP_NAMES.note, 'description')
})

const cell = { x: 505, y: 440 }, other = { x: 530, y: 480 }
const ask = { at: null, near: null, join: null }

test('a cell clicked on the wall is only shown; without one the rings and the wall pick it', () => {
  assert.equal(cellChoice({ ...ask, at: cell }, cell, true), 'set')
  assert.equal(cellChoice(ask, null, true), 'open')
  assert.equal(cellChoice(ask, cell, true), 'open', 'picked on the deed itself: it can be changed')
})

test('a cell found next to a frame or a community is changed on the wall, not by a ring', () => {
  assert.equal(cellChoice({ ...ask, near: other }, cell, true), 'near')
  assert.equal(cellChoice({ ...ask, join: 12 }, cell, true), 'near')
  // Nothing free next to it: any ring will do.
  assert.equal(cellChoice({ ...ask, near: other }, null, true), 'open')
})

test('a cell that is lost can be changed, wherever it came from', () => {
  for (const a of [{ ...ask, at: cell }, { ...ask, near: other }, { ...ask, join: 12 }]) assert.equal(cellChoice(a, cell, false), 'open')
  // And the one picked instead of it stays changeable.
  assert.equal(cellChoice({ ...ask, at: cell }, other, true), 'open')
  assert.equal(cellChoice(null, cell, true), 'open')
})
