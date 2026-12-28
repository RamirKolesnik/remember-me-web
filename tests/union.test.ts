import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCamera, type Camera } from '../app/canvas/camera.ts'
import { createUnion, hopAt, planUnion, UNION_DIM, UNION_T as T, unionAt, unionCues, type UnionDeps, type UnionGroup } from '../app/canvas/union.ts'
import { drawUnion, pictureShown, type UnionInput } from '../app/canvas/layers/union.ts'
import { makeScene } from '../app/canvas/layers/scene.ts'
import { outlineOf } from '../app/shared/perimeter.ts'
import { WALL_SIZE } from '../app/shared/wall.ts'
import type { Drop } from '../app/canvas/layers/heart.ts'
import type { Wave } from '../app/canvas/layers/waves.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

const screen = (over: Partial<Camera> = {}): Camera => ({ ...createCamera(14), width: 1440, height: 900, ...over })
/** Ten cells: the head at (460, 480), a row to its right, one touching it only by a corner. */
const GROUP: UnionGroup = {
  id: 5, name: 'Night Owls',
  cells: [[460, 480], [461, 480], [462, 480], [463, 480], [464, 480], [460, 481], [461, 481], [460, 482], [465, 481], [459, 479]].map(([x, y], i) => ({ id: 100 + i, x: x!, y: y! })),
}
const block = (n: number): UnionGroup => ({ id: 1, name: 'Big', cells: Array.from({ length: n * n }, (_, i) => ({ id: i + 1, x: 300 + (i % n), y: 300 + Math.floor(i / n) })) })

test('plan: the blood runs along every seam once, outward from the head, and reaches everyone', () => {
  const p = planUnion(screen(), GROUP)
  const side = (v: { ax: number; ay: number; bx: number; by: number }) => [`${v.ax},${v.ay}`, `${v.bx},${v.by}`].sort().join(' ')
  const sides = new Set<string>()
  for (const { x, y } of GROUP.cells) {
    for (const [a, b] of [[[x, y], [x + 1, y]], [[x + 1, y], [x + 1, y + 1]], [[x, y + 1], [x + 1, y + 1]], [[x, y], [x, y + 1]]]) sides.add([a!.join(','), b!.join(',')].sort().join(' '))
  }
  assert.equal(p.veins.length, sides.size)
  assert.deepEqual(new Set(p.veins.map(side)), sides)
  for (const v of p.veins) {
    assert.equal(Math.abs(v.ax - v.bx) + Math.abs(v.ay - v.by), 1, 'one cell long')
    assert.ok(v.from >= p.t.blood && v.to > v.from && v.to < p.t.joined)
    // A stretch sets off where another one has already arrived (or from the head).
    if (v.from > p.t.blood) assert.ok(p.veins.some((u) => u !== v && ((u.bx === v.ax && u.by === v.ay) || (u.ax === v.ax && u.ay === v.ay && u.from === p.t.blood)) && u.to <= v.from + 1e-6), side(v))
  }
  const at = new Map(p.cells.map((c) => [c.id, c.at]))
  assert.equal(at.get(100), p.t.blood, 'the head first')
  assert.ok(p.cells.every((c) => c.at >= p.t.blood && c.at < p.t.joined))
  assert.ok(at.get(101)! < at.get(102)! && at.get(102)! < at.get(104)!, 'further is later')
})

test('plan: however big the group, the blood takes no longer than its time', () => {
  for (const g of [GROUP, block(3), block(12), block(40)]) {
    const { t } = planUnion(screen(), g)
    assert.ok(t.joined <= T.blood + T.run + T.step + T.breath, `${g.cells.length}: ${t.joined}`)
    assert.ok(t.beat < t.blood && t.blood < t.joined && t.joined < t.land && t.land < t.hit && t.hit < t.end)
    assert.ok(t.end < 9200)
  }
})

