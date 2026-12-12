import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatReport, SCENES, stats, type BenchReport } from '../app/canvas/bench.ts'
import { WALL_SIZE } from '../app/shared/wall.ts'

test('stats sums up frame times', () => {
  assert.deepEqual(stats([]), { frames: 0, fps: 0, avg: 0, p50: 0, p95: 0, max: 0, slow: 0 })
  const s = stats([...Array(90).fill(16.7), ...Array(10).fill(50)])
  assert.equal(s.frames, 100)
  assert.equal(s.p50, 16.7)
  assert.equal(s.p95, 50)
  assert.equal(s.max, 50)
  assert.equal(s.slow, 0.1)
  assert.equal(s.avg, 20.03)
  assert.equal(s.fps, 49.9)
})

test('stats does not reorder its input', () => {
  const ms = [30, 10, 20]
  stats(ms)
  assert.deepEqual(ms, [30, 10, 20])
})

test('the camera script stays on the wall', () => {
  for (const scene of SCENES) {
    for (const t of [0, 0.25, 0.5, 0.75, 0.999]) {
      const v = scene.at(t, 1280, 720)
      assert.ok(v.cx > 0 && v.cx < WALL_SIZE && v.cy > 0 && v.cy < WALL_SIZE, `${scene.name} at ${t}`)
      assert.ok(v.s >= 0.6 && v.s <= 240, `${scene.name} at ${t}: ${v.s} px`)
    }
  }
  // The whole wall fits the screen.
  assert.ok(SCENES[0]!.at(0, 1280, 720).s * WALL_SIZE <= 720)
})

test('the report reads as a table', () => {
  const st = stats([16, 17, 18])
  const r: BenchReport = {
    when: '2026-12-12 10:00', url: '/?demo=200000&bench', frames: 200000, viewport: '1280×720', dpr: 1, effects: true,
    userAgent: 'test', heapMb: 120, load: { framesAt: 900, build: 400, index: 120, firstDrawAt: 1300, blocking: 600 },
    payload: { mb: 40.5, stringify: 300, parse: 500, fromApi: 900, cells: { mb: 9.25, parse: 60, fromCells: 120 } },
    scenes: [{ scene: 'whole wall', frame: st, draw: st, layers: { ground: 1.5, frames: 12.25 } }],
  }
  const text = formatReport(r)
  assert.match(text, /200,000 frames · 1280×720 @1x/)
  assert.match(text, /first draw at 1300 ms/)
  assert.match(text, /40.5 MB/)
  assert.match(text, /as \/wall\/cells: 9.25 MB · parse 60 ms · fromCells 120 ms/)
  assert.match(text, /^whole wall\s+58\.8/m)
  assert.match(text, /^draw by layer\s+ground\s+frames/m)
  assert.match(text, /^whole wall\s+1\.5\s+12\.25$/m)
})
