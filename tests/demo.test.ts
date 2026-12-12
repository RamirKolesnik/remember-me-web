import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDemoFrames, demoCount } from '../app/shared/demo.ts'
import { GIFT_NAME } from '../app/shared/gifts.ts'
import { isHeartArea, WALL_SIZE } from '../app/shared/wall.ts'

test('demoCount reads ?demo=N', () => {
  assert.equal(demoCount(''), null)
  assert.equal(demoCount('?n=12'), null)
  assert.equal(demoCount('?demo=200000'), 200000)
  assert.equal(demoCount('?bench&demo=5000.7'), 5000)
  assert.equal(demoCount('?demo=0'), null)
  assert.equal(demoCount('?demo=-3'), null)
  assert.equal(demoCount('?demo=lots'), null)
  assert.equal(demoCount('?demo=99999999'), WALL_SIZE * WALL_SIZE)
})

test('the default demo wall is unchanged', () => {
  const frames = buildDemoFrames()
  assert.equal(frames.length, 1800)
  // The first frame of the seeded wall, as it has always been.
  const f = frames[0]!
  assert.deepEqual([f.id, f.number, f.size, f.photoUrl, f.community], [1, 1, 1, null, null])
  assert.deepEqual(buildDemoFrames().map((g) => [g.x, g.y, g.name]), frames.map((g) => [g.x, g.y, g.name]))
})

test('a crowded demo wall has N frames on free cells, the same every time', () => {
  const n = 50_000
  const frames = buildDemoFrames(n)
  assert.equal(frames.length, n)
  const seen = new Set<number>()
  for (const f of frames) {
    assert.ok(f.x >= 0 && f.y >= 0 && f.x < WALL_SIZE && f.y < WALL_SIZE)
    assert.ok(!isHeartArea(f.x, f.y), `frame ${f.id} sits on the heart`)
    const c = f.y * WALL_SIZE + f.x
    assert.ok(!seen.has(c), `two frames on cell ${f.x},${f.y}`)
    seen.add(c)
  }
  assert.deepEqual(frames.map((f) => f.id), frames.map((_, i) => i + 1))
  const again = buildDemoFrames(n)
  assert.deepEqual(again.slice(0, 500).map((f) => [f.x, f.y, f.color, f.photoUrl]), frames.slice(0, 500).map((f) => [f.x, f.y, f.color, f.photoUrl]))
})

test('a crowded demo wall fills outward from the heart, with gifts and photos', () => {
  const frames = buildDemoFrames(200_000)
  const mid = (WALL_SIZE - 1) / 2
  const ring = (f: { x: number; y: number }) => Math.max(Math.abs(f.x - mid), Math.abs(f.y - mid))
  const avg = (list: typeof frames) => list.reduce((s, f) => s + ring(f), 0) / list.length
  assert.ok(avg(frames.slice(0, 1000)) < avg(frames.slice(-1000)), 'the first frames are nearer the heart')
  assert.ok(frames.every((f) => ring(f) < mid), 'it does not reach the wall\'s edge')
  const gifts = frames.filter((f) => f.gift === 'wrapped')
  assert.ok(gifts.length > 3000 && gifts.length < 7000)
  assert.ok(gifts.every((f) => f.name === GIFT_NAME && !f.photoUrl))
  const photos = frames.filter((f) => f.photoUrl)
  assert.ok(photos.length > 25_000 && photos.length < 40_000)
  // A handful of pictures shared by all, so the browser loads only a few.
  assert.ok(new Set(photos.map((f) => f.photoUrl)).size <= 8)
})

test('asking for more than the wall holds fills every free cell', () => {
  const frames = buildDemoFrames(WALL_SIZE * WALL_SIZE)
  let free = 0
  for (let y = 0; y < WALL_SIZE; y++) for (let x = 0; x < WALL_SIZE; x++) if (!isHeartArea(x, y)) free++
  assert.equal(frames.length, free)
})
