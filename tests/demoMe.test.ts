import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleOf } from '../app/shared/demoMe.ts'
import { GIFT_NAME } from '../app/shared/gifts.ts'
import { isFounder, isHeartNeighbour, luckyKind } from '../app/shared/wall.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

const DAY = 86_400_000
const frame = (id: number, number: number | null, x: number, y: number, over: Partial<WallFrame> = {}): WallFrame => ({
  id, number, x, y, size: 1, name: `F${id}`, note: '', color: '#333333', ink: '#FFFFFF', initials: 'F',
  placedAt: '', liveAt: 0, photoUrl: null, country: null, gift: null, community: null, ...over,
})

// A cell next to the heart, found the way the wall decides it.
function heartCell() {
  for (let y = 440; y < 560; y++) for (let x = 440; x < 560; x++) if (isHeartNeighbour(x, y, 1)) return { x, y }
  throw new Error('no cell by the heart')
}

test('the demo sample: a lucky founder, one by the heart, a founder, a later one with a photo', () => {
  const near = heartCell()
  const lucky = [...Array(1000).keys()].map((i) => i + 1).find((n) => isFounder(n) && luckyKind(n) !== null)!
  const wall = [
    frame(1, 5, 10, 10, { gift: 'wrapped' }),
    frame(2, lucky, 20, 20),
    frame(3, 1500, near.x, near.y),
    frame(4, 40, 30, 30),
    frame(5, 2000, 40, 40, { photoUrl: 'p.jpg' }),
    frame(6, 3000, 50, 50, { size: 2 }),
  ]
  const now = Date.parse('2026-12-25T12:00:00Z')
  const s = sampleOf(wall, now)
  assert.deepEqual(s.frames.map((f) => f.id), [2, 3, 4, 5])
  assert.deepEqual(s.frames.map((f) => (now - f.beatAt) / DAY), [18, 16, 7, 2], 'oldest first')
  assert.equal(s.gifts.length, 1)
  assert.equal(s.gifts[0]!.gift, 'wrapped')
  assert.equal(s.gifts[0]!.name, GIFT_NAME)
  assert.equal(s.gifts[0]!.id, 7, 'an id the wall does not use')
  assert.equal(s.gifts[0]!.number, 3001)
  assert.equal(s.opened.length, 2)
})

test('a small wall gives a smaller sample, never the same frame twice', () => {
  const s = sampleOf([frame(1, 12, 10, 10)], 0)
  assert.deepEqual(s.frames.map((f) => f.id), [1])
  assert.deepEqual(sampleOf([], 0).frames, [])
})
