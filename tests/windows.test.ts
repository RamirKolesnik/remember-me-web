import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wallWindows, MAX_WINDOW_CELLS } from '../app/shared/windows.ts'
import { WALL_SIZE } from '../app/shared/wall.ts'

function check(size: number) {
  const seen = new Uint8Array(size * size)
  for (const [x0, y0, x1, y1] of wallWindows(size)) {
    assert.ok((x1 - x0 + 1) * (y1 - y0 + 1) <= MAX_WINDOW_CELLS)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) seen[y * size + x]!++
  }
  assert.ok(seen.every((v) => v === 1), 'every cell exactly once')
}

test('windows cover the whole wall, last rows and columns too', () => {
  check(WALL_SIZE)
  const last = wallWindows(WALL_SIZE).at(-1)!
  assert.deepEqual(last.slice(2), [WALL_SIZE - 1, WALL_SIZE - 1])
})

test('windows work for other sizes', () => {
  for (const s of [1, 499, 500, 501, 1000, 1001, 1500]) check(s)
})

test('the wall loads in 9 windows', () => {
  assert.equal(wallWindows(WALL_SIZE).length, 9)
})
