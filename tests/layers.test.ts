import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boxOf, FAR_FROM, FAR_TO, farOf, LOCKET, makeScene, onScreen } from '../app/canvas/layers/scene.ts'
import { drawVesselsOver, openArea, VESSEL_REACH, VESSELS, VESSEL_OVER_PX } from '../app/canvas/layers/grid.ts'
import { drawFrames, drawFresh, FRESH_MS, type FramesInput } from '../app/canvas/layers/frames.ts'
import { drawHints, drawMarks, drawZones, ringPointNear, ZONE_TINT_FAR, ZONE_TINT_NEAR, zoneTint } from '../app/canvas/layers/overlays.ts'
import { BEAT_PX, BEAT_SHOW, collectRings, drawRingLight, drawRings, drawSplashes, PULSE_MS, PULSE_SPEED, pulseSpent, waveSpent, type Wave } from '../app/canvas/layers/waves.ts'
import { bloodSpent, drawBlood, drawDrops, drawHeart, drawLocket, dropSpent, heartOnScreen } from '../app/canvas/layers/heart.ts'
import { COMMUNITY_PICK_PX, drawCommunities, drawPatches, PATCH_FROM, PATCH_TO, patchAlpha, pictureBox, type Patch, type PatchInput } from '../app/canvas/layers/communities.ts'
import { drawCeremony } from '../app/canvas/layers/ceremony.ts'
import { prune } from '../app/canvas/layers/scene.ts'
import { BLOOD, PEWTER_RIM } from '../app/canvas/art.ts'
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
  frames: [], mine: null, spot: null, selectedId: null, rings: [], hidden: null, photo: () => null, fresh: new Map(), now: 1000, ...over,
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

test('frames: one drawn elsewhere for now is left out; the filter fades the rest', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const a = frame(), b = frame({ x: 501 })
  const r = recorder()
  drawFrames(r.ctx, sc, input({ frames: [a, b], hidden: (id) => id === a.id }))
  assert.equal(r.count('fillRect'), 1)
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

test('frames: the selected one wears a pewter rim over its neighbours, with no glow', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const a = frame(), b = frame({ x: 501 })
  const r = recorder()
  drawFrames(r.ctx, sc, input({ frames: [a, b], selectedId: a.id }))
  const fills = r.sets.filter((x) => x.name === 'fillStyle').map((x) => x.value)
  assert.deepEqual(fills.slice(-2), [PEWTER_RIM.light, PEWTER_RIM.dark], 'drawn last, after its neighbour')
  assert.equal(r.count('strokeRect'), 2, 'a dark line either side')
  assert.ok(!r.sets.some((x) => x.name === 'shadowBlur'), 'no glow')
  const none = recorder()
  drawFrames(none.ctx, sc, input({ frames: [a, b] }))
  assert.equal(none.count('strokeRect'), 0)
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
  assert.equal(lit.count('strokeRect'), 0, 'the lit zone itself: drawZones')
})

test('marks: the free cell whose card is open has the selected frame\'s pewter rim, not the ghost', () => {
  const sc = makeScene(cam({ s: 10 }), WHOLE, 0, false)
  const r = recorder()
  drawMarks(r.ctx, sc, { highlightZone: null, closed: [], tip: null, cx: 0, cy: 0, ghost: null, picked: { x: 500, y: 500 } })
  const fills = r.sets.filter((x) => x.name === 'fillStyle').map((x) => x.value)
  assert.deepEqual(fills, [PEWTER_RIM.light, PEWTER_RIM.dark])
  assert.equal(r.count('strokeRect'), 2, 'a dark line either side')
  assert.equal(r.count('fillRect'), 0, 'no yellow ghost')
  assert.ok(!r.sets.some((x) => x.name === 'shadowBlur'), 'no glow')
  const none = recorder()
  drawMarks(none.ctx, sc, { highlightZone: null, closed: [], tip: null, cx: 0, cy: 0, ghost: null, picked: null })
  assert.equal(none.count('strokeRect'), 0)
})

