import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyDraft, initialsOf, nameError, noteError, parseDraft, photoFileError, PHOTO_MAX_BYTES, spotProblem, type Draft } from '../app/shared/draft.ts'
import { HEART_MARK } from '../app/shared/signature.ts'
import { HEART, pricing } from '../app/shared/wall.ts'

test('a blank draft, a new object each time', () => {
  const a = emptyDraft()
  assert.deepEqual(a, { name: '', note: '', photo: null, photoKey: null, gift: false, spot: null, signature: [], price: null })
  a.name = 'Ada'
  a.signature.push([1, 2])
  assert.equal(emptyDraft().name, '')
  assert.deepEqual(emptyDraft().signature, [])
})

test('the draft comes back from the payment page as it was', () => {
  const d: Draft = {
    name: 'Ada', note: 'hi', photo: 'data:image/jpeg;base64,AAAA', photoKey: 'k1', gift: false,
    spot: { x: 551, y: 527 }, signature: HEART_MARK.map((s) => [...s]), price: 299,
  }
  assert.deepEqual(parseDraft(JSON.stringify(d)), d)
})

test('a draft of an older site, a broken one or none', () => {
  // Kept before the deed: no spot, no signature, no price.
  assert.deepEqual(parseDraft(JSON.stringify({ name: 'Ada', note: '', photo: null, photoKey: null, gift: true })), { ...emptyDraft(), name: 'Ada', gift: true })
  for (const raw of [null, '', '{', 'null', '12', '"x"']) assert.deepEqual(parseDraft(raw), emptyDraft(), String(raw))
  const odd = parseDraft(JSON.stringify({ name: 7, note: ['a'], gift: 'yes', spot: { x: 1.5, y: 2 }, signature: [[1, 2, 'x']], price: '299' }))
  assert.deepEqual(odd, emptyDraft(), 'what is not what it should be is left out')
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
