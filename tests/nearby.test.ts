import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nearestFree, parseCell, parseId, ringPick } from '../app/shared/nearby.ts'
import { placementError, ZONES, zoneOfCell } from '../app/shared/wall.ts'

test('nearest free cells, closest first', () => {
  const all = () => true
  const got = nearestFree(10, 10, all, 4)
  assert.equal(got.length, 4)
  // The four sides come before the corners.
  for (const c of got) assert.equal(Math.abs(c.x - 10) + Math.abs(c.y - 10), 1)
  assert.equal(nearestFree(10, 10, all, 8).length, 8)
})

test('skips taken cells and looks further out', () => {
  const taken = new Set(['9,10', '11,10', '10,9', '10,11', '9,9', '11,11', '9,11', '11,9'])
  const got = nearestFree(10, 10, (x, y) => !taken.has(`${x},${y}`), 3)
  assert.equal(got.length, 3)
  for (const c of got) assert.equal(Math.max(Math.abs(c.x - 10), Math.abs(c.y - 10)), 2)
  // Straight out (2 away) beats a knight's step (√5).
  assert.equal(Math.hypot(got[0]!.x - 10, got[0]!.y - 10), 2)
  assert.deepEqual(nearestFree(10, 10, () => false, 3, 5), [])
})

test('parse a cell from the address', () => {
  assert.deepEqual(parseCell('300,412'), { x: 300, y: 412 })
  assert.deepEqual(parseCell(' 0,1001 '), { x: 0, y: 1001 })
  for (const s of ['300', 'a,b', '1,2,3', '-1,2', undefined, 5]) assert.equal(parseCell(s), null)
})

test('parse a community id from the address', () => {
  for (const s of ['x', '-3', '1.5', '', '0', undefined, 4]) assert.equal(parseId(s), null)
  assert.equal(parseId(' 12 '), 12)
})

// Square ring of a cell round the wall's centre: 0 for the four middle cells.
const ringOf = (c: { x: number; y: number }) => Math.max(Math.abs(c.x - 500.5), Math.abs(c.y - 500.5)) - 0.5

test('a ring pick takes a free cell of that zone, as close to the heart as it goes', () => {
  const ok = (x: number, y: number) => placementError(x, y) === null
  const got = ringPick(1, ok, () => 0.5)!
  assert.equal(zoneOfCell(got.x, got.y).id, 1)
  assert.ok(ok(got.x, got.y))
  // Nothing free in the zone is closer to the centre.
  const z = ZONES[0]!
  for (let x = z.min; x <= z.max; x++) {
    for (let y = z.min; y <= z.max; y++) if (ok(x, y)) assert.ok(ringOf({ x, y }) >= ringOf(got))
  }
  for (const id of [2, 3, 4] as const) {
    const c = ringPick(id, () => true, () => 0.5)!
    assert.equal(zoneOfCell(c.x, c.y).id, id)
    assert.equal(ringOf(c), ZONES[id - 2]!.max - 500)
  }
})

test('a ring pick looks further out past taken cells, and chooses at random', () => {
  // The first ten rings of the Arteries are full.
  const ok = (x: number, y: number) => ringOf({ x, y }) >= 60
  const c = ringPick(2, ok, () => 0)!
  assert.equal(ringOf(c), 60)
  const a = ringPick(2, () => true, () => 0)!, b = ringPick(2, () => true, () => 0.999)!
  assert.notDeepEqual(a, b)
  assert.equal(ringPick(3, () => false), null)
})
