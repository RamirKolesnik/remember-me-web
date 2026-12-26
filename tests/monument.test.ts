import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEART } from '../app/shared/wall.ts'
import { createCamera, type Camera } from '../app/canvas/camera.ts'
import { endScale } from '../app/canvas/flight.ts'
import { makeScene, LOCKET } from '../app/canvas/layers/scene.ts'
import {
  ANCHOR_Y, CUES, HINGE, MONUMENT_T as T, ORIGIN_Y, RIPPLE_MAX, createMonument, liftOf, monumentAt, planMonument, screenYOf,
  type MonumentDeps, type MonumentPlan,
} from '../app/canvas/monument.ts'
import { drawMonument, drawMonumentHud, drawMonumentPlate, drawTileFace, type MonumentInput } from '../app/canvas/layers/monument.ts'
import type { Wave } from '../app/canvas/layers/waves.ts'
import type { Blood, Drop } from '../app/canvas/layers/heart.ts'
import type { WallFrame } from '../app/composables/useWall.ts'

/** A laptop screen, the view on the whole heart as the wall page opens. */
function screen(over: Partial<Camera> = {}): Camera {
  return { ...createCamera(14), width: 1440, height: 900, ...over }
}
const MID = { id: 7, x: 430, y: 440, size: 1 }
const NEAR = { id: 8, x: 470, y: 520, size: 1 }
const FAR = { id: 9, x: 360, y: 640, size: 1 }
const OWN_HEART = { id: 10, x: HEART.x, y: HEART.y, size: HEART.size }

/** Where the standing heart's top lands on screen, the wall tilted all the way. */
function heartTop(p: MonumentPlan) {
  const d = Math.hypot(HEART.cx - p.c.x, HEART.cy - p.c.y)
  const dyH = -d * p.sTilt + HEART.h * p.sTilt * HINGE
  const sinA = Math.sin(p.alpha), cosA = Math.cos(p.alpha)
  const oy = p.H * ORIGIN_Y
  const y3 = p.H * ANCHOR_Y + dyH * cosA - HEART.h * p.sTilt * p.kHeart
  return oy + ((y3 - oy) * p.perspective) / (p.perspective - dyH * sinA)
}

test('plan: the wall turns so the heart lies straight up the screen from the cell', () => {
  for (const f of [MID, NEAR, FAR]) {
    const p = planMonument(screen(), f, 'birth')
    const dx = HEART.cx - p.c.x, dy = HEART.cy - p.c.y
    const rx = dx * Math.cos(p.theta) - dy * Math.sin(p.theta), ry = dx * Math.sin(p.theta) + dy * Math.cos(p.theta)
    assert.ok(Math.abs(rx) < 1e-9, 'straight ahead')
    assert.ok(ry < 0, 'up the screen')
    assert.ok(Math.abs(p.theta) <= Math.PI)
  }
})

test('plan: the cells, the plane, the end view', () => {
  const cam = screen()
  const p = planMonument(cam, MID, 'birth')
  assert.deepEqual(p.c, { x: 430.5, y: 440.5 })
  assert.equal(p.side, 1)
  assert.ok(p.sTilt >= 6 && p.sTilt <= 20)
  assert.ok(p.sSlot >= p.sTilt)
  assert.ok(p.PW > 2 * p.W && p.PH > 2 * p.H && p.AY < p.PH)
  assert.ok(p.R >= Math.hypot(p.AX, p.AY))
  assert.deepEqual(p.view, { x: 430.5, y: 440.5, s: endScale(cam, 1) })
  // The flight to the cell starts from the view as it is.
  const v0 = p.zoomIn.at(0)
  assert.ok(Math.abs(v0.x - cam.cx) < 1e-6 && Math.abs(cam.width / v0.w - cam.s) < 1e-6)
  // A narrow screen tilts a little less.
  assert.ok(planMonument(screen({ width: 390, height: 760 }), MID, 'birth').alpha < p.alpha)
})

