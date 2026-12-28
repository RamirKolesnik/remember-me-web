import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEED, poseAt, RODS, ROLL, rollThick, SCROLL, scrollLayout, sheetSize, wornEdge, type ScrollMove, type ScrollPose } from '../app/canvas/scroll.ts'

const SCREENS = [
  [1920, 950, 1], [2560, 1300, 1], [1440, 900, 1], [1440, 790, 2], [1536, 730, 1.25], [1366, 650, 1], [1280, 720, 1.5],
  [1024, 768, 1], [820, 1180, 2], [768, 1024, 2], [800, 500, 1.5], [390, 844, 3], [360, 640, 2], [414, 896, 2], [320, 568, 2],
] as const

test('the scroll fits every screen, on whole device pixels', () => {
  for (const [w, h, dpr] of SCREENS) {
    const l = scrollLayout(w, h, dpr), at = `${w}x${h}@${dpr}`
    assert.ok(Math.abs(l.k * dpr - Math.round(l.k * dpr)) < 1e-9, `${at}: k ${l.k}`)
    assert.ok((l.maxH + RODS.above + RODS.below) * l.k <= h, `${at}: tall`)
    assert.ok(l.w * l.k <= w, `${at}: the sheet`)
    if (l.kind !== 'phone') assert.ok(sheetSize(l.w, 1).w * l.k <= w, `${at}: the rods' ends`)
    assert.ok(l.maxH > 2 * SCROLL.thick, `${at}: something of the sheet shows`)
  }
})

test('one column where there is height for it, two on a low screen, one that scrolls on a phone', () => {
  assert.equal(scrollLayout(1440, 900, 1).kind, 'tall')
  assert.equal(scrollLayout(1920, 950, 1).kind, 'tall')
  assert.equal(scrollLayout(1440, 790, 2).kind, 'wide')
  assert.equal(scrollLayout(1366, 650, 1).kind, 'wide')
  assert.equal(scrollLayout(390, 844, 3).kind, 'phone')
  // A tablet is too narrow for two columns, however low.
  assert.equal(scrollLayout(820, 700, 2).kind, 'tall')
  // About as wide as the words were laid out for.
  assert.ok(Math.abs(scrollLayout(1440, 900, 1).w * 4 - DEED.tallPx) < 4)
  assert.ok(Math.abs(scrollLayout(1440, 790, 2).w * 4 - DEED.widePx) < 4)
})

test('little written on it: one column, however low the screen', () => {
  for (const [w, h, dpr] of SCREENS) {
    const l = scrollLayout(w, h, dpr, true)
    assert.equal(l.kind, w < 760 ? 'phone' : 'tall', `${w}x${h}@${dpr}`)
    assert.ok(l.w * l.k <= w && (l.maxH + RODS.above + RODS.below) * l.k <= h)
  }
})

test('a phone gives the sheet nearly all its width', () => {
  for (const [w, h, dpr] of [[390, 844, 3], [360, 640, 2], [320, 568, 2]] as const) {
    const l = scrollLayout(w, h, dpr)
    assert.ok(l.w * l.k > w - 14 * l.k && l.w * l.k < w, `${w}: ${l.w * l.k}`)
  }
})

test('a roll is as thick as the parchment left on it', () => {
  assert.equal(rollThick(0), SCROLL.thin)
  assert.equal(rollThick(1), SCROLL.thick)
  assert.equal(rollThick(-1), SCROLL.thin)
  assert.equal(rollThick(2), SCROLL.thick)
  let last = 0
  for (let r = 0; r <= 1; r += 0.05) {
    assert.ok(rollThick(r) > last)
    last = rollThick(r)
  }
})

const away: ScrollPose = { open: 0, come: 0, low: 0 }
const lying: ScrollPose = { open: 1, come: 1, low: 0 }
const folded: ScrollPose = { open: 0, come: 1, low: 1 }
const MOVES: readonly [ScrollMove, ScrollPose, ScrollPose][] = [
  ['open', away, lying],
  ['shut', lying, away],
  ['low', lying, folded],
  ['back', folded, lying],
]

test('every move begins where the scroll is and ends where it should', () => {
  for (const [move, from, to] of MOVES) {
    assert.deepEqual(poseAt(move, 0, from), from, `${move}: begins`)
    assert.deepEqual(poseAt(move, ROLL[move].all, from), to, `${move}: ends`)
  }
  // The other ribbon: up to the ribbons, which still show, and down again.
  const up = poseAt('turn', ROLL.turn.all, lying)
  assert.ok(up.open > 0 && up.open < 0.2 && up.come === 1 && up.low === 0)
  assert.deepEqual(poseAt('again', ROLL.again.all, up), lying)
})

test('no jumps, and nothing goes past its end', () => {
  for (const [move, from] of MOVES) {
    let last = from
    for (let t = 0; t <= ROLL[move].all; t += 8) {
      const p = poseAt(move, t, from)
      for (const k of ['open', 'come', 'low'] as const) {
        assert.ok(p[k] >= 0 && p[k] <= 1, `${move} at ${t}: ${k} ${p[k]}`)
        assert.ok(Math.abs(p[k] - last[k]) < 0.12, `${move} at ${t}: ${k} jumps`)
      }
      last = p
    }
  }
})

test('a move that is cut short is taken on from there', () => {
  const half = poseAt('open', 500, away)
  assert.ok(half.open > 0 && half.open < 1)
  assert.deepEqual(poseAt('shut', 0, half), half)
  assert.deepEqual(poseAt('shut', ROLL.shut.all, half), { ...away })
  assert.deepEqual(poseAt('low', 0, half).open, half.open)
})

test('it comes rolled up and leaves rolled up', () => {
  assert.equal(poseAt('open', ROLL.open.from, away).open, 0)
  assert.equal(poseAt('shut', ROLL.shut.roll, lying).open, 0)
  assert.ok(poseAt('shut', ROLL.shut.from, lying).come === 1)
  // To the edge of the screen it goes rolled up nearly all the way.
  assert.ok(poseAt('low', ROLL.low.from, lying).open < 0.25)
})

test('the worn edge is the same every time and stays narrow', () => {
  const a = wornEdge(200, 7)
  assert.equal(a.length, 200)
  assert.deepEqual(a, wornEdge(200, 7))
  assert.notDeepEqual(a, wornEdge(200, 8))
  assert.ok(a.every((v) => Number.isInteger(v) && v >= 0 && v <= 9), String(Math.max(...a)))
})
