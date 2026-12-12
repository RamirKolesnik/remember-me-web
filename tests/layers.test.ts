import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boxOf, LOCKET, makeScene, onScreen } from '../app/canvas/layers/scene.ts'
import { openArea, VESSEL_REACH, VESSELS } from '../app/canvas/layers/grid.ts'
import { drawFrames, drawFresh, FRESH_MS, type FramesInput } from '../app/canvas/layers/frames.ts'
import { drawHints, drawMarks, ringPointNear } from '../app/canvas/layers/overlays.ts'
import { createCamera, screenX, screenY, visibleCells, type Camera } from '../app/canvas/camera.ts'
import { HEART, WALL_SIZE } from '../app/shared/wall.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

const cam = (over: Partial<Camera> = {}): Camera => ({ ...createCamera(10), width: 800, height: 600, ...over })
const WHOLE = { min: 0, max: WALL_SIZE - 1 }

/** A 2D context that only writes down what it is asked to do. */
function recorder() {
  const calls: { name: string; args: unknown[] }[] = []
  const sets: { name: string; value: unknown }[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === 'measureText') return (t: string) => ({ width: t.length * 7 })
      if (name === 'createRadialGradient') return () => ({ addColorStop() {} })
      return (...args: unknown[]) => { calls.push({ name, args }) }
    },
    set(target, name: string, value) {
      target[name] = value
      sets.push({ name, value })
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const count = (name: string) => calls.filter((c) => c.name === name).length
  return { ctx, calls, sets, count }
}

let nextId = 1
const frame = (over: Partial<WallFrame> = {}): WallFrame => ({
  id: nextId++, number: 7, x: 500, y: 470, size: 1, name: 'Ann', note: '', color: '#123456', ink: '#fff', initials: 'A',
  placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null as unknown as WallFrame['gift'], community: null, ...over,
})
const input = (over: Partial<FramesInput> = {}): FramesInput => ({
  frames: [], mine: null, spot: null, selectedId: null, rings: [], finale: null, photo: () => null, fresh: new Map(), now: 1000, ...over,
})

test('the scene turns the camera into screen px', () => {
  const c = cam({ cx: 400.5, cy: 300.25, s: 12 })
  const sc = makeScene(c, { min: 351, max: 650 }, 0.5, false)
  for (const x of [0, 351, 400.5, 1001]) assert.equal(sc.sx(x), screenX(c, x))
  for (const y of [0, 300.25, 777]) assert.equal(sc.sy(y), screenY(c, y))
  assert.deepEqual({ x0: sc.x0, x1: sc.x1, y0: sc.y0, y1: sc.y1 }, visibleCells(c))
  assert.equal(sc.W, WALL_SIZE * 12)
  assert.deepEqual([sc.ox, sc.oy, sc.ow], [screenX(c, 351), screenY(c, 351), 300 * 12])
  assert.deepEqual([sc.hcx, sc.hcy], [screenX(c, HEART.cx), screenY(c, HEART.cy)])
  assert.equal(sc.reach, 300 * 12 * 0.75)
  assert.equal(sc.beat, 0.5)
})

test('seams show from 6 px a cell; the warmth reaches at least 220 px', () => {
  assert.equal(makeScene(cam({ s: 5 }), WHOLE, 0, false).seam, 0)
  assert.equal(makeScene(cam({ s: 6 }), WHOLE, 0, false).seam, 1)
  assert.equal(makeScene(cam({ s: 200 }), WHOLE, 0, false).seam, 3)
  assert.equal(makeScene(cam({ s: 0.1 }), { min: 451, max: 550 }, 0, false).reach, 220)
})

test('the open area is the largest zone with no closed ring inside it', () => {
  assert.deepEqual(openArea(new Set()), WHOLE)
  assert.deepEqual(openArea(new Set([4])), { min: 201, max: 800 })
  assert.deepEqual(openArea(new Set([3, 4])), { min: 351, max: 650 })
  assert.deepEqual(openArea(new Set([2, 3, 4])), { min: 451, max: 550 })
})

test('the heart owner shows in the locket; everyone else in their cell', () => {
  assert.equal(boxOf({ x: HEART.x, y: HEART.y, size: HEART.size }), LOCKET)
  const f = { x: 10, y: 20, size: 2 }
  assert.equal(boxOf(f), f)
  const sc = makeScene(cam({ cx: 100, cy: 100, s: 10 }), WHOLE, 0, false) // cells 60..140 × 70..130
  assert.equal(onScreen(sc, { x: 100, y: 100, size: 1 }), true)
  assert.equal(onScreen(sc, { x: 10, y: 100, size: 1 }), false)
  assert.equal(onScreen(sc, { x: sc.x0 - 2, y: 100, size: 2 }), true, 'a frame reaching into view counts')
})

test('vessels know where blood reaches them', () => {
  assert.ok(VESSELS.length > 0)
  for (const v of VESSELS) {
    assert.ok(v.from >= 0 && v.len > 0)
    assert.ok(v.box.x0 <= v.box.x1 && v.box.y0 <= v.box.y1)
  }
  assert.equal(VESSEL_REACH, Math.max(...VESSELS.map((v) => v.from + v.len)))
})