test('plan: the heart stands as tall as fits under the header; the frame hangs between it and the cell', () => {
  for (const cam of [screen(), screen({ width: 390, height: 760 })]) {
    for (const f of [MID, NEAR, FAR]) {
      const p = planMonument(cam, f, 'birth')
      assert.ok(p.kHeart >= 0.3 && p.kHeart <= 1.1)
      if (p.kHeart > 0.3 && p.kHeart < 1.1) assert.ok(Math.abs(heartTop(p) - Math.max(84, p.H * 0.09)) < 0.5, 'its top at the header')
      else assert.ok(heartTop(p) >= Math.max(84, p.H * 0.09) - 0.5 || p.kHeart === 0.3)
      assert.ok(p.B >= 96 && p.B <= 220)
      assert.ok(p.hover > 0)
      // The frame's centre on screen: above the cell, below the heart's base.
      const at = screenYOf(p, 0, p.hover)
      const d = Math.hypot(HEART.cx - p.c.x, HEART.cy - p.c.y)
      const base = screenYOf(p, -d * p.sTilt + HEART.h * p.sTilt * HINGE)
      assert.ok(at < p.H * ANCHOR_Y && at > base)
      assert.ok(p.mag > 1)
    }
  }
  // Close to the heart the frame is smaller and hangs lower, so as not to hide it.
  const near = planMonument(screen(), NEAR, 'birth'), far = planMonument(screen(), FAR, 'birth')
  assert.ok(near.B <= far.B && near.hover < far.hover)
})

test('plan: the heart\'s own frame lands in the locket; the heart stays down', () => {
  const p = planMonument(screen(), OWN_HEART, 'birth')
  assert.deepEqual(p.c, { x: LOCKET.x + LOCKET.size / 2, y: LOCKET.y + LOCKET.size / 2 })
  assert.equal(p.side, LOCKET.size)
  assert.equal(p.kHeart, 0)
  assert.equal(p.theta, 0)
  assert.ok(p.hover > 0 && p.B >= 96)
  for (let t = 0; t < T.end; t += 250) assert.equal(monumentAt(p, t).heart, null)
})

test('a moment: flat, then tilted and turned, the heart standing, flat again on the frame', () => {
  const cam = screen()
  const p = planMonument(cam, MID, 'birth')
  const start = monumentAt(p, 0)
  assert.equal(start.tilted, false)
  assert.ok(Math.abs(start.cx - cam.cx) < 1e-6 && Math.abs(start.s - cam.s) < 1e-6)
  assert.equal(start.ay, p.H / 2)
  assert.equal(monumentAt(p, T.tilt0 - 1).tilted, false)
  const down = monumentAt(p, T.tilt1)
  assert.ok(down.tilted)
  assert.deepEqual([down.alpha, down.theta, down.ay, down.fog], [p.alpha, p.theta, p.H * ANCHOR_Y, 1])
  assert.ok(Math.abs(down.s - p.sTilt) < 1e-9)
  assert.ok(Math.abs(down.cx - p.c.x) < 1e-9 && Math.abs(down.cy - p.c.y) < 1e-9)
  // The heart: up from rise0, standing straight ahead of the cell, facing the viewer.
  assert.equal(monumentAt(p, T.rise0).heart, null)
  const hr = monumentAt(p, T.rise1).heart!
  assert.ok(Math.abs(hr.rise - 1) < 1e-9)
  assert.equal(hr.rot, -p.alpha)
  assert.ok(Math.abs(hr.x - p.AX) < 1e-6 && hr.y < p.AY)
  assert.ok(Math.abs(hr.h - HEART.h * p.sTilt * p.kHeart) < 1e-9)
  // It springs a little past standing, and beats on its answer.
  assert.ok(Math.max(...[1500, 1600, 1700, 1800].map((t) => monumentAt(p, t).heart!.rise)) > 1)
  assert.equal(monumentAt(p, T.answer - 1).heart!.beat, 0)
  assert.ok(monumentAt(p, T.answer + 70).heart!.beat > 1)
  // It lies back down as the wall rises; the wall is flat on the frame at up1.
  assert.equal(monumentAt(p, T.up0 + 700).heart, null)
  const end = monumentAt(p, T.up1)
  assert.equal(end.tilted, false)
  assert.deepEqual([end.cx, end.cy, end.ay], [p.c.x, p.c.y, p.H / 2])
  assert.ok(Math.abs(end.s - p.view.s) < 1e-9)
})

test('a moment: the frame pops up, hangs, falls and lands exactly on its cell', () => {
  const p = planMonument(screen(), MID, 'birth')
  assert.equal(monumentAt(p, T.show - 1).tile, null)
  const hang = monumentAt(p, T.fall - 1).tile!
  assert.ok(Math.abs(hang.h - p.hover) <= 6.01)
  assert.ok(Math.abs(hang.scale - 1 / p.mag) < 0.02)
  assert.equal(hang.rot, -p.alpha)
  assert.equal(hang.turn, 0)
  const land = monumentAt(p, T.impact - 0.01)
  const tl = land.tile!
  assert.ok(tl.h < 0.05 && Math.abs(tl.rot) < 1e-3 && Math.abs(tl.turn - p.theta) < 1e-3 && tl.glow < 1e-3)
  assert.ok(Math.abs(tl.scale * p.B - land.s * 0.94) < 0.01, 'as big as its cell')
  assert.equal(monumentAt(p, T.impact).tile, null)
})