test('plan: the whole group fits the screen, under the name', () => {
  for (const cam of [screen(), screen({ width: 390, height: 760 })]) {
    for (const g of [GROUP, block(3), block(40)]) {
      const p = planUnion(cam, g)
      const xs = g.cells.map((c) => c.x), ys = g.cells.map((c) => c.y)
      const X = (x: number) => (x - p.view.x) * p.view.s + cam.width / 2, Y = (y: number) => (y - p.view.y) * p.view.s + cam.height / 2
      assert.ok(X(Math.min(...xs)) >= 0 && X(Math.max(...xs) + 1) <= cam.width)
      assert.ok(Y(Math.min(...ys)) >= cam.height * 0.2 && Y(Math.max(...ys) + 1) <= cam.height)
      assert.ok(p.seal >= 100 && p.seal <= Math.min(cam.width, cam.height) * 0.4)
    }
  }
})

test('a moment: the view arrives, the wall darkens, one jump, the seal falls, the name comes, all goes', () => {
  const cam = screen()
  const p = planUnion(cam, GROUP), { joined, land, hit, end } = p.t
  const v0 = unionAt(p, 0)
  assert.ok(Math.abs(v0.cx - cam.cx) < 1e-6 && Math.abs(v0.s - cam.s) < 1e-6 && v0.dim === 0)
  const there = unionAt(p, T.move)
  assert.ok(Math.abs(there.cx - p.view.x) < 1e-6 && Math.abs(there.s - p.view.s) < 1e-6)
  assert.equal(there.dim, UNION_DIM)
  assert.equal(unionAt(p, joined - 1).jump, 0)
  assert.ok(unionAt(p, (joined + land) / 2).jump > 0.99)
  assert.equal(unionAt(p, land).jump, 0)
  assert.equal(unionAt(p, hit - T.fall - 1).seal, null)
  assert.ok(unionAt(p, hit - T.fall / 2).seal!.k > 1.5)
  assert.deepEqual([unionAt(p, hit).seal!.k, unionAt(p, hit).seal!.hit], [1, 0])
  assert.equal(unionAt(p, hit).plate, 0)
  assert.equal(unionAt(p, hit + 700).plate, 1)
  const last = unionAt(p, end)
  assert.deepEqual([last.dim, last.blood, last.plate, last.seal!.a], [0, 0, 0, 0])
  // The group's picture far out: away while the blood runs, back at the end.
  assert.equal(pictureShown(p, joined), 0)
  assert.equal(pictureShown(p, end), 1)
})

test('a cell hops once, and a little once more', () => {
  assert.equal(hopAt(0), 0)
  assert.ok(hopAt(T.hop / 2) > 0.99)
  assert.ok(hopAt(T.hop * 1.25) > 0.2 && hopAt(T.hop * 1.25) < 0.25)
  assert.equal(hopAt(T.hop * 1.5), 0)
})

test('cues: in order, a few drips however many cells', () => {
  for (const g of [GROUP, block(20)]) {
    const cues = unionCues(planUnion(screen(), g))
    assert.deepEqual(cues.map(([t]) => t), cues.map(([t]) => t).sort((a, b) => a - b))
    assert.ok(cues.filter(([, c]) => c === 'drip').length <= 10)
    for (const c of ['move', 'beat', 'joined', 'land', 'fall', 'hit', 'joy']) assert.equal(cues.filter(([, k]) => k === c).length, 1, c)
  }
})

function rig(over: Partial<UnionDeps> = {}) {
  const log: string[] = []
  let t = 0
  const heart = {
    lastBeat: 0, waves: [] as Wave[], drops: [] as Drop[],
    thump: (l: number) => { log.push(`thump ${l}`) }, finaleSound: (k: string) => { log.push(k) }, deedSound: (k: string) => { log.push(k) }, fanfare: () => { log.push('fanfare') },
  }
  const cam = screen()
  const union = createUnion({ cam, heart, still: () => false, reduced: () => false, redraw: () => {}, listen: (on) => { log.push(on ? 'on' : 'off') }, now: () => t, ...over })
  return { cam, heart, log, union, to: (ms: number) => { t = ms; union.step(ms) } }
}