// The heart and the drop are drawn once into small canvases: a stand-in document gives them recording ones.
;(globalThis as { document?: unknown }).document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
}
const atHeart = (s = 10) => makeScene(cam({ cx: HEART.cx, cy: HEART.cy, s }), WHOLE, 0, false)
const wave = (over: Partial<Wave> = {}): Wave => ({ at: 0, speed: 100, max: 500, a: 0.8, w: 10, rgb: '1, 2, 3', ...over })

test('rings: the beat while it shows, waves from the heart or a frame, pulses', () => {
  const sc = atHeart()
  assert.equal(collectRings(sc, { dt: 0.5, waves: [], pulses: [], now: 0 }).length, 1)
  assert.equal(collectRings(sc, { dt: BEAT_SHOW, waves: [], pulses: [], now: 0 }).length, 0, 'the beat is over')
  const far = makeScene(cam({ cx: 10, cy: 10, s: 10 }), WHOLE, 0, false)
  assert.equal(collectRings(far, { dt: 0.5, waves: [], pulses: [], now: 0 }).length, 0, 'no beat ring far from the heart')
  const [fromHeart, fromFrame] = collectRings(sc, { dt: 9, now: 1000, pulses: [], waves: [wave({ x: 400, y: 410 }), wave()] })
  assert.deepEqual([fromHeart!.x, fromHeart!.y, fromHeart!.r], [sc.hcx, sc.hcy, 100], 'waves run newest first')
  assert.deepEqual([fromFrame!.x, fromFrame!.y], [sc.sx(400), sc.sy(410)])
  assert.equal(collectRings(sc, { dt: 9, now: 1000, pulses: [], waves: [wave({ at: 2000 }), wave({ speed: 1000 })] }).length, 0, 'not started, run out')
  const pulse = { x: HEART.cx, y: HEART.cy, at: 0 }
  const [r] = collectRings(sc, { dt: 9, now: 500, waves: [], pulses: [pulse] })
  assert.equal(r!.r, 5 + 0.5 * PULSE_SPEED)
  assert.equal(r!.w, 4)
})

test('spent waves and pulses go; ones not started stay', () => {
  assert.equal(waveSpent(wave(), 5000), false)
  assert.equal(waveSpent(wave(), 5001), true)
  const sc = atHeart()
  const pulse = { x: HEART.cx, y: HEART.cy, at: 1000 }
  assert.equal(pulseSpent(sc, pulse, 0), false)
  assert.equal(pulseSpent(sc, pulse, 1000 + PULSE_MS - 100), false)
  assert.equal(pulseSpent(sc, pulse, 1000 + PULSE_MS), true)
  // With the wall's edge in reach (1000 px off) a pulse runs on until it breaks on it.
  const wall = makeScene(cam({ cx: 100, cy: 501, s: 10 }), WHOLE, 0, false)
  const late = 2500 // r = 805 px
  assert.equal(pulseSpent(wall, { x: 100, y: 501, at: 0 }, late), false)
  assert.equal(pulseSpent(wall, { x: 501, y: 501, at: 0 }, late), true, 'no edge in reach')
  const list = [1, 2, 3, 4, 5]
  prune(list, (n) => n % 2 === 0)
  assert.deepEqual(list, [1, 3, 5])
})

test('rings are drawn clipped to the open part; they splash on its edge', () => {
  const sc = makeScene(cam({ cx: HEART.cx, cy: HEART.cy, s: 10 }), { min: 451, max: 550 }, 0, false)
  const none = recorder()
  drawRings(none.ctx, sc, [])
  drawSplashes(none.ctx, sc, [])
  assert.equal(none.calls.length, 0)
  const inside = { x: sc.hcx, y: sc.hcy, r: 50, a: 0.5, rgb: '1, 2, 3', w: 2 }
  const r = recorder()
  drawRings(r.ctx, sc, [inside, inside])
  assert.deepEqual([r.count('clip'), r.count('arc'), r.count('stroke')], [1, 2, 2])
  const calm = recorder()
  drawSplashes(calm.ctx, sc, [inside])
  assert.equal(calm.count('stroke'), 0, 'a ring that has not reached the edge')
  const toEdge = sc.hcx - sc.ox
  const hit = recorder()
  drawSplashes(hit.ctx, sc, [{ ...inside, r: toEdge + 20 }])
  assert.ok(hit.count('stroke') >= 2, 'the edge flares where the ring meets it')
  assert.equal(hit.count('fill'), hit.count('stroke') * 4, 'four bits of spray at each')
})

