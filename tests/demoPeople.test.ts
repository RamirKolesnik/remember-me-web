import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dealOut, demoBeatAt } from '../app/shared/demoPeople.ts'
import { HEART } from '../app/shared/wall.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

const frame = (id: number, over: Partial<WallFrame> = {}): WallFrame => ({
  id, number: id, x: id % 400, y: Math.floor(id / 400), size: 1, name: `F${id}`, note: '', color: '#333333', ink: '#FFFFFF', initials: 'F',
  placedAt: 'Nov 2026', liveAt: null, photoUrl: null, country: null, gift: null, community: null, ...over,
})
const wall = [...Array(600).keys()].map((i) => frame(i + 1))

test('every frame of the demo wall is one person\'s, the same way every time', () => {
  const people = dealOut(wall, null)
  assert.deepEqual([...dealOut(wall, null)], [...people])
  const all = [...people.values()].flatMap((p) => p.frames.map((f) => f.id))
  assert.equal(all.length, wall.length)
  assert.equal(new Set(all).size, wall.length)
  assert.equal(new Set([...people.values()].map((p) => p.handle)).size, people.size, 'handles are their own')
  assert.ok([...people.values()].some((p) => p.frames.length > 3), 'some have several')
})

test('the heart and a gift in its box are nobody\'s; an opened gift is its opener\'s only frame', () => {
  const people = dealOut([
    frame(1, { gift: 'wrapped' }), frame(2, { gift: 'unwrapped' }), frame(3, { x: HEART.x, y: HEART.y, size: HEART.size }),
  ], null)
  assert.deepEqual([...people.values()].map((p) => p.frames.map((f) => f.id)), [[2]])
})

test('the visitor has their own frames and nobody else does', () => {
  const me = { handle: 'me_here', name: 'Me', photoUrl: null, frames: [frame(5), frame(900)] }
  const people = dealOut(wall, me)
  assert.deepEqual(people.get('me')!.frames.map((f) => f.id), [5, 900])
  assert.equal([...people.values()].filter((p) => p.frames.some((f) => f.id === 5)).length, 1)
  assert.ok(!dealOut(wall, { ...me, frames: [] }).has('me'))
})

test('a demo frame\'s day falls in its month; a bought one knows its own', () => {
  const at = new Date(demoBeatAt(frame(7))!)
  assert.equal(at.getFullYear(), 2026)
  assert.equal(at.getMonth(), 10)
  assert.equal(demoBeatAt(frame(7)), demoBeatAt(frame(7)))
  assert.equal(demoBeatAt(frame(7, { liveAt: 123 })), 123)
  assert.equal(demoBeatAt(frame(7, { placedAt: '' })), null)
})