test('played to its end: the sounds in turn, the view on the group, and it says so', async () => {
  const r = rig()
  const done = r.union.play(GROUP)
  const { t, view } = r.union.plan!
  assert.ok(r.union.active)
  for (let ms = 0; ms <= t.end + 20; ms += 16) r.to(ms)
  assert.equal(await done, true)
  assert.equal(r.union.active, false)
  assert.equal(r.union.look, null)
  assert.deepEqual([r.cam.cx, r.cam.cy, r.cam.s], [view.x, view.y, view.s])
  assert.deepEqual(r.log.filter((l) => l !== 'drip'), ['on', 'tilt', 'thump 1', 'thump 1.4', 'slam', 'whistle', 'stamp', 'fanfare', 'off'])
  assert.ok(r.heart.waves.length > 0 && r.heart.drops.length > 0)
})

test('effects off: the same without waves and wax; less motion: straight to the group', async () => {
  const calm = rig({ still: () => true })
  const done = calm.union.play(GROUP)
  const end = calm.union.plan!.t.end
  for (let ms = 0; ms <= end + 20; ms += 16) calm.to(ms)
  assert.equal(await done, true)
  assert.equal(calm.heart.waves.length + calm.heart.drops.length, 0)
  const still = rig({ reduced: () => true })
  assert.equal(await still.union.play(GROUP), true)
  assert.equal(still.union.active, false)
  assert.deepEqual(still.log, ['fanfare'])
  assert.ok(Math.abs(still.cam.cx - 462.5) < 2)
})

test('a press skips it to its end, not right at its start; something else replaces it', async () => {
  const r = rig()
  const done = r.union.play(GROUP)
  r.to(100)
  r.union.onPress()
  assert.ok(r.union.active)
  r.to(400)
  r.union.onPress()
  assert.equal(await done, true)
  assert.ok(r.log.includes('fanfare'))
  const cut = rig()
  const gone = cut.union.play(GROUP)
  cut.to(400)
  cut.union.skip(false)
  assert.equal(await gone, false)
  assert.ok(!cut.log.includes('fanfare'))
})

test('drawn: the dark round the group, the blood, the hops, everyone in the air', () => {
  const p = planUnion(screen(), GROUP)
  const frames = new Map(GROUP.cells.map((c) => [c.id, { ...c, number: c.id, size: 1, name: 'Ann', note: '', color: '#123456', ink: '#fff', initials: 'A', placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null, community: 5 } as WallFrame]))
  const draw = (t: number, still = false) => {
    const calls: { name: string; args: unknown[] }[] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(o, name: string) {
        if (name in o) return o[name]
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return () => ({ addColorStop() {} })
        if (name === 'measureText') return (s: string) => ({ width: s.length * 7 })
        return (...args: unknown[]) => { calls.push({ name, args }) }
      },
      set(o, name: string, v) { o[name] = v; return true },
    }) as unknown as CanvasRenderingContext2D
    const look = unionAt(p, t)
    const sc = makeScene({ ...screen(), cx: look.cx, cy: look.cy, s: look.s }, { min: 0, max: WALL_SIZE - 1 }, 0, false)
    const input: UnionInput = { plan: p, look, loops: outlineOf(GROUP.cells)!.loops, frame: (id) => frames.get(id) ?? null, photo: () => null, still }
    drawUnion(ctx, sc, input)
    return calls
  }
  const count = (calls: { name: string }[], name: string) => calls.filter((c) => c.name === name).length
  assert.equal(count(draw(0), 'fill') + count(draw(0), 'fillRect'), 0, 'nothing yet')
  const waiting = draw(T.beat)
  assert.equal(count(waiting, 'fill'), 1, 'the dark')
  assert.equal(count(waiting, 'fillRect'), GROUP.cells.length, 'the frames wait')
  assert.ok(count(draw((p.t.blood + p.t.joined) / 2), 'fillRect') > count(waiting, 'fillRect'), 'the blood')
  const up = draw((p.t.joined + p.t.land) / 2)
  assert.ok(count(up, 'fill') > 4, 'the slab')
})
