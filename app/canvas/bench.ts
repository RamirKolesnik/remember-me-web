// The load test: `/?demo=200000&bench` builds a crowded demo wall
// (app/shared/demo.ts), then flies a fixed camera script over it and times
// every frame. The numbers end up in an overlay, in the console
// (console.table) and in `window.__rmBench`, so the same run can be compared
// before and after a change. Measure a production build (`nuxt generate`),
// not `nuxt dev`, always on the same machine and window size.

import type { WallFrame } from '../composables/useWall.ts'
import type { ApiFrame, CellsAnswer } from '../shared/api.ts'
import { fromApi, fromCells } from '../shared/frames.ts'
import { HEART, WALL_SIZE, zoneOfCell } from '../shared/wall.ts'

/** What the camera shows: the cell at the center of the screen and a cell's size in CSS px. */
export interface View { cx: number; cy: number; s: number }

export interface Scene {
  name: string
  /** How long it is measured, after a short warm-up. */
  ms: number
  /** The view at t (0..1 through the scene) on a w × h px screen. */
  at: (t: number, w: number, h: number) => View
}

const MID = WALL_SIZE / 2

/** The camera script. Fixed cell sizes, so runs on the same screen compare. */
export const SCENES: readonly Scene[] = [
  { name: 'whole wall', ms: 4000, at: (_t, w, h) => ({ cx: MID, cy: MID, s: Math.min(w, h) / WALL_SIZE }) },
  { name: 'far, 2.5 px', ms: 4000, at: () => ({ cx: HEART.cx, cy: HEART.cy, s: 2.5 }) },
  { name: 'edge, 8 px', ms: 4000, at: () => ({ cx: MID + 230, cy: MID, s: 8 }) },
  { name: 'heart, 32 px', ms: 4000, at: () => ({ cx: HEART.cx, cy: HEART.cy, s: 32 }) },
  {
    // Out to 1.2 px and in to 40 px and back, circling the heart.
    name: 'pan + zoom', ms: 8000, at: (t) => {
      const a = t * Math.PI * 2
      return { cx: HEART.cx + Math.sin(a) * 150, cy: HEART.cy + (1 - Math.cos(a)) * 90, s: 1.2 * (40 / 1.2) ** ((1 - Math.cos(a)) / 2) }
    },
  },
]

/** Untimed frames before each scene: photos load, caches warm up. */
export const WARMUP_MS = 600

export interface Stats {
  frames: number
  /** Frames per second over the scene. */
  fps: number
  avg: number
  p50: number
  p95: number
  max: number
  /** Share of frames slower than 33 ms (below 30 fps), 0..1. */
  slow: number
}

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d

/** Sums up a list of durations in ms (frame intervals or draw times). */
export function stats(ms: readonly number[]): Stats {
  if (!ms.length) return { frames: 0, fps: 0, avg: 0, p50: 0, p95: 0, max: 0, slow: 0 }
  const sorted = [...ms].sort((a, b) => a - b)
  const total = sorted.reduce((s, v) => s + v, 0)
  const pick = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!
  return {
    frames: ms.length,
    fps: round(total > 0 ? (ms.length * 1000) / total : 0),
    avg: round(total / ms.length, 2),
    p50: round(pick(0.5), 2),
    p95: round(pick(0.95), 2),
    max: round(sorted[sorted.length - 1]!, 2),
    slow: round(sorted.filter((v) => v > 33.4).length / ms.length, 3),
  }
}

/** The wall's side of the test: WallCanvas draws a given view and says how long it took. */
export interface BenchHooks {
  viewport: () => { w: number; h: number }
  /** Draws this view now and returns the time draw() took, in ms; null gives the view back. */
  render: (v: View | null) => number
}

export interface SceneResult {
  scene: string
  /** Time between frames, as the screen saw it (capped by the display's refresh rate). */
  frame: Stats
  /** Time inside draw() alone: the JS cost of a frame, not capped. */
  draw: Stats
  /** draw() by layer (see lap): average ms per frame. */
  layers: Record<string, number>
}

export interface LoadResult {
  /** From the page's start to the wall's frames in hand (demo: built; API: fetched). */
  framesAt: number | null
  /** Building (demo) or fetching and mapping (API) the frames. */
  build: number | null
  /** The occupancy index. */
  index: number | null
  /** From the page's start to the first wall drawn with its frames. */
  firstDrawAt: number | null
  /** Main-thread time blocked over 50 ms per task, up to the first draw. */
  blocking: number | null
}

export interface PayloadResult {
  /** The same frames as whole API frames (/wall/frames, how the wall loaded before): size and costs. */
  mb: number
  stringify: number
  parse: number
  fromApi: number
  /** The same frames light, as GET /wall/cells answers. */
  cells: { mb: number; parse: number; fromCells: number }
}

export interface BenchReport {
  when: string
  url: string
  frames: number
  viewport: string
  dpr: number
  effects: boolean
  userAgent: string
  heapMb: number | null
  load: LoadResult
  payload: PayloadResult | null
  scenes: SceneResult[]
}

const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r))

/** Time per layer of the draw() being measured; null outside the test. */
let laps: Record<string, number> | null = null
let lapAt = 0