test('a moment: the landing shakes the scene and sends a ripple', () => {
  const p = planMonument(screen(), MID, 'birth')
  assert.equal(monumentAt(p, T.impact - 1).shake, 0)
  assert.ok(monumentAt(p, T.impact).shake > 10)
  assert.ok(monumentAt(p, T.impact + 1000).shake < 0.2)
  assert.equal(monumentAt(p, T.impact - 1).ripple, null)
  assert.equal(monumentAt(p, T.impact).ripple, 0)
  assert.ok(monumentAt(p, T.impact + 500).ripple! > 200)
  assert.equal(monumentAt(p, T.impact + 2000).ripple, null)
  // The ripple lifts what it passes under, most where it is, less as it spreads.
  assert.ok(liftOf(200, 200, 10) > liftOf(200, 230, 10))
  assert.equal(liftOf(200, 500, 10), 0)
  assert.ok(liftOf(100, 100, 10) > liftOf(600, 600, 10))
  assert.equal(liftOf(RIPPLE_MAX, RIPPLE_MAX, 10), 0)
})

/** The heart as the finale sees it: effects and sounds written down. */
function fakeHeart() {
  const sounds: string[] = []
  const heart = {
    lastBeat: 0,
    waves: [] as Wave[],
    bloods: [] as Blood[],
    drops: [] as Drop[],
    joy: null as { at: number; x: number; y: number } | null,
    confetti: 0,
    confettiAt() { heart.confetti++ },
    thump(level: number) { sounds.push(`thump ${level}`) },
    finaleSound(kind: string) { sounds.push(kind) },
    fanfare() { sounds.push('fanfare') },
  }
  return { heart, sounds }
}

/** The finale on a clock the test moves by hand. */
function setup(over: Partial<MonumentDeps> = {}) {
  const clock = { t: 10_000 }
  const cam = screen()
  const { heart, sounds } = fakeHeart()
  const log = { listen: [] as boolean[], stage: [] as (MonumentPlan | null)[], celebrated: 0, draws: 0 }
  const monument = createMonument({
    cam,
    heart,
    still: () => false,
    reduced: () => false,
    celebrate: () => { log.celebrated++ },
    stage: (p) => { log.stage.push(p) },
    redraw: () => { log.draws++ },
    listen: (on) => { log.listen.push(on) },
    now: () => clock.t,
    ...over,
  })
  return { monument, cam, clock, heart, sounds, log }
}

test('the finale plays: cues in order, effects at their times, the view, then the card', async () => {
  const { monument, cam, clock, heart, sounds, log } = setup()
  let arrived: boolean | null = null
  monument.play(MID, 'birth').then((a) => { arrived = a })
  const t0 = clock.t
  const p = monument.plan!
  assert.deepEqual(log.listen, [true])
  assert.deepEqual(log.stage, [p])
  assert.ok(monument.active)
  // Hidden until it lands, and only it.
  assert.deepEqual(monument.frameLook(7, t0 + T.impact - 1), { hide: true })
  assert.equal(monument.frameLook(8, t0), null)
  assert.equal(monument.frameLook(7, t0 + T.impact), null)
  // The flat start: the wall's own camera follows.
  monument.step(t0 + 400)
  assert.equal(monument.look!.tilted, false)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [monument.look!.cx, monument.look!.cy, monument.look!.s])
  for (let t = 400; t < T.end; t += 16) monument.step(t0 + t)
  assert.deepEqual(sounds, ['tilt', 'thump 0.7', 'sparkle', 'hum', 'whistle', 'slam', 'thump 1.4', 'back', 'fanfare'])
  // The landing: a gold ring and dust from the cell; the answer: the heart's beat, a red wave, blood.
  assert.equal(heart.waves.length, 2)
  assert.deepEqual([heart.waves[0]!.at, heart.waves[0]!.x, heart.waves[0]!.y], [t0 + T.impact, p.c.x, p.c.y])
  assert.equal(heart.waves[1]!.at, t0 + T.answer)
  assert.equal(heart.waves[1]!.x, undefined)
  assert.equal(heart.drops.length, 110)
  assert.ok(heart.drops.every((d) => d.ox === p.c.x && d.oy === p.c.y))
  assert.equal(heart.bloods.length, 2)
  // The celebration: joy and confetti from the frame, the beat.
  assert.deepEqual(heart.joy, { at: t0 + T.up1, x: p.c.x, y: p.c.y })
  assert.equal(heart.confetti, 1)
  assert.equal(heart.lastBeat, t0 + T.up1)
  assert.equal(arrived, null)
  monument.step(t0 + T.end)
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.ok(!monument.active)
  assert.equal(monument.look, null)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [p.view.x, p.view.y, p.view.s])
  assert.deepEqual(log.listen, [true, false])
  assert.deepEqual(log.stage, [p, null])
  assert.equal(log.celebrated, 0, 'it celebrated itself')
  assert.equal(CUES.length, 8)
})

