import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changedChunks, CHUNK, chunkOf, chunkRange, CHUNKS, framesNear, indexFrames } from '../app/canvas/chunks.ts'
import { chunkSide, createTiles, LEVELS, tileLevel } from '../app/canvas/tiles.ts'
import { makeScene, onScreen } from '../app/canvas/layers/scene.ts'
import { createCamera, type Camera } from '../app/canvas/camera.ts'
import { GIFT_COLOR } from '../app/canvas/chest.ts'
import { HEART, WALL_SIZE } from '../app/shared/wall.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

let nextId = 1
const frame = (over: Partial<WallFrame> = {}): WallFrame => ({
  id: nextId++, number: 7, x: 500, y: 470, size: 1, name: 'Ann', note: '', color: '#123456', ink: '#fff', initials: 'A',
  placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null as unknown as WallFrame['gift'], community: null, ...over,
})

/** A pseudo-random wall: the same every run. */
function wall(n: number): WallFrame[] {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const taken = new Set<number>()
  const out: WallFrame[] = []
  while (out.length < n) {
    const x = Math.floor(rnd() * WALL_SIZE), y = Math.floor(rnd() * WALL_SIZE)
    if (taken.has(y * WALL_SIZE + x)) continue
    taken.add(y * WALL_SIZE + x)
    out.push(frame({ x, y, color: rnd() < 0.5 ? '#aa0000' : '#00aa00' }))
  }
  return out
}

const WHOLE = { min: 0, max: WALL_SIZE - 1 }
const scene = (over: Partial<Camera>) => makeScene({ ...createCamera(10), width: 800, height: 600, ...over }, WHOLE, 0, false)

test('frames go to the chunk of their top left cell', () => {
  assert.equal(CHUNKS, 16)
  assert.equal(chunkOf(0, 0), 0)
  assert.equal(chunkOf(CHUNK, 0), 1)
  assert.equal(chunkOf(0, CHUNK), CHUNKS)
  assert.equal(chunkOf(WALL_SIZE - 1, WALL_SIZE - 1), CHUNKS * CHUNKS - 1)
  const a = frame({ x: 3, y: 4 }), b = frame({ x: 70, y: 4 }), c = frame({ x: 5, y: 1 })
  const idx = indexFrames([a, b, c])
  assert.deepEqual(idx.chunks[0], [a, c])
  assert.deepEqual(idx.chunks[1], [b])
  assert.equal(idx.byId.get(b.id), b)
  assert.equal(idx.maxSize, 1)
  // The heart's owner is drawn in the locket: it does not make frames big.
  assert.equal(indexFrames([a, frame({ x: HEART.x, y: HEART.y, size: HEART.size })]).maxSize, 1)
  assert.equal(chunkSide(0), CHUNK)
  assert.equal(chunkSide(CHUNKS - 1), WALL_SIZE - (CHUNKS - 1) * CHUNK)
})

test('the chunks near the screen hold every frame on screen', () => {
  const frames = wall(20000)
  const idx = indexFrames(frames)
  const views: Partial<Camera>[] = [
    { cx: WALL_SIZE / 2, cy: WALL_SIZE / 2, s: 0.6 },
    { cx: HEART.cx, cy: HEART.cy, s: 2.5 },
    { cx: 3, cy: 2, s: 8 },
    { cx: CHUNK, cy: CHUNK * 3, s: 31 },
    { cx: WALL_SIZE - 2, cy: WALL_SIZE - 5, s: 12 },
  ]
  for (const v of views) {
    const sc = scene(v)
    const want = frames.filter((f) => onScreen(sc, f)).map((f) => f.id).sort((a, b) => a - b)
    const near = [...framesNear(idx, sc)]
    const got = near.filter((f) => onScreen(sc, f)).map((f) => f.id).sort((a, b) => a - b)
    assert.deepEqual(got, want, JSON.stringify(v))
    if (v.s! >= 8) assert.ok(near.length < frames.length / 4, `${v.s} px walks only the chunks near the screen`)
  }
  // A cell box past the wall's edge stays inside it.
  assert.deepEqual(chunkRange({ x0: -50, x1: 5000, y0: -50, y1: 5000 }), { cx0: 0, cx1: CHUNKS - 1, cy0: 0, cy1: CHUNKS - 1 })
})

test('changed chunks: a frame came, or one was swapped for a new version', () => {
  const frames = wall(500)
  const a = indexFrames(frames)
  assert.equal(changedChunks(null, a).length, CHUNKS * CHUNKS)
  assert.deepEqual(changedChunks(a, indexFrames([...frames])), [])
  const swapped = frames.map((f, i) => (i === 10 ? { ...f, gift: 'opened' as WallFrame['gift'] } : f))
  assert.deepEqual(changedChunks(a, indexFrames(swapped)), [chunkOf(frames[10]!.x, frames[10]!.y)])
  const added = frame({ x: 1001, y: 0 })
  assert.deepEqual(changedChunks(a, indexFrames([...frames, added])), [chunkOf(1001, 0)])
})

