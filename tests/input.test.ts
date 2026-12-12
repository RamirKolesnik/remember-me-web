import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures, keyGesture, pinchOf, wheelGesture, type Cursor, type GestureHandlers, type Point } from '../app/canvas/input.ts'
import { createCamera, toCell, type Camera } from '../app/canvas/camera.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`)

/** A camera and a gesture tracker that records what it tells the component. */
function setup(over: Partial<GestureHandlers> = {}) {
  const cam: Camera = { ...createCamera(10), cx: 500, cy: 500, width: 800, height: 600 }
  const log: string[] = []
  const cursors: Cursor[] = []
  const taps: boolean[] = []
  const g = createGestures(cam, {
    press: () => log.push('press'),
    pinchStart: () => log.push('pinch'),
    pressMove: () => {},
    release: (_p: Point, tap: boolean) => { taps.push(tap) },
    moved: () => log.push('moved'),
    cursor: (c) => cursors.push(c),
    ...over,
  })
  return { cam, g, log, cursors, taps }
}

test('a press and release without moving is a tap', () => {
  const { cam, g, log, cursors, taps } = setup()
  g.down(1, { x: 100, y: 100 })
  assert.equal(g.count, 1)
  assert.ok(g.has(1))
  g.move(1, { x: 102, y: 102 }) // 4 px: still a tap
  g.up(1, { x: 102, y: 102 })
  assert.deepEqual(taps, [true])
  assert.deepEqual(log, ['press'])
  assert.deepEqual(cursors, ['rest'])
  assert.deepEqual([cam.cx, cam.cy], [500, 500])
  assert.equal(g.count, 0)
})

test('moving more than 5 px drags the wall', () => {
  const { cam, g, log, cursors, taps } = setup()
  g.down(1, { x: 100, y: 100 })
  g.move(1, { x: 104, y: 102 }) // 6 px
  near(cam.cx, 500 - 0.4)
  near(cam.cy, 500 - 0.2)
  g.move(1, { x: 150, y: 100 })
  near(cam.cx, 495)
  near(cam.cy, 500)
  g.up(1, { x: 150, y: 100 })
  assert.deepEqual(taps, [false])
  assert.deepEqual(log, ['press', 'moved', 'moved'])
  assert.deepEqual(cursors, ['grabbing', 'grabbing', 'rest'])
})

test('moves of a pointer that is not down do nothing', () => {
  const { cam, g, log } = setup()
  g.move(7, { x: 300, y: 300 })
  assert.equal(g.has(7), false)
  assert.deepEqual(log, [])
  assert.deepEqual([cam.cx, cam.cy], [500, 500])
})

test('pressMove can hold the press in place or start a drag at once', () => {
  let answer: 'hold' | 'drag' | void = 'hold'
  const { cam, g, taps } = setup({ pressMove: () => answer })
  g.down(1, { x: 100, y: 100 })
  g.move(1, { x: 160, y: 100 }) // held: far, but the wall stays
  assert.equal(cam.cx, 500)
  answer = 'drag'
  g.move(1, { x: 101, y: 100 }) // 1 px, yet a drag now
  near(cam.cx, 499.9)
  answer = 'hold'
  g.move(1, { x: 110, y: 100 }) // once dragging, pressMove is not asked
  near(cam.cx, 499)
  g.up(1, { x: 110, y: 100 })
  assert.deepEqual(taps, [false])
})

test('two fingers pinch: the point between them stays put', () => {
  const { cam, g, log } = setup()
  g.down(1, { x: 300, y: 300 })
  g.down(2, { x: 500, y: 300 })
  assert.deepEqual(log, ['press', 'pinch'])
  const before = toCell(cam, 400, 300)
  g.move(2, { x: 700, y: 300 }) // twice as far apart, mid moves to 500
  near(cam.s, 20)
  const after = toCell(cam, 500, 300)
  near(after.fx, before.fx)
  near(after.fy, before.fy)
})

test('a pinch is never a tap, and one finger left keeps panning', () => {
  const { cam, g, cursors, taps } = setup()
  g.down(1, { x: 300, y: 300 })
  g.down(2, { x: 500, y: 300 })
  g.up(2, { x: 500, y: 300 })
  assert.deepEqual(taps, [false])
  assert.deepEqual(cursors, []) // a finger is still down
  const cx = cam.cx
  g.move(1, { x: 301, y: 300 }) // 1 px pans right away
  near(cam.cx, cx - 0.1)
  g.up(1, { x: 301, y: 300 })
  assert.deepEqual(taps, [false, false])
  assert.deepEqual(cursors, ['grabbing', 'rest'])
})

test('a release that takes the gesture ends it with the pointer cursor', () => {
  const { cam, g, cursors } = setup({ release: () => true })
  g.down(1, { x: 300, y: 300 })
  g.down(2, { x: 500, y: 300 })
  g.up(2, { x: 500, y: 300 })
  assert.deepEqual(cursors, [])
  // No panning on with the finger left: the drag is still the first one.
  g.up(1, { x: 300, y: 300 })
  assert.deepEqual(cursors, ['pointer'])
  assert.equal(cam.cx, 500)
})

test('pinchOf never divides by zero', () => {
  assert.deepEqual(pinchOf({ x: 0, y: 0 }, { x: 6, y: 8 }), { dist: 10, mid: { x: 3, y: 4 } })
  assert.equal(pinchOf({ x: 5, y: 5 }, { x: 5, y: 5 }).dist, 1)
})

test('the wheel zooms, a sideways swipe pans, ctrl zooms faster', () => {
  assert.deepEqual(wheelGesture(0, -100, false), { zoom: Math.exp(0.15) })
  assert.deepEqual(wheelGesture(10, 100, false), { zoom: Math.exp(-0.15) })
  assert.deepEqual(wheelGesture(30, 10, false), { panX: 30 })
  assert.deepEqual(wheelGesture(30, 10, true), { zoom: Math.exp(-0.1) })
})

test('keys: arrows step, + and - zoom, the rest is ignored', () => {
  assert.deepEqual(keyGesture('ArrowLeft'), { step: [-1, 0] })
  assert.deepEqual(keyGesture('ArrowDown'), { step: [0, 1] })
  assert.deepEqual(keyGesture('+'), { zoom: 1.25 })
  assert.deepEqual(keyGesture('='), { zoom: 1.25 })
  assert.deepEqual(keyGesture('-'), { zoom: 0.8 })
  assert.equal(keyGesture('a'), null)
  assert.equal(keyGesture('toString'), null)
})
