import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoFrame, parseDemoBuys } from '../app/shared/demoBuys.ts'
import { buildDemoFrames } from '../app/shared/demo.ts'

const wall = buildDemoFrames()

test('a demo purchase takes the next id and number', () => {
  const f = demoFrame({ x: 10, y: 20, name: ' Lena K. ', note: ' Hi ', photo: 'data:x', gift: false }, wall, Date.UTC(2026, 11, 22))
  assert.equal(f.id, Math.max(...wall.map((w) => w.id)) + 1)
  assert.equal(f.number, Math.max(...wall.map((w) => w.number ?? 0)) + 1)
  assert.deepEqual([f.x, f.y, f.size, f.name, f.note, f.initials, f.photoUrl, f.gift], [10, 20, 1, 'Lena K.', 'Hi', 'LK', 'data:x', null])
  assert.equal(f.placedAt, 'Dec 2026')
})

test('a demo gift goes up wrapped, with no name, note or photo', () => {
  const f = demoFrame({ x: 1, y: 2, name: 'Lena', note: 'Hi', photo: 'data:x', gift: true }, [])
  assert.deepEqual([f.id, f.number, f.name, f.note, f.initials, f.photoUrl, f.gift], [1, 1, 'A gift', '', '', null, 'wrapped'])
})

test('stored demo purchases survive bad storage', () => {
  const f = demoFrame({ x: 1, y: 2, name: 'Lena', note: '', photo: null, gift: false }, [])
  assert.deepEqual(parseDemoBuys(JSON.stringify([f, null, { id: 'x' }])), [f])
  assert.deepEqual(parseDemoBuys('not json'), [])
  assert.deepEqual(parseDemoBuys(null), [])
})
