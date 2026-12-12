import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPhotos, type PhotoImage } from '../app/canvas/photos.ts'

/** A fake image that loads or fails when the test says so. */
class FakeImage implements PhotoImage {
  decoding: PhotoImage['decoding'] = 'auto'
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  src = ''
  complete = false
  naturalWidth = 0
  load() { this.complete = true; this.naturalWidth = 100; this.onload?.() }
  fail() { this.complete = true; this.onerror?.() }
}

function setup() {
  const made: FakeImage[] = []
  let draws = 0
  const photos = createPhotos(() => { draws++ }, () => { const i = new FakeImage(); made.push(i); return i })
  return { photos, made, draws: () => draws }
}

test('the first ask starts one async load and returns null', () => {
  const { photos, made } = setup()
  assert.equal(photos.get('a.jpg'), null)
  assert.equal(made.length, 1)
  assert.equal(made[0]!.src, 'a.jpg')
  assert.equal(made[0]!.decoding, 'async')
})

test('asking again while loading does not start another load', () => {
  const { photos, made } = setup()
  photos.get('a.jpg')
  assert.equal(photos.get('a.jpg'), null)
  assert.equal(made.length, 1)
})

test('a loaded photo asks for a draw and is returned from then on', () => {
  const { photos, made, draws } = setup()
  photos.get('a.jpg')
  made[0]!.load()
  assert.equal(draws(), 1)
  assert.equal(photos.get('a.jpg'), made[0])
  assert.equal(made.length, 1)
})

test('a photo that failed is never asked for again', () => {
  const { photos, made, draws } = setup()
  photos.get('a.jpg')
  made[0]!.fail()
  assert.equal(photos.get('a.jpg'), null)
  assert.equal(photos.get('a.jpg'), null)
  assert.equal(made.length, 1)
  assert.equal(draws(), 0)
})

test('a broken image (complete, no size) is not drawn', () => {
  const { photos, made } = setup()
  photos.get('a.jpg')
  made[0]!.complete = true
  assert.equal(photos.get('a.jpg'), null)
})

test('each url has its own image', () => {
  const { photos, made } = setup()
  photos.get('a.jpg')
  photos.get('b.jpg')
  made[1]!.load()
  assert.equal(photos.get('a.jpg'), null)
  assert.equal(photos.get('b.jpg'), made[1])
})
