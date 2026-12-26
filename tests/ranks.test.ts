import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buyerRow, communityRows, countryRows, demoRanks, pointsLines, RANK_PAGES, ranksLink, ranksOf, ranksQuery,
} from '../app/shared/ranks.ts'
import { NOTHING_SOLD, pointsOf, ZONE_POINTS, zoneOfCell, type ZoneId } from '../app/shared/wall.ts'
import { tierOf } from '../app/shared/tiers.ts'
import { dealOut } from '../app/shared/demoPeople.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

const frame = (id: number, x: number, y: number, over: Partial<WallFrame> = {}): WallFrame => ({
  id, number: id, x, y, size: 1, name: `F${id}`, note: '', color: '#333333', ink: '#FFFFFF', initials: 'F',
  placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null, community: null, ...over,
})

/** The first cell of a zone, found the way the wall decides it. */
function cellIn(zone: ZoneId) {
  for (let i = 0; i < 1002; i++) if (zoneOfCell(i, i).id === zone) return { x: i, y: i }
  throw new Error(`no cell in zone ${zone}`)
}

test('?ranks opens the book at the ranks', () => {
  assert.equal(ranksOf({}), null)
  assert.equal(ranksOf({ profile: 'overview' }), null)
  for (const p of RANK_PAGES) assert.equal(ranksOf({ ranks: p }), p)
  for (const v of ['', null, '1', 'givers']) assert.equal(ranksOf({ ranks: v }), 'countries')
  assert.deepEqual(ranksLink('communities'), { path: '/', query: { ranks: 'communities' } })
})

test('the ranks take the place of the purchase and the profile in the address', () => {
  assert.deepEqual(ranksQuery({ buy: 'gift', at: '3,4', n: '12' }, 'buyers'), { n: '12', ranks: 'buyers' })
  assert.deepEqual(ranksQuery({ profile: 'key' }, 'countries'), { ranks: 'countries' })
})

test('countries: most frames first, equal ones share the better place', () => {
  const rows = countryRows({
    total: 20, unknown: 1,
    countries: [{ code: 'FR', count: 4 }, { code: 'US', count: 9 }, { code: 'BR', count: 4 }, { code: 'JP', count: 2 }, { code: 'IT', count: 0 }],
  }, 'FR')
  assert.deepEqual(rows.map((r) => [r.key, r.place, r.value, r.mine]), [['US', 1, 9, false], ['BR', 2, 4, false], ['FR', 2, 4, true], ['JP', 4, 2, false]])
  assert.deepEqual(rows[0]!.light, { country: 'US' })
})

test("communities keep the API's places; the ones the visitor heads are theirs", () => {
  const head = { id: 1, number: 1, name: 'Ada Lovelace', photoUrl: null }
  const rows = communityRows([{ id: 7, name: 'Chess', members: 20, place: 1, head }, { id: 9, name: 'Tea', members: 12, place: 2, head }], new Set([9]))
  assert.deepEqual(rows.map((r) => [r.place, r.name, r.value, r.mine]), [[1, 'Chess', 20, false], [2, 'Tea', 12, true]])
  assert.deepEqual(rows[1]!.light, { community: 9 })
  assert.equal(rows[0]!.initials, 'AL')
})

test("a buyer's row leads to their profile, on their dearest zone's colour", () => {
  const row = buyerRow({ place: 3, handle: 'ada', name: 'Ada', photoUrl: null, points: 13, zones: { 1: 0, 2: 1, 3: 0, 4: 1 } }, 'ada')
  assert.equal(row.handle, 'ada')
  assert.equal(row.light, undefined)
  assert.equal(row.mine, true)
  assert.equal(row.color, tierOf(2).map)
})

test('what the points are made of adds up to them', () => {
  const zones = { 1: 2, 2: 0, 3: 1, 4: 5 }
  const lines = pointsLines(zones)
  assert.deepEqual(lines.map((l) => [l.id, l.frames, l.each, l.points]), [[1, 2, 100, 200], [2, 0, 10, 0], [3, 1, 5, 5], [4, 5, 3, 15]])
  assert.equal(lines.reduce((s, l) => s + l.points, 0), pointsOf(zones))
  assert.ok(pointsLines(NOTHING_SOLD).every((l) => l.points === 0))
})

test('the demo ranking: the same every time, gifts for nobody, the visitor on their own line', () => {
  const near = cellIn(1), far = cellIn(4)
  const wall = [...Array(300).keys()].map((i) => frame(i + 10, far.x, far.y + i))
  const mine = [frame(1, near.x, near.y), frame(2, far.x, far.y, { gift: 'unwrapped' })]
  const all = [...wall, ...mine, frame(3, near.x, near.y, { gift: 'wrapped' })]
  const me = { handle: 'me', name: 'Me', photoUrl: null, frames: mine }
  const top = demoRanks(dealOut(all, me), 5)
  assert.deepEqual(demoRanks(dealOut(all, me), 5), top)
  assert.equal(top.buyers.length, 5)
  assert.deepEqual(top.buyers.map((b) => b.place), [1, 2, 3, 4, 5])
  assert.equal(top.mine.of, top.total)
  // One frame in the Chambers; the gift they opened brings nothing.
  assert.equal(top.mine.rank!.points, ZONE_POINTS[1])
  // Every point of the wall is somebody's, once.
  const everyone = demoRanks(dealOut(all, me), 1000).buyers
  const outer = wall.reduce((s, f) => s + ZONE_POINTS[zoneOfCell(f.x, f.y).id], 0)
  assert.equal(everyone.reduce((s, b) => s + b.points, 0), outer + ZONE_POINTS[1])
  assert.ok(everyone.every((b, i) => !i || everyone[i - 1]!.points >= b.points))
  // Nobody's frames: no place, and the wall is ranked all the same.
  assert.equal(demoRanks(dealOut(all, null)).mine.rank, null)
})
