import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beatsOf, cellsFromHeart, collectionOf, constellationOf, ecgPaths, profileLink } from '../app/shared/pulse.ts'
import { NO_MILESTONES } from '../app/shared/wall.ts'

const day = (d: string) => Date.parse(`${d}T09:00:00Z`)
const f = (id: number, number: number, x: number, y: number, beatAt: number | null) => ({ id, number, x, y, size: 1, beatAt })

test('profile link: a prerendered page with the handle in the query', () => {
  assert.equal(profileLink('https://ramirkolesnik.github.io', '/remember-me-web/', 'aziza'), 'https://ramirkolesnik.github.io/remember-me-web/p/?u=aziza')
  assert.equal(profileLink('http://localhost:3000/', '/', 'a_b'), 'http://localhost:3000/p/?u=a_b')
})

test('beats run in time order from the first one to now', () => {
  const frames = [f(2, 777, 0, 0, day('2026-11-29')), f(1, 212, 0, 0, day('2026-11-28')), f(3, 1004, 0, 0, null)]
  const beats = beatsOf(frames, day('2026-12-08'), (x) => x.number === 777)
  assert.deepEqual(beats.map((b) => b.frame.number), [212, 777])
  assert.equal(beats[0]!.at, 0)
  assert.ok(beats.every((b) => b.at <= 0.92))
  assert.deepEqual(beats.map((b) => b.gold), [false, true])
})

test('beats close together are pushed apart and their labels take turns', () => {
  const t = day('2026-12-06')
  const frames = [f(1, 1, 0, 0, t), f(2, 2, 0, 0, t + 1000), f(3, 3, 0, 0, t + 2000)]
  const beats = beatsOf(frames, t + 30 * 86_400_000, () => false)
  for (let i = 1; i < beats.length; i++) assert.ok(beats[i]!.at - beats[i - 1]!.at >= 0.0599)
  assert.deepEqual(beats.map((b) => b.row), [0, 1, 0])
})

test('many beats on one day still fit the line', () => {
  const t = day('2026-12-06')
  const frames = Array.from({ length: 30 }, (_, i) => f(i + 1, i + 1, 0, 0, t + i))
  const beats = beatsOf(frames, t + 1000, () => false)
  assert.ok(beats.at(-1)!.at <= 0.92 + 1e-9)
  for (let i = 1; i < beats.length; i++) assert.ok(beats[i]!.at > beats[i - 1]!.at)
})

test('no beats, no line', () => {
  assert.deepEqual(beatsOf([], Date.now(), () => false), [])
  assert.equal(ecgPaths([]).line, 'M0,100 L1000,100')
})

test('the line has a spike per beat; gold spikes are drawn again on top', () => {
  const p = ecgPaths([{ at: 0, gold: true }, { at: 0.5, gold: false }, { at: 0.9, gold: false }])
  assert.equal(p.line.match(/,20 /g)?.length, 3, 'three spikes')
  assert.match(p.gold, /^M2,100 L2,100 L8,110 L16,20/)
  assert.equal(p.gold.split('M').length - 1, 1)
})

test('cells from the heart', () => {
  assert.equal(cellsFromHeart({ x: 486, y: 500, size: 1 }), 0, 'right outside its glow')
  assert.equal(cellsFromHeart({ x: 514, y: 505, size: 1 }), 0)
  assert.equal(cellsFromHeart({ x: 470, y: 481, size: 1 }), 16)
  assert.equal(cellsFromHeart({ x: 0, y: 0, size: 1 }), 488)
})

test('the constellation is a square around the heart that holds every frame', () => {
  const c = constellationOf([{ id: 1, x: 470, y: 481, size: 1 }, { id: 2, x: 602, y: 433, size: 1 }])
  assert.equal(c.x0, c.y0)
  for (const p of c.points) {
    assert.ok(p.left > 0 && p.left < 100 && p.top > 0 && p.top < 100)
  }
  assert.ok(Math.abs(c.heart.left + c.heart.width / 2 - 50) < 1, 'the heart in the middle')
  // Near the heart only: the Chambers at least.
  const small = constellationOf([{ id: 1, x: 494, y: 494, size: 1 }])
  assert.ok(small.size >= 100)
  // Far out: never past the wall.
  const big = constellationOf([{ id: 1, x: 0, y: 1001, size: 1 }])
  assert.equal(big.x0, 0)
  assert.equal(big.size, 1002)
})

test('the collection lists every tag, with the frames that have it', () => {
  const frames = [f(1, 212, 470, 481, 0), f(2, 777, 602, 433, 0), f(3, 1004, 486, 500, 0)]
  const c = collectionOf(frames, null)
  assert.deepEqual(c.map((t) => t.id), ['founder', 'lucky', 'heart-neighbour', 'first-wave', 'first-in-zone', 'last-spot'])
  assert.deepEqual(c.find((t) => t.id === 'founder')!.numbers, [212, 777])
  assert.deepEqual(c.find((t) => t.id === 'lucky')!.numbers, [777])
  assert.deepEqual(c.find((t) => t.id === 'heart-neighbour')!.numbers, [1004])
  assert.deepEqual(c.find((t) => t.id === 'first-wave')!.numbers, [], 'needs milestones')
  // Before the second wave every frame is "first wave": it counts only after, as on the cards.
  const early = collectionOf(frames, { ...NO_MILESTONES, firstWaveLast: null })
  assert.deepEqual(early.find((t) => t.id === 'first-wave')!.numbers, [])
  const later = collectionOf(frames, { ...NO_MILESTONES, firstWaveLast: 800 })
  assert.deepEqual(later.find((t) => t.id === 'first-wave')!.numbers, [212, 777])
})