test('tile level: never enlarged, shrunk by 1.25 at most; live once frames are more than squares', () => {
  assert.equal(tileLevel(0.72, 1), 0.781)
  assert.equal(tileLevel(2.5, 1), 2.98)
  assert.equal(tileLevel(2.5, 2), 5.821)
  assert.equal(tileLevel(5.9, 2), 14.211)
  assert.equal(tileLevel(5.9, 3), null)
  assert.equal(tileLevel(6, 1), null)
  assert.equal(tileLevel(8, 1), null)
  for (let s = 0.5; s < 6; s += 0.05) {
    for (const dpr of [1, 1.5, 2]) {
      const p = tileLevel(s, dpr)!
      assert.ok(p >= s * dpr && p <= s * dpr * 1.25 + 1e-9, `${s} @${dpr}: ${p}`)
    }
  }
  assert.ok(LEVELS.every((p, i) => i === 0 || p > LEVELS[i - 1]!))
})

/** Canvases that write down the squares drawn on them. */
function fakeCanvas() {
  const made: { w: number; h: number; rects: { color: string; alpha: number; x: number; y: number; w: number }[] }[] = []
  const newCanvas = (w: number, h: number) => {
    const rec = { w, h, rects: [] as (typeof made)[number]['rects'] }
    made.push(rec)
    const ctx = {
      globalAlpha: 1, fillStyle: '',
      fillRect(x: number, y: number, rw: number) { rec.rects.push({ color: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w: rw }) },
    }
    return { width: w, height: h, getContext: () => ctx } as unknown as HTMLCanvasElement
  }
  return { made, newCanvas }
}

function screen() {
  const images: { x: number; y: number; w: number; h: number }[] = []
  const ctx = { drawImage(_t: unknown, _sx: number, _sy: number, _sw: number, _sh: number, x: number, y: number, w: number, h: number) { images.push({ x, y, w, h }) } } as unknown as CanvasRenderingContext2D
  return { ctx, images }
}

test('tiles: drawn once, again only for what changed; live frames left out', () => {
  const a = frame({ x: 2, y: 3 }), b = frame({ x: 10, y: 3, gift: 'wrapped' }), c = frame({ x: 70, y: 3 })
  const heartOwner = frame({ x: HEART.x, y: HEART.y, size: HEART.size })
  let idx = indexFrames([a, b, c, heartOwner])
  const { made, newCanvas } = fakeCanvas()
  const tiles = createTiles(newCanvas)
  const sc = scene({ cx: WALL_SIZE / 2, cy: WALL_SIZE / 2, s: 0.7, width: 720, height: 720 })
  const live = new Set<number>()
  const out = screen()
  assert.equal(tiles.draw(out.ctx, sc, { index: idx, spot: null, live, dpr: 1 }), true)
  // One tile per chunk with frames, at 1 px per cell.
  assert.equal(made.length, 3)
  assert.equal(out.images.length, 3)
  assert.deepEqual(made[0]!.rects.map((r) => [r.x, r.y, r.w].map((v) => Math.round(v / 0.781 * 1000) / 1000)), [[2, 3, 1.024], [10, 3, 1.024]])
  // ...a square at least 0.8 px wide, as drawn straight on screen.
  // A wrapped gift is a gift box.
  assert.equal(made[0]!.rects[1]!.color, GIFT_COLOR)
  // The heart's owner shows in the locket, not in a tile.
  assert.equal(made.flatMap((m) => m.rects).length, 3)
  // Tiles meet on whole px.
  for (const im of out.images) assert.ok([im.x, im.y, im.x + im.w, im.y + im.h].every(Number.isInteger))

  // Nothing changed: nothing drawn again.
  tiles.draw(out.ctx, sc, { index: idx, spot: null, live, dpr: 1 })
  assert.equal(made.length, 3)

  // A frame turns live (selected): its chunk is drawn again without it.
  tiles.draw(out.ctx, sc, { index: idx, spot: null, live: new Set([a.id]), dpr: 1 })
  assert.equal(made.length, 4)
  assert.deepEqual(made[3]!.rects.map((r) => Math.round(r.x / 0.781)), [10])

  // A gift is unwrapped: only its chunk again.
  idx = indexFrames([a, { ...b, gift: 'opened' as WallFrame['gift'] }, c, heartOwner])
  tiles.draw(out.ctx, sc, { index: idx, spot: null, live: new Set([a.id]), dpr: 1 })
  assert.equal(made.length, 5)
  assert.equal(made[4]!.rects[0]!.color, b.color)

  // The filter fades the rest: every tile again.
  const spot = { ids: new Set([c.id]) }
  tiles.draw(out.ctx, sc, { index: idx, spot, live: new Set([a.id]), dpr: 1 })
  assert.equal(made.length, 8)
  assert.deepEqual(made.slice(5).flatMap((m) => m.rects.map((r) => r.alpha)), [0.15, 1])

  // Zoomed in to another level: every tile again, sharper.
  tiles.draw(out.ctx, scene({ cx: 30, cy: 30, s: 2.5, width: 720, height: 720 }), { index: idx, spot, live: new Set([a.id]), dpr: 1 })
  assert.equal(made.at(-1)!.w, Math.ceil(chunkSide(0) * 2.98))

  // Close enough for photos: not from tiles.
  assert.equal(tiles.draw(out.ctx, scene({ cx: 30, cy: 30, s: 8 }), { index: idx, spot, live, dpr: 1 }), false)
})
