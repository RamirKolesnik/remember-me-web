import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  boxView, centerOn, clampCenter, clampScale, createCamera, fitSquarePx, heartFitPx, MAX_CELL_PX, MIN_CELL_PX,
  boxInRoom, panBy, pinTo, revealAbove, screenX, screenY, toCell, viewOf, visibleCells, zoomAt, type Camera,
} from '../app/canvas/camera.ts'
import { HEART, WALL_SIZE } from '../app/shared/wall.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`)
const cam = (over: Partial<Camera> = {}): Camera => ({ ...createCamera(10), width: 800, height: 600, ...over })

test('a new camera looks at the heart', () => {
  const c = createCamera(4)
  assert.deepEqual(c, { cx: HEART.cx, cy: HEART.cy, s: 4, width: 0, height: 0 })
})

test('screen and cell coordinates convert both ways', () => {
  const c = cam({ cx: 100, cy: 200 })
  assert.deepEqual(toCell(c, 400, 300), { fx: 100, fy: 200 })
  assert.deepEqual(toCell(c, 410, 280), { fx: 101, fy: 198 })
  for (const [x, y] of [[0, 0], [123.5, 77.25], [800, 600]] as const) {
    const { fx, fy } = toCell(c, x, y)
    near(screenX(c, fx), x)
    near(screenY(c, fy), y)
  }
})

test('the zoom stays within its limits', () => {
  assert.equal(clampScale(0.01), MIN_CELL_PX)
  assert.equal(clampScale(1e6), MAX_CELL_PX)
  assert.equal(clampScale(5), 5)
})

test('the center stays on the wall, give or take 50 cells', () => {
  const c = cam({ cx: -500, cy: WALL_SIZE + 500 })
  clampCenter(c)
  assert.equal(c.cx, -50)
  assert.equal(c.cy, WALL_SIZE + 50)
})

test('zooming keeps the cell under the pointer in place', () => {
  const c = cam({ cx: 300, cy: 400 })
  const before = toCell(c, 120, 90)
  zoomAt(c, 120, 90, 2)
  assert.equal(c.s, 20)
  const after = toCell(c, 120, 90)
  near(after.fx, before.fx)
  near(after.fy, before.fy)
  zoomAt(c, 120, 90, 1e6)
  assert.equal(c.s, MAX_CELL_PX)
})

test('a pinch pins a cell under the fingers', () => {
  const c = cam()
  pinTo(c, 500, 500, 200, 100, 8)
  assert.equal(c.s, 8)
  const p = toCell(c, 200, 100)
  near(p.fx, 500)
  near(p.fy, 500)
})

test('panning moves by screen pixels', () => {
  const c = cam({ cx: 300, cy: 400 })
  panBy(c, 80, -40)
  near(c.cx, 308)
  near(c.cy, 396)
})

test('a frame under a phone\'s card moves up into the room above it', () => {
  const c = cam({ cx: 500.5, cy: 500.5, s: 40, width: 390, height: 844 })
  // The frame in the middle of the screen, the sheet from 361 px down: it is covered.
  const cy = revealAbove(c, 500, 1, 76, 361)
  assert.ok(cy !== null)
  const moved = { ...c, cy: cy! }
  near(screenY(moved, 500.5), (76 + 361) / 2)
  // Already above the sheet: it stays.
  assert.equal(revealAbove(moved, 500, 1, 76, 361), null)
  // Under the header counts as hidden too.
  assert.ok(revealAbove({ ...c, cy: 520 }, 500, 1, 76, 361) !== null)
})

test('a community glides into the room its card leaves, further out if it does not fit', () => {
  const c = cam({ cx: 500, cy: 500, s: 20 })
  const at = (v: { x: number; y: number; s: number }) => ({ ...c, cx: v.x, cy: v.y, s: v.s })
  // A folio from 500 px on: a box in the middle of the 800 px screen reaches under it.
  const box = { x0: 497, y0: 498, x1: 506, y1: 501 }, room = { left: 0, top: 76, right: 500, bottom: 600 }
  const v = boxInRoom(c, box, room)
  assert.ok(v)
  assert.equal(v.s, 20, 'it fits: no zoom')
  near(screenX(at(v), 502), 250)
  near(screenY(at(v), 500), (76 + 600) / 2)
  // There already: the wall stays.
  assert.equal(boxInRoom(at(v), box, room), null)
  // Too big for what is above a phone's sheet: whole, further out.
  const low = { left: 90, top: 76, right: 390, bottom: 216 }, tall = { x0: 490, y0: 490, x1: 501, y1: 509 }
  const far = boxInRoom(c, tall, low)!
  assert.ok(far.s < 20)
  assert.ok(screenY(at(far), 490) >= 76 && screenY(at(far), 510) <= 216)
  assert.ok(screenX(at(far), 490) >= 90 && screenX(at(far), 502) <= 390)
  // Next to no room: it stays as it is.
  assert.equal(boxInRoom(c, tall, { ...low, bottom: 120 }), null)
})

test('centerOn moves, zooms only when asked, and clamps', () => {
  const c = cam()
  centerOn(c, 10, 20)
  assert.deepEqual([c.cx, c.cy, c.s], [10, 20, 10])
  centerOn(c, 10, 20, 0)
  assert.equal(c.s, 10)
  centerOn(c, -999, 20, 0.001)
  assert.deepEqual([c.cx, c.s], [-50, MIN_CELL_PX])
})

test('fits: a zone, the heart, a box', () => {
  const c = cam()
  near(fitSquarePx(c, 100), 5.4)
  const h = heartFitPx(c)
  assert.ok(h * HEART.w <= 800 * 0.5 + 1e-9 && h * HEART.h <= 600 * 0.62 + 1e-9)
  assert.equal(heartFitPx(cam({ width: 0, height: 0 })), MIN_CELL_PX)
  assert.deepEqual(boxView(c, 10, 20, 19, 29), { x: 15, y: 25, s: 27 })
  assert.equal(boxView(c, 0, 0, 0, 0).s, 48)
})

test('visible cells are cut to the wall', () => {
  assert.deepEqual(visibleCells(cam({ cx: 100, cy: 100 })), { x0: 60, x1: 140, y0: 70, y1: 130 })
  assert.deepEqual(visibleCells(cam({ cx: 0, cy: WALL_SIZE })), { x0: 0, x1: 40, y0: WALL_SIZE - 30, y1: WALL_SIZE })
})

test('the view event is in cells', () => {
  assert.deepEqual(viewOf(cam({ cx: 1, cy: 2 })), { cx: 1, cy: 2, w: 80, h: 60 })
})