test('effects off: the finale still plays and sounds, with no waves, dust, blood or confetti', () => {
  const { monument, clock, heart, sounds } = setup({ still: () => true })
  monument.play(MID, 'birth')
  for (let t = 0; t < T.end; t += 16) monument.step(clock.t + t)
  assert.equal(sounds.length, 9)
  assert.deepEqual([heart.waves.length, heart.drops.length, heart.bloods.length, heart.confetti], [0, 0, 0, 0])
  assert.equal(heart.joy, null)
  assert.equal(heart.lastBeat, clock.t + T.up1)
})

test('a hidden tab: cues come late all at once and act in silence', () => {
  const { monument, clock, heart, sounds } = setup()
  monument.play(MID, 'birth')
  monument.step(clock.t + 100)
  monument.step(clock.t + T.up1 + 10)
  assert.deepEqual(sounds, ['fanfare'])
  assert.equal(heart.waves.length, 2)
  assert.equal(heart.confetti, 1)
})

test('reduced motion (or no canvas yet): the view jumps to the frame, the fanfare plays', async () => {
  const { monument, cam, log } = setup({ reduced: () => true })
  assert.equal(await monument.play(MID, 'birth'), true)
  assert.ok(!monument.active)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [430.5, 440.5, endScale(cam, 1)])
  assert.equal(log.celebrated, 1)
  assert.deepEqual(log.listen, [])
  assert.deepEqual(log.stage, [])
})

test('skip: the view on the frame; the celebration unless it has played; a new finale replaces the old one', async () => {
  const { monument, cam, clock, log } = setup()
  let arrived: boolean | null = null
  monument.play(MID, 'birth').then((a) => { arrived = a })
  const p = monument.plan!
  clock.t += 2000
  monument.skip()
  await Promise.resolve()
  assert.equal(arrived, true)
  assert.deepEqual([cam.cx, cam.cy, cam.s], [p.view.x, p.view.y, p.view.s])
  assert.equal(log.celebrated, 1)
  assert.deepEqual(log.stage, [p, null])
  monument.play(MID, 'birth')
  clock.t += T.up1 + 100
  monument.skip()
  assert.equal(log.celebrated, 1, 'already celebrated')
  let first: boolean | null = null
  monument.play(MID, 'birth').then((a) => { first = a })
  monument.play(FAR, 'unwrap')
  await Promise.resolve()
  assert.equal(first, false)
  assert.equal(monument.plan?.id, 9)
  assert.equal(monument.plan?.finale, 'unwrap')
})

test('presses and keys: not right at the start; then a tap or Esc skips', () => {
  const { monument, clock } = setup()
  monument.play(MID, 'birth')
  monument.onPress()
  assert.ok(monument.active)
  clock.t += 300
  monument.onPress()
  assert.ok(!monument.active)
  monument.play(MID, 'birth')
  const key = (k: string) => ({ key: k, target: null, preventDefault() {}, stopPropagation() {} }) as unknown as KeyboardEvent
  monument.onKey(key('Escape'))
  assert.ok(monument.active, 'the Enter that brought the visitor here passes')
  clock.t += 200
  monument.onKey(key('Escape'))
  assert.ok(!monument.active)
})

/** A 2D context that only writes down what it is asked to do. */
function recorder() {
  const calls: { name: string; args: unknown[] }[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === 'measureText') return (t: string) => ({ width: t.length * 7 })
      if (name === 'createRadialGradient' || name === 'createLinearGradient') return () => ({ addColorStop() {} })
      return (...args: unknown[]) => { calls.push({ name, args }) }
    },
    set(target, name: string, value) {
      target[name] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const count = (name: string) => calls.filter((c) => c.name === name).length
  return { ctx, calls, count }
}

