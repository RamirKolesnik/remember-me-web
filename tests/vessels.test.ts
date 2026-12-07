import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeVessels } from '../app/shared/vessels.ts'
import { isHeartCell, WALL_SIZE } from '../app/shared/wall.ts'

// A grid node is inside the heart when the four cells around it are the heart's drawing.
const inside = (x: number, y: number) =>
  isHeartCell(x - 1, y - 1) && isHeartCell(x, y - 1) && isHeartCell(x - 1, y) && isHeartCell(x, y)
const touches = (x: number, y: number) =>
  isHeartCell(x - 1, y - 1) || isHeartCell(x, y - 1) || isHeartCell(x - 1, y) || isHeartCell(x, y)

const vessels = makeVessels()

test('every visitor gets the same vessels', () => {
  assert.deepEqual(makeVessels(), vessels)
})

test('fourteen main vessels leave the heart, with branches', () => {
  const main = vessels.filter((v) => v.width === 1)
  assert.equal(main.length, 14)
  assert.ok(vessels.length > main.length)
  for (const v of main) {
    const [x, y] = v.points as [number, number]
    assert.ok(touches(x, y) && !inside(x, y), `starts on the edge of the heart's drawing: ${x},${y}`)
    // and leaves it straight away: its first segment goes out, not along the heart
    const [x1, y1] = v.points.slice(2, 4) as [number, number]
    assert.ok(!touches(x1, y1), `first step leaves the heart: ${x1},${y1}`)
  }
})

test('vessels run along the seams and stay on the wall', () => {
  for (const v of vessels) {
    assert.equal(v.points.length % 2, 0)
    for (let i = 0; i < v.points.length; i += 2) {
      const x = v.points[i]!, y = v.points[i + 1]!
      assert.ok(Number.isInteger(x) && Number.isInteger(y))
      assert.ok(x >= 0 && x <= WALL_SIZE && y >= 0 && y <= WALL_SIZE)
      if (i >= 2) {
        const sameRow = y === v.points[i - 1], sameCol = x === v.points[i - 2]
        assert.ok(sameRow || sameCol, 'segments are horizontal or vertical')
      }
    }
  }
})

test('vessels never cut through the heart', () => {
  for (const v of vessels) {
    for (let i = 2; i < v.points.length; i += 2) {
      let x = v.points[i - 2]!, y = v.points[i - 1]!
      const tx = v.points[i]!, ty = v.points[i + 1]!
      while (x !== tx || y !== ty) {
        x += Math.sign(tx - x); y += Math.sign(ty - y)
        assert.ok(!inside(x, y), `${x},${y} is inside the heart`)
      }
    }
  }
})

test('main vessels reach far out', () => {
  const far = vessels.filter((v) => v.width === 1).filter((v) => {
    const n = v.points.length
    const x = v.points[n - 2]!, y = v.points[n - 1]!
    return Math.max(Math.abs(x - 500), Math.abs(y - 500)) > 300
  })
  assert.ok(far.length >= 10)
})