test('the heart: on screen, glow by the effects switch, locket', () => {
  assert.equal(heartOnScreen(atHeart()), true)
  assert.equal(heartOnScreen(makeScene(cam({ cx: 10, cy: 10, s: 10 }), WHOLE, 0, false)), false)
  const lit = recorder()
  drawHeart(lit.ctx, atHeart(), { beat: 1, stir: 0, pump: 0 })
  assert.ok(lit.sets.some((x) => x.name === 'shadowColor'))
  assert.equal(lit.count('drawImage'), 3, 'glow, drawing, the beat lighting it')
  const calm = recorder()
  drawHeart(calm.ctx, makeScene(cam({ cx: HEART.cx, cy: HEART.cy, s: 10 }), WHOLE, 0, true), { beat: 0, stir: 0, pump: 0 })
  assert.ok(!calm.sets.some((x) => x.name === 'shadowColor'), 'effects off: no glow')
  assert.ok(calm.sets.some((x) => x.name === 'globalAlpha' && x.value === 0.14))
  assert.equal(calm.count('drawImage'), 2)
  const owner = frame({ x: HEART.x, y: HEART.y, size: HEART.size, photoUrl: 'p.jpg' })
  const withPhoto = recorder()
  drawLocket(withPhoto.ctx, atHeart(), owner, true, () => ({}) as CanvasImageSource)
  assert.equal(withPhoto.count('drawImage'), 1)
  assert.ok(withPhoto.sets.some((x) => x.name === 'fillStyle' && x.value === PEWTER_RIM.light), 'selected: a pewter rim')
  assert.equal(withPhoto.count('strokeRect'), 2, 'selected: a dark line either side of it')
  const initials = recorder()
  drawLocket(initials.ctx, atHeart(40), { ...owner, photoUrl: null }, false, () => null)
  assert.deepEqual(initials.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]), ['A'])
  assert.equal(initials.count('strokeRect'), 0)
})

test('blood runs down the vessels until it is spent', () => {
  const sc = atHeart(4)
  const bl = { at: 0, speed: 20, power: 1 }
  assert.equal(bloodSpent(sc, { ...bl, at: 5000 }, 0), false, 'not sent yet')
  assert.equal(bloodSpent(sc, bl, 1000), false)
  assert.equal(bloodSpent(sc, bl, 1e6), true)
  const early = recorder()
  drawBlood(early.ctx, sc, [{ ...bl, at: 5000 }], 0)
  assert.equal(early.count('stroke'), 0)
  const r = recorder()
  drawBlood(r.ctx, sc, [bl], 1500)
  assert.ok(r.count('stroke') > 0)
  assert.equal(r.count('stroke') % BLOOD.length, 0, 'every vessel in steps, tail to head')
})

test('drops fly until they fade; not thrown yet, not drawn', () => {
  const d = { at: 1000, vx: 1, vy: 0, life: 500, size: 3, color: '#f00' }
  assert.equal(dropSpent(d, 1500), false)
  assert.equal(dropSpent(d, 1501), true)
  const r = recorder()
  drawDrops(r.ctx, atHeart(), [d, { ...d, at: 9000 }], 1200)
  assert.equal(r.count('fillRect'), 1)
  const none = recorder()
  drawDrops(none.ctx, atHeart(), [], 0)
  assert.equal(none.calls.length, 0)
})

