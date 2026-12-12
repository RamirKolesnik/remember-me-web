import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyDraft, initialsOf, nameError, noteError, photoFileError, PHOTO_MAX_BYTES, spotProblem } from '../app/shared/draft.ts'
import { HEART, pricing } from '../app/shared/wall.ts'

test('a blank draft, a new object each time', () => {
  const a = emptyDraft()
  assert.deepEqual(a, { name: '', note: '', photo: null, photoKey: null, gift: false })
  a.name = 'Ada'
  assert.equal(emptyDraft().name, '')
})

test('the name: needed, no links', () => {
  assert.equal(nameError('  '), 'Add a name')
  assert.equal(nameError('see example.com'), "Links aren't allowed")
  assert.equal(nameError(' Ada '), '')
})

test('the note: optional, no links, @handles fine', () => {
  assert.equal(noteError(''), '')
  assert.equal(noteError('hi @ada'), '')
  assert.match(noteError('https://example.com'), /Links/)
})

test('initials', () => {
  assert.equal(initialsOf('ada lovelace byron'), 'AL')
  assert.equal(initialsOf('  '), '?')
})

test('the photo file: type and size', () => {
  assert.equal(photoFileError({ type: 'image/png', size: 1000 }), null)
  assert.equal(photoFileError({ type: 'image/gif', size: 1000 }), 'Use a JPG, PNG or WebP image.')
  assert.equal(photoFileError({ type: 'image/webp', size: PHOTO_MAX_BYTES + 1 }), 'The image is over 10 MB.')
})

test('spot problems, in order: wall, heart, closed ring, taken', () => {
  const x = HEART.x + HEART.w + 2, y = Math.round(HEART.cy)
  assert.equal(spotProblem(-1, 0, null, true), 'out_of_bounds')
  assert.equal(spotProblem(Math.round(HEART.cx), Math.round(HEART.cy), null, false), 'heart_not_for_sale')
  assert.equal(spotProblem(x, y, null, false), 'spot_taken')
  assert.equal(spotProblem(x, y, null, null), null)
  assert.equal(spotProblem(x, y, null, true), null)
  // Nothing sold: the inner ring is open, the outer corner isn't.
  const p = pricing({ 1: 0, 2: 0, 3: 0, 4: 0 })
  assert.equal(spotProblem(0, 0, p, true), 'zone_closed')
  assert.equal(spotProblem(x, y, p, true), null)
})