test('frames: off-screen and the heart are skipped, the rest drawn', () => {
  const sc = makeScene(cam({ s: 4 }), WHOLE, 0, false)
  const { ctx, count } = recorder()
  const frames = [frame(), frame({ x: 5, y: 5 }), frame({ x: HEART.x, y: HEART.y, size: HEART.size as WallFrame['size'] })]
  drawFrames(ctx, sc, input({ frames }))
  assert.equal(count('fillRect'), 1, 'only the visible, small frame: a plain square')
})

test('frames: a photo is drawn once it has loaded and the frame is big enough', () => {
  const asked: string[] = []
  const photo = (url: string) => { asked.push(url); return {} as CanvasImageSource }
  const f = frame({ photoUrl: 'a.jpg' })
  let r = recorder()
  drawFrames(r.ctx, makeScene(cam({ s: 10 }), WHOLE, 0, false), input({ frames: [f], photo }))
  assert.equal(r.count('drawImage'), 1)
  r = recorder()
  drawFrames(r.ctx, makeScene(cam({ s: 7 }), WHOLE, 0, false), input({ frames: [f], photo }))
  assert.equal(r.count('drawImage'), 0)
  assert.deepEqual(asked, ['a.jpg'], 'not even asked for below 8 px')
})

test('frames: the finale can hide a frame; the filter fades the rest', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const a = frame(), b = frame({ x: 501 })
  const r = recorder()
  drawFrames(r.ctx, sc, input({ frames: [a, b], finale: (id) => (id === a.id ? { hide: true } : null) }))
  assert.equal(r.count('fill'), 1)
  const f = recorder()
  drawFrames(f.ctx, sc, input({ frames: [a, b], spot: { ids: new Set([b.id]) } }))
  const alphas = f.sets.filter((s) => s.name === 'globalAlpha').map((s) => s.value)
  assert.deepEqual(alphas, [0.15, 1, 1])
})

test('frames: new ones come back lit, unless the effects are off', () => {
  const a = frame(), b = frame({ x: 501 }), c = frame({ x: 502 })
  const fresh = new Map([[a.id, 1000 - FRESH_MS / 2], [b.id, 2000], [c.id, 1000]])
  const lit = drawFrames(recorder().ctx, makeScene(cam({ s: 10 }), WHOLE, 0, false), input({ frames: [a, b, c], fresh }))
  assert.deepEqual(lit.map((l) => [l.f.id, l.k]), [[a.id, 0.5], [c.id, 1]], 'one not yet live is not lit')
  assert.deepEqual(drawFrames(recorder().ctx, makeScene(cam({ s: 10 }), WHOLE, 0, true), input({ frames: [a], fresh })), [])
  const r = recorder()
  drawFresh(r.ctx, makeScene(cam({ s: 10 }), WHOLE, 0, false), lit)
  assert.equal(r.calls.filter((x) => x.name === 'fillText' && String(x.args[0]).startsWith('Heartbeat #7')).length, 2)
})

test('frames: your own frames do not react to rings', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const f = frame()
  const ring = { x: sc.sx(f.x + 0.5), y: sc.sy(f.y + 0.5), r: 0, a: 0.5, rgb: '1, 2, 3', w: 4 }
  const other = recorder()
  drawFrames(other.ctx, sc, input({ frames: [f], rings: [ring] }))
  assert.equal(other.count('stroke'), 1)
  const own = recorder()
  drawFrames(own.ctx, sc, input({ frames: [f], rings: [ring], mine: new Set([f.id]) }))
  assert.equal(own.count('stroke'), 0)
})

test('hints: suggested cells and the filter\'s rims', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const a = frame(), b = frame({ x: 501 })
  const r = recorder()
  drawHints(r.ctx, sc, { frames: [a, b], suggest: [{ x: 500, y: 500 }], spot: { ids: new Set([b.id]), color: '#fff' } })
  assert.equal(r.count('strokeRect'), 1)
  assert.equal(r.count('stroke'), 1)
})

test('a closed ring\'s label sits on the ring nearest the view', () => {
  // Ring 3 (index 2) runs from 201 to 800 around ring 2 (351..650): 150 cells wide.
  assert.deepEqual(ringPointNear(2, HEART.cx, HEART.cy), { px: 276, py: HEART.cy })
  assert.deepEqual(ringPointNear(2, 0, 0), { px: 276, py: 276 })
  assert.deepEqual(ringPointNear(2, 760, 300), { px: 726, py: 300 })
})

test('marks: the label asked for, and the ghost', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const closed = [{ id: 3, title: 'Veins', detail: 'Open soon' }, { id: 4, title: 'Capillaries', detail: '' }]
  const r = recorder()
  drawMarks(r.ctx, sc, { highlightZone: null, closed, tip: { id: 4, x: 100, y: 200, until: 0 }, cx: 0, cy: 0, ghost: { x: 500, y: 500, size: 2, valid: true } })
  const texts = r.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0])
  assert.deepEqual(texts, ['Capillaries'])
  assert.equal(r.count('fillRect'), 1)
  const lit = recorder()
  drawMarks(lit.ctx, sc, { highlightZone: 3, closed, tip: null, cx: 0, cy: 0, ghost: null })
  assert.deepEqual(lit.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]), ['Veins', 'Open soon'])
  assert.equal(lit.count('strokeRect'), 2, 'the lit zone: its outer and inner edges')
})