/** An L of three cells at (500, 470), its picture loaded or not. */
const patch = (id: number, over: Partial<Patch> = {}): Patch => ({
  id, loops: [[500, 470, 502, 470, 502, 471, 501, 471, 501, 472, 500, 472]], box: { x0: 500, y0: 470, x1: 501, y1: 471 },
  photoUrl: 'c.jpg', color: '#123456', ink: '#fff', initials: 'A', ...over,
})
const PIC = {} as CanvasImageSource
const patches = (over: Partial<PatchInput> = {}): PatchInput => ({ communities: [patch(1), patch(2)], photo: () => PIC, raised: () => 0, shown: () => 1, ...over })
const over = (s: number, at = { cx: 500, cy: 470 }) => makeScene(cam({ ...at, s }), WHOLE, 0, false)

test('communities: far out each is one picture, close up the frames are themselves', () => {
  assert.equal(patchAlpha(PATCH_FROM), 0)
  assert.equal(patchAlpha(PATCH_TO), 1)
  assert.ok(COMMUNITY_PICK_PX < PATCH_FROM, 'what a tap picks can be seen')
  const run = (s: number, input = patches()) => {
    const r = recorder()
    drawPatches(r.ctx, over(s), input)
    return r
  }
  assert.equal(run(PATCH_FROM).calls.length, 0)
  const far = run(PATCH_TO)
  assert.equal(far.count('drawImage'), 2)
  assert.equal(far.count('clip'), 2, 'cut to the outline')
  // The picture fills a whole square, though the patch is an L.
  const [, x, y, w, h] = far.calls.find((c) => c.name === 'drawImage')!.args as [unknown, number, number, number, number]
  const sc = over(PATCH_TO)
  assert.deepEqual([x, y, w, h], [sc.sx(500), sc.sy(470), 2 * PATCH_TO, 2 * PATCH_TO])
  // Longer than tall: still a square, round its middle.
  assert.deepEqual(pictureBox({ loops: [], box: { x0: 10, y0: 20, x1: 15, y1: 21 } }), { x: 10, y: 18, side: 6 })
  // Not loaded yet: its colour; no picture at all: the head's initials, once they can be read.
  assert.equal(run(PATCH_TO, patches({ photo: () => null })).count('drawImage'), 0)
  const plain = [patch(1, { photoUrl: null, loops: [[500, 470, 506, 470, 506, 476, 500, 476]], box: { x0: 500, y0: 470, x1: 505, y1: 475 } })]
  assert.equal(run(PATCH_TO, patches({ communities: plain })).count('fillText'), 1)
  assert.equal(run(2, patches({ communities: plain })).count('fillText'), 0)
  // The union's finale holds a picture back; a raised one is drawn over the vessels instead; off screen nothing is.
  assert.equal(run(PATCH_TO, patches({ shown: (id) => (id === 1 ? 0 : 1) })).count('drawImage'), 1)
  assert.equal(run(PATCH_TO, patches({ raised: (id) => (id === 1 ? 0.4 : 0) })).count('drawImage'), 1)
  const off = recorder()
  drawPatches(off.ctx, over(2, { cx: 100, cy: 100 }), patches())
  assert.equal(off.count('drawImage'), 0)
})

test('communities: the raised one is a slab over the wall, the lit one stands out close up', () => {
  const run = (s: number, lit: number | null, spot: number | null = null, raised: PatchInput['raised'] = () => 0) => {
    const r = recorder()
    drawCommunities(r.ctx, over(s), patches({ raised }), lit, spot)
    return r
  }
  assert.equal(run(4, null).calls.length, 0, 'far out with nothing raised')
  const up = run(4, null, null, (id) => (id === 2 ? 1 : 0))
  assert.equal(up.count('drawImage'), 1)
  const y = up.calls.find((c) => c.name === 'drawImage')!.args[2] as number
  assert.ok(y < over(4).sy(470), 'off the wall')
  assert.ok(up.sets.some((v) => v.name === 'fillStyle' && v.value === PEWTER_RIM.light), 'a pewter rim')
  assert.ok(!up.sets.some((v) => v.name === 'shadowBlur'), 'and no glow')
  // Close up: the lit one stands out in pewter, its frames as they are, no glow.
  const near = run(30, 2, null, () => 1)
  assert.ok(near.sets.some((v) => v.name === 'fillStyle' && v.value === PEWTER_RIM.light), 'the same pewter rim')
  assert.ok(!near.sets.some((v) => v.name === 'shadowBlur'))
  assert.equal(near.count('clip'), 2, 'its side only outside it, the dark line only inside')
  assert.equal(near.count('drawImage'), 0)
  assert.equal(run(30, null).calls.length, 0)
  // The one picked in the panel: yellow, near and far.
  for (const s of [3, 30]) assert.equal(run(s, null, 1).count('stroke'), 1)
})

