import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BORDER, borderGeo, borderPx, drawBorder, sideStretches } from '../app/canvas/layers/border.ts'
import { makeScene } from '../app/canvas/layers/scene.ts'
import { panelLayout } from '../app/canvas/folio.ts'
import { createCamera, type Camera } from '../app/canvas/camera.ts'
import { WALL_SIZE } from '../app/shared/wall.ts'

const WHOLE = { min: 0, max: WALL_SIZE - 1 }
const scene = (over: Partial<Camera>) => makeScene({ ...createCamera(10), width: 1600, height: 900, ...over }, WHOLE, 0, false)
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`)

type Draw = { sx: number; sy: number; sw: number; sh: number; x: number; y: number; w: number; h: number }
/** What drawBorder puts on the wall's canvas; the cover itself is painted on stand-in canvases. */
function drawn(sc: ReturnType<typeof scene>, k: number, dpr = 1): Draw[] {
  const blank = new Proxy({} as Record<string, unknown>, {
    get: (t, name: string) => name in t ? t[name]
      : name === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {},
    set: (t, name: string, v) => { t[name] = v; return true },
  })
  Object.assign(globalThis, { document: { createElement: () => { const c = { width: 1, height: 1, getContext: () => { blank.canvas = c; return blank } }; return c } } })
  const out: Draw[] = []
  const ctx = { imageSmoothingEnabled: true, drawImage: (_i: unknown, ...a: number[]) => { const [sx, sy, sw, sh, x, y, w, h] = a as [number, number, number, number, number, number, number, number]; out.push({ sx, sy, sw, sh, x, y, w, h }) } }
  drawBorder(ctx as unknown as CanvasRenderingContext2D, sc, { k, dpr })
  assert.equal(ctx.imageSmoothingEnabled, true, 'smoothing is put back')
  return out
}

test('the border is as thick as the folios next to it', () => {
  for (const [w, h, dpr, phone] of [[1600, 900, 1, false], [1366, 640, 1, false], [1366, 768, 1.25, false], [390, 844, 3, true]] as const) {
    assert.equal(borderPx(w, h, dpr), panelLayout(w, h, dpr, phone).k)
  }
})

test('the cover is cut only where its stitching repeats', () => {
  const g = borderGeo()
  assert.equal(g.PX1 - g.PX0 + 1, BORDER.art - 2 * BORDER.side)
  assert.equal(g.PY1 - g.PY0 + 1, BORDER.art - BORDER.top - BORDER.bottom)
  for (const at of [BORDER.art, BORDER.corner, BORDER.tile.x, BORDER.tile.y, BORDER.tile.length]) assert.equal(at % BORDER.stitch, 0)
  for (const from of [BORDER.tile.x, BORDER.tile.y]) assert.ok(from >= BORDER.corner && from + BORDER.tile.length <= BORDER.art - BORDER.corner)
})

test('a side is covered from corner to corner, with no gap and whole stitches', () => {
  for (const [a, b, k] of [[100, 533, 4], [100.5, 1903.25, 3], [0, 7, 4]] as const) {
    const s = sideStretches(a, b, k, 140, 1e6)
    near(s[0]!.at, a)
    for (let i = 1; i < s.length; i++) near(s[i]!.at, s[i - 1]!.at + s[i - 1]!.size)
    near(s.at(-1)!.at + s.at(-1)!.size, b)
    const plain = s.filter((q) => q.length === 1)
    assert.ok(plain.length <= 1 && plain.every((q) => q.size < BORDER.stitch * k), 'less than a stitch of plain leather')
    for (const q of s) if (q.length > 1) { assert.equal(q.length % BORDER.stitch, 0); near(q.size, q.length * k) }
  }
})

test('up close a side is a hundred thousand px long: only what shows is drawn', () => {
  const s = sideStretches(-50000, 70000, 4, 140, 1600)
  assert.ok(s.length <= 1600 / (BORDER.tile.length * 4) + 2)
  assert.ok(s[0]!.at <= 0 && s.at(-1)!.at + s.at(-1)!.size >= 1600)
})

test('the border lies outside the wall and covers no cell', () => {
  const sc = scene({ s: 0.6 })
  const k = 4
  const all = drawn(sc, k)
  const x0 = Math.round(sc.sx(0)), y0 = Math.round(sc.sy(0)), x1 = Math.round(sc.sx(0) + sc.W), y1 = Math.round(sc.sy(0) + sc.W)
  near(Math.min(...all.map((d) => d.x)), x0 - BORDER.side * k)
  near(Math.min(...all.map((d) => d.y)), y0 - BORDER.top * k)
  near(Math.max(...all.map((d) => d.x + d.w)), x1 + BORDER.side * k)
  near(Math.max(...all.map((d) => d.y + d.h)), y1 + BORDER.bottom * k)
  const corners = all.filter((d) => d.sw === BORDER.corner && d.sh === BORDER.corner)
  assert.equal(corners.length, 4, 'the corners are empty where the wall is')
  for (const d of all) {
    if (corners.includes(d)) continue
    assert.ok(d.x + d.w <= x0 + 1e-6 || d.x >= x1 - 1e-6 || d.y + d.h <= y0 + 1e-6 || d.y >= y1 - 1e-6)
  }
})

test('with the edge off screen nothing is drawn', () => {
  assert.equal(drawn(scene({ s: 40 }), 4).length, 0)
  assert.ok(drawn(scene({ s: 40, cx: 0, cy: 500 }), 4).length > 0)
})
