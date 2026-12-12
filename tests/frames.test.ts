import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ApiFrame, CellsAnswer } from '../app/shared/api.ts'
import { fromApi, fromCells, monthAt, monthOf, withDetail } from '../app/shared/frames.ts'

const BASE = Date.parse('2026-11-04T18:00:00Z') / 1000

const cells: CellsAnswer = {
  photoBase: 'http://api.test/photos/',
  id: [5, 6, 7], number: [12, 13, 0], x: [100, 200, 300], y: [110, 210, 310], size: [1, 2, 3],
  name: ['Ann Lee', '', 'Bo'], photo: ['abc', '', ''], country: ['DE', '', 'zz'],
  gift: [0, 1, 2], community: [3, 0, 0], paidBase: BASE, paid: [0, 3600, -1],
}

const whole = (over: Partial<ApiFrame> = {}): ApiFrame => ({
  id: 5, number: 12, x: 100, y: 110, size: 1, zone: 3, name: 'Ann Lee', note: 'Hi there', photoUrl: 'http://api.test/photos/abc',
  country: 'DE', placedAt: '2026-11-04T18:00:00.000Z', gift: null, community: 3, ...over,
})

test('fromCells: the light wall reads as the whole frames would, but the note', () => {
  const [a, b, c] = fromCells(cells)
  const { light, ...rest } = a!
  assert.equal(light, true)
  assert.deepEqual(rest, { ...fromApi(whole()), note: '' })
  // A wrapped gift: "A gift", no initials; its time a second later.
  assert.equal(b!.name, 'A gift')
  assert.equal(b!.initials, '')
  assert.equal(b!.gift, 'wrapped')
  assert.equal(b!.photoUrl, null)
  assert.equal(b!.liveAt, (BASE + 3600) * 1000)
  // No number, a bad country code, no time.
  assert.equal(c!.number, null)
  assert.equal(c!.country, null)
  assert.equal(c!.gift, 'unwrapped')
  assert.equal(c!.liveAt, null)
  assert.equal(c!.placedAt, '')
})

test('withDetail: the note from the card, the rest as the wall has it', () => {
  const [a] = fromCells(cells)
  const d = withDetail(a!, { ...whole(), name: 'Changed' })
  assert.equal(d.note, 'Hi there')
  assert.equal(d.name, 'Ann Lee')
  assert.equal('light' in d, false)
  // A wrapped gift keeps no note.
  assert.equal(withDetail(a!, whole({ gift: 'wrapped' })).note, '')
})

test('months: one name per month, as toLocaleDateString writes it', () => {
  const ms = Date.parse('2026-11-04T18:00:00Z')
  const want = new Date(ms).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  assert.equal(monthAt(ms), want)
  assert.equal(monthAt(ms + 86_400_000), want)
  assert.equal(monthOf('2026-11-04T18:00:00.000Z'), want)
  assert.equal(monthOf(null), '')
})
