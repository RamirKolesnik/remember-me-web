import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foundable, foundGaps, foundOf, foundQuery, growing, neighbourOf } from '../app/shared/found.ts'
import { groupRows, groupWith } from '../app/shared/myGroups.ts'
import { groupOf, parseDemoGroups } from '../app/shared/demoGroups.ts'
import { COMMUNITY_NAME_MAX } from '../app/shared/community.ts'
import { withoutBuy } from '../app/shared/buy.ts'

test('the address: one frame, and nothing of the book or the purchase with it', () => {
  assert.equal(foundOf({ found: '12' }), 12)
  for (const found of [undefined, '', '0', '-3', 'x', '1.5']) assert.equal(foundOf({ found }), null)
  assert.deepEqual(foundQuery({ profile: 'communities', buy: 'me', at: '1,2', demo: '100' }, 7), { demo: '100', found: '7' })
  assert.deepEqual(withoutBuy({ found: '7', demo: '100' }), { demo: '100' })
})

const own = (id: number, members: number, inGroup = false) => ({ id, members, inGroup })

test('which group can be named: more than eight round it, its own, no name yet', () => {
  const frames = [own(1, 8), own(2, 9), own(3, 20), own(4, 30, true), own(5, 12), own(6, 0)]
  assert.deepEqual(foundable(frames, [{ headFrameId: 5 }]).map((f) => f.id), [3, 2])
  assert.deepEqual(growing(frames, [{ headFrameId: 5 }]).map((f) => f.id), [1])
})

test('the rows of the profile: what waits for a name, theirs, the others\', the growing ones', () => {
  const named = [
    { id: 50, headFrameId: 5, name: 'Small', description: '', photoUrl: null, members: 13 },
    { id: 60, headFrameId: 6, name: 'Big', description: 'Hi', photoUrl: 'b.jpg', members: 40 },
  ]
  const joined = [{ id: null, name: null, description: '', photoUrl: 'h.jpg', members: 4, head: { id: 90 }, frameIds: [7, 8] }]
  const rows = groupRows([own(1, 3), own(3, 20), own(5, 12), own(6, 39), own(7, 0, true), own(8, 0, true)], named, joined)
  assert.deepEqual(rows.map((r) => [r.kind, r.head, r.members]), [['name', 3, 21], ['lead', 6, 40], ['lead', 5, 13], ['in', 90, 4], ['grow', 1, 4]])
  assert.equal(rows[1]!.about, 'Hi')
  assert.equal(groupWith(rows, 3)!.kind, 'name')
  assert.equal(groupWith(rows, 8)!.head, 90, 'by a member')
  assert.equal(groupWith(rows, 999), null)
  assert.deepEqual(groupRows([own(1, 0)], [], []), [])
})

test('what the parchment still lacks, first things first', () => {
  const s = { name: '', about: '', picture: true, signed: false }
  assert.deepEqual(foundGaps(s), ['name', 'signature'])
  assert.deepEqual(foundGaps({ ...s, name: '  Night   Owls ', signed: true }), [])
  assert.deepEqual(foundGaps({ name: 'x'.repeat(COMMUNITY_NAME_MAX + 1), about: 'see http://a.example', picture: false, signed: true }), ['name', 'about', 'picture'])
})

test('"Settle with": a community\'s frame first, then the oldest; a wrapped gift is nobody', () => {
  type F = { id: number; number: number | null; gift: string | null; community: number | null }
  const f = (id: number, over: Partial<F> = {}): F => ({ id, number: id * 10, gift: null, community: null, ...over })
  const at = (cells: Record<string, F>) => (x: number, y: number) => cells[`${x},${y}`] ?? null
  assert.equal(neighbourOf({ x: 5, y: 5 }, at({})), null)
  assert.equal(neighbourOf({ x: 5, y: 5 }, at({ '4,5': f(2), '6,6': f(1) }))!.id, 1)
  assert.equal(neighbourOf({ x: 5, y: 5 }, at({ '4,5': f(1), '5,6': f(9, { community: 3 }) }))!.id, 9)
  assert.equal(neighbourOf({ x: 5, y: 5 }, at({ '4,5': f(1, { gift: 'wrapped' }) })), null)
  assert.equal(neighbourOf({ x: 5, y: 5 }, at({ '3,5': f(1) })), null, 'not touching')
})

test('the demo joins by the API\'s rule: the cell touches the head or a member of the group it was bought by', () => {
  const cells: Record<string, { id: number }> = { '5,5': { id: 1 }, '6,5': { id: 2 }, '20,20': { id: 3 } }
  const frameAt = (x: number, y: number) => cells[`${x},${y}`] ?? null
  const roots = new Map([[2, 1]])
  assert.equal(groupOf({ x: 7, y: 5 }, 1, roots, frameAt), 1, 'by a member')
  assert.equal(groupOf({ x: 7, y: 5 }, 2, roots, frameAt), 1, 'bought by a member: its head\'s group')
  assert.equal(groupOf({ x: 9, y: 9 }, 1, roots, frameAt), null)
  assert.equal(groupOf({ x: 21, y: 20 }, 3, roots, frameAt), 3, 'a frame by itself heads a new one')
  assert.deepEqual(parseDemoGroups('not json'), { roots: [], named: [] })
  assert.deepEqual(parseDemoGroups('{"roots":[[1,2]],"named":[]}').roots, [[1, 2]])
})