const wallFrame = (over: Partial<WallFrame> = {}): WallFrame => ({
  id: 100, number: 12, x: 440, y: 440, size: 1, name: 'Bo', note: '', color: '#345678', ink: '#fff', initials: 'B',
  placedAt: '', liveAt: null, photoUrl: null, country: null, gift: null as unknown as WallFrame['gift'], community: null, ...over,
})

test('drawMonument: the empty cell before the landing; the frame, its rim and the ripple after', () => {
  const p = planMonument(screen(), MID, 'birth')
  const at = (t: number) => {
    const look = monumentAt(p, t)
    const sc = makeScene({ cx: look.cx, cy: look.cy, s: look.s, width: 1440, height: 900 }, { min: 351, max: 650 }, 0, false)
    return { look, sc }
  }
  const run = (t: number, over: Partial<MonumentInput> = {}) => {
    const { look, sc } = at(t)
    const r = recorder()
    drawMonument(r.ctx, sc, {
      plan: p, look, face: { color: '#112233', ink: '#fff', initials: 'Me', photoUrl: 'me.jpg' },
      near: () => [wallFrame()], photo: () => ({}) as CanvasImageSource, still: false, ...over,
    })
    return r
  }
  assert.equal(run(400).calls.length, 0)
  const slot = run(700)
  assert.equal(slot.count('setLineDash'), 1)
  assert.equal(slot.count('strokeRect'), 1)
  // Landed: the photo in the cell and a gold rim; the neighbour 10 cells off lifts as the ripple passes it.
  const { sc } = at(T.impact + 100)
  const reachMs = ((10 * sc.s) / 430) * 1000
  const landed = run(T.impact + reachMs)
  assert.equal(landed.count('drawImage'), 1)
  assert.ok(landed.count('strokeRect') >= 2, 'the rim and the lifted neighbour')
  assert.equal(run(T.impact + reachMs, { still: true }).count('strokeRect'), 1, 'no ripple with the effects off')
  // A gift just bought lands as its chest, still sealed, whatever its face.
  const gift = { ...p, finale: 'gift' as const }
  const sealed = run(T.impact + reachMs, { plan: gift, still: true })
  assert.equal(sealed.count('drawImage'), 0, 'no photo')
  assert.ok(sealed.count('fillRect') > landed.count('fillRect'), 'the chest')
  assert.ok(run(T.impact + reachMs, { plan: gift, face: null, still: true }).count('fillRect') > landed.count('fillRect'))
  // The rim fades: gone 6 s after the landing.
  assert.equal(run(T.impact + 6100).count('strokeRect'), 0)
})

test('the landing\'s flash and grit; "Heartbeat #N" once the wall lies flat', () => {
  const p = planMonument(screen(), MID, 'birth')
  const hud = (t: number) => {
    const r = recorder()
    drawMonumentHud(r.ctx, monumentAt(p, t), 1440, 900)
    return r
  }
  assert.equal(hud(T.impact - 10).calls.length, 0)
  assert.ok(hud(T.impact + 100).count('fillRect') > 10)
  assert.equal(hud(T.impact + 1200).calls.length, 0)
  const plate = (t: number, num: number | null = 4812) => {
    const r = recorder()
    drawMonumentPlate(r.ctx, t, 1440, 900, num)
    return r.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0])
  }
  assert.deepEqual(plate(T.up1), [])
  assert.deepEqual(plate((T.up1 + T.end) / 2), ['Heartbeat #4,812', 'You are part of the heart now'])
  assert.deepEqual(plate(T.end), [])
  assert.deepEqual(plate((T.up1 + T.end) / 2, null), [])
  const gift = recorder()
  drawMonumentPlate(gift.ctx, (T.up1 + T.end) / 2, 1440, 900, 4812, true)
  assert.deepEqual(gift.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]), ['Heartbeat #4,812', 'Your gift is on the wall'])
})

test('the tile: the face in a gold mount; a gift, its chest', () => {
  const face = { color: '#112233', ink: '#fff', initials: 'Me', photoUrl: 'me.jpg' }
  const photo = recorder()
  drawTileFace(photo.ctx, 400, face, false, () => ({}) as CanvasImageSource)
  assert.equal(photo.count('drawImage'), 1)
  const initials = recorder()
  drawTileFace(initials.ctx, 400, face, false, () => null)
  assert.deepEqual(initials.calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]), ['Me'])
  const gift = recorder()
  drawTileFace(gift.ctx, 400, null, true, () => ({}) as CanvasImageSource)
  assert.equal(gift.count('drawImage'), 0, 'no photo')
  assert.ok(gift.count('fillRect') > 20 * 20, 'the chest, art pixel by art pixel')
})
