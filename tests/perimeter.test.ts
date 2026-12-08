import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellsAround, outlineOf } from '../app/shared/perimeter.ts'
import { canFound, membersToGo, touches } from '../app/shared/community.ts'

const block = (x0: number, y0: number, w: number, h: number) => {
  const out: { x: number; y: number }[] = []
  for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) out.push({ x, y })
  return out
}
/** Corners of a loop, without the closing repeat, as "x,y" strings. */
const corners = (loop: number[]) => {
  const out: string[] = []
  for (let i = 0; i < loop.length - 2; i += 2) out.push(`${loop[i]},${loop[i + 1]}`)
  return out.sort()
}

test('one cell: a square of its four corners', () => {
  const o = outlineOf([{ x: 5, y: 7 }])!
  assert.equal(o.loops.length, 1)
  assert.deepEqual(corners(o.loops[0]!), ['5,7', '5,8', '6,7', '6,8'])
  assert.deepEqual(o.box, { x0: 5, y0: 7, x1: 5, y1: 7 })
  // Closed: ends where it starts.
  const l = o.loops[0]!
  assert.deepEqual(l.slice(-2), l.slice(0, 2))
})

test('a block is one loop round its edge, straight runs merged', () => {
  const o = outlineOf(block(10, 10, 3, 3))!
  assert.equal(o.loops.length, 1)
  assert.deepEqual(corners(o.loops[0]!), ['10,10', '10,13', '13,10', '13,13'])
})

test('the outline follows the patch, not every frame in it', () => {
  // An L: a 3x3 head square and the ninth member sticking out to the right.
  const o = outlineOf([...block(0, 0, 3, 3), { x: 3, y: 1 }])!
  assert.equal(o.loops.length, 1)
  assert.deepEqual(corners(o.loops[0]!), ['0,0', '0,3', '3,0', '3,1', '3,2', '3,3', '4,1', '4,2'])
})

test('a hole inside the patch gets its own loop', () => {
  const ring = block(0, 0, 3, 3).filter((c) => !(c.x === 1 && c.y === 1))
  const o = outlineOf(ring)!
  assert.equal(o.loops.length, 2)
  const sets = o.loops.map(corners)
  assert.ok(sets.some((s) => s.join() === ['0,0', '0,3', '3,0', '3,3'].join()), 'the outer edge')
  assert.ok(sets.some((s) => s.join() === ['1,1', '1,2', '2,1', '2,2'].join()), 'the hole')
})

test('cells touching by a corner only still close their loops', () => {
  const o = outlineOf([{ x: 0, y: 0 }, { x: 1, y: 1 }])!
  const all = o.loops.flatMap(corners)
  // Eight corners in all, the shared one twice.
  assert.equal(all.length, 8)
  for (const l of o.loops) assert.deepEqual(l.slice(-2), l.slice(0, 2))
})

test('no cells, no outline', () => {
  assert.equal(outlineOf([]), null)
})

test('free cells round a patch: touching it, nearest to the head first', () => {
  const head = { x: 50, y: 50 }
  const all = cellsAround([head], () => true, head)
  assert.equal(all.length, 8)
  assert.ok(all.every((c) => touches(c.x, c.y, (x, y) => x === 50 && y === 50)))
  // Sides before corners.
  assert.ok(Math.abs(all[0]!.x - 50) + Math.abs(all[0]!.y - 50) === 1)
  const taken = cellsAround(block(0, 0, 3, 3), (x, y) => x >= 0 && y >= 0, { x: 1, y: 1 })
  assert.equal(taken.length, 7, 'only the sides that stay on the wall: right column and bottom row, corner once')
})

test('naming needs more than eight members', () => {
  assert.equal(canFound(8), false)
  assert.equal(canFound(9), true)
  assert.equal(membersToGo(5), 4)
})