/**
 * draw() calls this after each group of layers: while the test runs, the time
 * since the previous lap goes to that name. Outside the test it does nothing.
 */
export function lap(name: string) {
  if (!laps) return
  const t = performance.now()
  laps[name] = (laps[name] ?? 0) + t - lapAt
  lapAt = t
}

/** Runs one scene: warm-up, then every frame timed. */
async function runScene(scene: Scene, hooks: BenchHooks): Promise<SceneResult> {
  const frameMs: number[] = []
  const drawMs: number[] = []
  const sum: Record<string, number> = {}
  let start = await nextFrame()
  while (performance.now() - start < WARMUP_MS) {
    const { w, h } = hooks.viewport()
    hooks.render(scene.at(0, w, h))
    await nextFrame()
  }
  start = await nextFrame()
  let prev = start
  for (;;) {
    const t = (prev - start) / scene.ms
    if (t >= 1) break
    const { w, h } = hooks.viewport()
    laps = {}
    lapAt = performance.now()
    drawMs.push(hooks.render(scene.at(t, w, h)))
    for (const [k, v] of Object.entries(laps)) sum[k] = (sum[k] ?? 0) + v
    laps = null
    const now = await nextFrame()
    frameMs.push(now - prev)
    prev = now
  }
  const layers: Record<string, number> = {}
  for (const [k, v] of Object.entries(sum)) layers[k] = round(v / Math.max(1, drawMs.length), 2)
  return { scene: scene.name, frame: stats(frameMs), draw: stats(drawMs), layers }
}

function mark(name: string): number | null {
  const m = performance.getEntriesByName(name, 'mark')
  return m.length ? m[m.length - 1]!.startTime : null
}

const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : round(b - a))

/** Long tasks are only reported to an observer: start one as early as possible. */
let longTasks: { start: number; dur: number }[] | null = null
export function watchLongTasks() {
  if (longTasks || typeof PerformanceObserver === 'undefined') return
  longTasks = []
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longTasks!.push({ start: e.startTime, dur: e.duration })
    }).observe({ type: 'longtask', buffered: true })
  } catch { /* not in this browser */ }
}

function loadResult(): LoadResult {
  const start = mark('rm:wall:start'), fetched = mark('rm:wall:fetched')
  const indexed = mark('rm:wall:indexed'), first = mark('rm:wall:first-draw')
  const blocking = longTasks && first !== null
    ? round(longTasks.filter((t) => t.start < first).reduce((s, t) => s + Math.max(0, t.dur - 50), 0))
    : null
  return { framesAt: fetched === null ? null : round(fetched), build: diff(start, fetched), index: diff(fetched, indexed), firstDrawAt: first === null ? null : round(first), blocking }
}

const PHOTO_BASE = 'https://remember-me-api-dev.onrender.com/photos/'
/** A real photo key is 16 characters: count one that long. */
const photoKey = (id: number) => `${String(id).padStart(8, '0')}1a2b3c4d`

/** The frames as GET /wall/cells would answer them. */
function cellsOf(frames: readonly WallFrame[]): CellsAnswer {
  const base = Date.parse('2026-11-01T00:00:00Z') / 1000
  const a: CellsAnswer = {
    photoBase: PHOTO_BASE, id: [], number: [], x: [], y: [], size: [], name: [], photo: [], country: [], gift: [], community: [],
    communities: [], paidBase: base, paid: [],
  }
  frames.forEach((f, i) => {
    a.id.push(f.id); a.number.push(f.number ?? 0); a.x.push(f.x); a.y.push(f.y); a.size.push(f.size)
    a.name.push(f.gift === 'wrapped' ? '' : f.name); a.photo.push(f.photoUrl ? photoKey(f.id) : '')
    a.country.push(f.country ?? ''); a.gift.push(f.gift === 'wrapped' ? 1 : f.gift === 'unwrapped' ? 2 : 0)
    a.community.push(f.community ?? 0)
    // A month of sales, a frame every few seconds.
    a.paid.push((i * 13) % 2_600_000)
  })
  return a
}

/** What loading these frames from the API would cost: JSON size, encode, decode and mapping. */
function payloadResult(frames: readonly WallFrame[]): PayloadResult {
  const api: ApiFrame[] = frames.map((f) => ({
    id: f.id, number: f.number, x: f.x, y: f.y, size: f.size, zone: zoneOfCell(f.x, f.y).id, name: f.name, note: f.note,
    // A real photo is a URL to the API's storage: count one that long.
    photoUrl: f.photoUrl ? PHOTO_BASE + photoKey(f.id) : null,
    country: f.country, placedAt: '2026-11-04T18:22:31.000Z', gift: f.gift, community: f.community,
  }))
  let t = performance.now()
  const json = JSON.stringify({ frames: api })
  const stringify = performance.now() - t
  t = performance.now()
  const back = JSON.parse(json) as { frames: ApiFrame[] }
  const parse = performance.now() - t
  t = performance.now()
  back.frames.map(fromApi)
  const mapped = performance.now() - t
  const light = JSON.stringify(cellsOf(frames))
  t = performance.now()
  const cells = JSON.parse(light) as CellsAnswer
  const cellsParse = performance.now() - t
  t = performance.now()
  fromCells(cells)
  const cellsMapped = performance.now() - t
  return {
    mb: round(new Blob([json]).size / 1048576, 2), stringify: round(stringify), parse: round(parse), fromApi: round(mapped),
    cells: { mb: round(new Blob([light]).size / 1048576, 2), parse: round(cellsParse), fromCells: round(cellsMapped) },
  }
}