test('ceremony: a gold rim and rings round the frame just bought', () => {
  const f = frame()
  const sc = makeScene(cam({ cx: 500, cy: 470, s: 10 }), WHOLE, 0, false)
  const run = (over: Partial<Parameters<typeof drawCeremony>[2]>) => {
    const r = recorder()
    drawCeremony(r.ctx, sc, { frames: [frame(), f], ceremony: { id: f.id, at: 0 }, spot: null, still: false, now: 1000, ...over })
    return [r.count('arc'), r.count('stroke')]
  }
  assert.deepEqual(run({}), [1, 2], 'the first ring, then the rim')
  assert.deepEqual(run({ still: true }), [0, 1], 'nothing moves: the rim stays')
  assert.deepEqual(run({ spot: { ids: new Set() } }), [0, 0], 'a filter\'s rims are the only ones')
  assert.deepEqual(run({ ceremony: null }), [0, 0])
})

test('far out: the scene says how far, 0 close up and 1 from 4 px cells down', () => {
  assert.equal(farOf(12), 0)
  assert.equal(farOf(FAR_FROM), 0)
  assert.equal(farOf(6), 0.5)
  assert.equal(farOf(FAR_TO), 1)
  assert.equal(farOf(1), 1)
  assert.equal(atHeart(2).far, 1)
  assert.equal(atHeart(10).far, 0)
})

test('far out the vessels go over the frames, thicker; close up they do not', () => {
  const near = recorder()
  drawVesselsOver(near.ctx, atHeart(10))
  assert.equal(near.calls.length, 0)
  const far = recorder()
  drawVesselsOver(far.ctx, atHeart(2))
  assert.ok(far.count('stroke') > 0)
  assert.ok(far.sets.some((x) => x.name === 'globalCompositeOperation' && x.value === 'lighter'), 'a glow with the effects on')
  const widths = far.sets.filter((x) => x.name === 'lineWidth').map((x) => x.value as number)
  assert.ok(Math.max(...widths) >= VESSEL_OVER_PX, 'main vessels VESSEL_OVER_PX thick')
  const calm = recorder()
  drawVesselsOver(calm.ctx, makeScene(cam({ cx: HEART.cx, cy: HEART.cy, s: 2 }), WHOLE, 0, true))
  assert.ok(!calm.sets.some((x) => x.name === 'globalCompositeOperation' && x.value === 'lighter'), 'no glow with the effects off')
  assert.ok(calm.count('stroke') > 0)
})

test('far out the beat runs to the fence and lights the frames as a band', () => {
  const open = { min: 351, max: 650 }
  const sceneAt = (s: number) => makeScene(cam({ cx: HEART.cx, cy: HEART.cy, s, width: 1600, height: 1200 }), open, 0, false)
  const ringAt = (s: number) => collectRings(sceneAt(s), { dt: BEAT_SHOW * 0.5, waves: [], pulses: [], now: 0 })[0]!
  assert.equal(ringAt(10).r, BEAT_PX * 0.5, 'close up as before')
  const far = sceneAt(4)
  assert.equal(ringAt(4).r, far.ow * 0.6 * 0.5, 'far out: on to the fence')
  const none = recorder()
  drawRingLight(none.ctx, sceneAt(10), [ringAt(10)])
  assert.equal(none.calls.length, 0, 'close up the rims show the rings')
  const r = recorder()
  drawRingLight(r.ctx, far, [ringAt(4), { ...ringAt(4), a: 0 }])
  assert.equal(r.count('fillRect'), 1, 'one band; a spent ring draws nothing')
})