function overlay(): HTMLPreElement {
  const el = document.createElement('pre')
  el.setAttribute('style', 'position:fixed;left:8px;top:8px;z-index:99999;margin:0;padding:10px 12px;max-width:calc(100vw - 16px);overflow:auto;'
    + 'background:rgba(7,5,10,.88);color:#e9e4e6;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre;pointer-events:auto;user-select:text')
  document.body.appendChild(el)
  return el
}

const pad = (v: unknown, n: number) => String(v ?? '—').padStart(n)

/** The report as plain text: the overlay shows it, and it pastes into docs as is. */
export function formatReport(r: BenchReport): string {
  const l = r.load
  const lines = [
    `remember.me load test · ${r.when}`,
    `${r.frames.toLocaleString('en-US')} frames · ${r.viewport} @${r.dpr}x · effects ${r.effects ? 'on' : 'off'}${r.heapMb !== null ? ` · heap ${r.heapMb} MB` : ''}`,
    `load: frames at ${pad(l.framesAt, 0)} ms (build ${pad(l.build, 0)}, index ${pad(l.index, 0)}) · first draw at ${pad(l.firstDrawAt, 0)} ms · blocking ${pad(l.blocking, 0)} ms`,
  ]
  if (r.payload) {
    const p = r.payload
    lines.push(`as whole frames: ${p.mb} MB · stringify ${p.stringify} ms · parse ${p.parse} ms · fromApi ${p.fromApi} ms`)
    lines.push(`as /wall/cells: ${p.cells.mb} MB · parse ${p.cells.parse} ms · fromCells ${p.cells.fromCells} ms`)
  }
  lines.push('', `${'scene'.padEnd(14)}${pad('fps', 7)}${pad('frame p50', 11)}${pad('p95', 8)}${pad('max', 8)}${pad('slow', 7)}${pad('draw avg', 10)}${pad('p95', 8)}${pad('max', 8)}`)
  for (const s of r.scenes) {
    lines.push(`${s.scene.padEnd(14)}${pad(s.frame.fps, 7)}${pad(s.frame.p50, 11)}${pad(s.frame.p95, 8)}${pad(s.frame.max, 8)}${pad(`${Math.round(s.frame.slow * 100)}%`, 7)}${pad(s.draw.avg, 10)}${pad(s.draw.p95, 8)}${pad(s.draw.max, 8)}`)
  }
  const names = [...new Set(r.scenes.flatMap((s) => Object.keys(s.layers ?? {})))]
  if (names.length) {
    lines.push('', `${'draw by layer'.padEnd(14)}${names.map((n) => pad(n, Math.max(7, n.length + 2))).join('')}`)
    for (const s of r.scenes) lines.push(`${s.scene.padEnd(14)}${names.map((n) => pad(s.layers?.[n] ?? 0, Math.max(7, n.length + 2))).join('')}`)
  }
  lines.push('', 'ms; slow = frames over 33 ms; draw = time inside draw() only; by layer = average ms per frame')
  return lines.join('\n')
}

declare global {
  interface Window { __rmBench?: BenchReport | 'running' }
}

/** Runs the whole test once the wall is drawn. */
export async function runBench(hooks: BenchHooks, frames: readonly WallFrame[], opts: { effects: boolean }): Promise<BenchReport> {
  window.__rmBench = 'running'
  const el = overlay()
  el.textContent = 'load test: measuring the API payload…'
  await nextFrame()
  const payload = payloadResult(frames)
  const scenes: SceneResult[] = []
  for (const [i, scene] of SCENES.entries()) {
    el.textContent = `load test: ${i + 1}/${SCENES.length} ${scene.name}…`
    scenes.push(await runScene(scene, hooks))
  }
  hooks.render(null)
  const { w, h } = hooks.viewport()
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  const report: BenchReport = {
    when: new Date().toISOString().slice(0, 16).replace('T', ' '),
    url: location.pathname + location.search,
    frames: frames.length,
    viewport: `${Math.round(w)}×${Math.round(h)}`,
    dpr: window.devicePixelRatio || 1,
    effects: opts.effects,
    userAgent: navigator.userAgent,
    heapMb: memory ? round(memory.usedJSHeapSize / 1048576) : null,
    load: loadResult(),
    payload,
    scenes,
  }
  el.textContent = formatReport(report)
  console.table(scenes.map((s) => ({ scene: s.scene, fps: s.frame.fps, 'frame p95': s.frame.p95, slow: s.frame.slow, 'draw avg': s.draw.avg, 'draw p95': s.draw.p95 })))
  console.log(formatReport(report))
  window.__rmBench = report
  return report
}
