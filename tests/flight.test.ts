import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pointAt, routeTo, routeUpTo, smoothZoom } from '../app/shared/flight.ts'
import { makeVessels } from '../app/shared/vessels.ts'
import { HEART, isHeartArea, WALL_SIZE } from '../app/shared/wall.ts'

const vessels = makeVessels()
const hx = Math.round(HEART.cx), hy = Math.round(HEART.cy)
/** A grid node on or inside the heart (or its glow). */
const touches = (x: number, y: number) =>
  isHeartArea(x - 1, y - 1) || isHeartArea(x, y - 1) || isHeartArea(x - 1, y) || isHeartArea(x, y)

/** Every vessel segment, cut into unit steps, as a set of "x,y|x,y" keys. */
const steps = new Set<string>()
for (const v of vessels) {
  for (let i = 2; i < v.points.length; i += 2) {
    let x = v.points[i - 2]!, y = v.points[i - 1]!
    const tx = v.points[i]!, ty = v.points[i + 1]!
    while (x !== tx || y !== ty) {
      const nx = x + Math.sign(tx - x), ny = y + Math.sign(ty - y)
      steps.add(`${x},${y}|${nx},${ny}`); steps.add(`${nx},${ny}|${x},${y}`)
      x = nx; y = ny
    }
  }
}

function check(x: number, y: number) {
  const r = routeTo(x, y, 1, vessels)
  const p = r.points
  assert.deepEqual([p[0], p[1]], [hx, hy], 'starts in the heart')
  assert.deepEqual([p.at(-2), p.at(-1)], [x + 0.5, y + 0.5], 'ends in the cell')
  // Every segment but the last (into the cell's center) runs along a seam.
  for (let i = 2; i < p.length - 2; i += 2) {
    assert.ok(p[i] === p[i - 2] || p[i + 1] === p[i - 1], `segment ${i / 2} is straight`)
  }
  // Between leaving the heart and the capillary, the drop stays on vessels.
  let walked = 0
  for (let i = 2; i < p.length - 2; i += 2) {
    let ax = p[i - 2]!, ay = p[i - 1]!
    const bx = p[i]!, by = p[i + 1]!
    while (ax !== bx || ay !== by) {
      const nx = ax + Math.sign(bx - ax), ny = ay + Math.sign(by - ay)
      // Inside the heart the drop makes its own way out to the first vessel.
      const inHeart = touches(ax, ay) || touches(nx, ny)
      if (!inHeart && walked + 1 <= r.capillaryFrom - 1e-9) {
        assert.ok(steps.has(`${ax},${ay}|${nx},${ny}`), `step ${ax},${ay} → ${nx},${ny} is on a vessel`)
      }
      walked++
      ax = nx; ay = ny
    }
  }
  assert.ok(r.length > 0)
  return r
}

test('routes go from the heart along the vessels to the cell', () => {
  for (const [x, y] of [[0, 0], [1001, 1001], [0, 1001], [600, 480], [480, 520], [486, 500], [520, 470], [300, 700], [999, 3]]) {
    check(x!, y!)
  }
})

test('the capillary is short next to the vessels', () => {
  // A cell right on a vessel: no long detour off the network.
  const v = vessels[0]!
  const x = Math.min(WALL_SIZE - 1, v.points[6]!), y = Math.min(WALL_SIZE - 1, v.points[7]!)
  const r = check(x, y)
  assert.ok(r.length - r.capillaryFrom < 4, `capillary ${r.length - r.capillaryFrom}`)
})

test('the same cell always gets the same route', () => {
  assert.deepEqual(routeTo(321, 654, 1, vessels).points, routeTo(321, 654, 1, vessels).points)
})

test('the heart itself needs no travel', () => {
  assert.equal(routeTo(HEART.x, HEART.y, HEART.size, vessels).length, 0)
})

test('pointAt and routeUpTo walk the route', () => {
  const r = routeTo(800, 200, 1, vessels)
  assert.deepEqual(pointAt(r, 0), { x: hx, y: hy })
  assert.deepEqual(pointAt(r, r.length + 5), { x: 800.5, y: 200.5 })
  const half = routeUpTo(r, r.length / 2)
  const end = pointAt(r, r.length / 2)
  assert.deepEqual([half.at(-2), half.at(-1)], [end.x, end.y])
})

test('smooth zoom lands exactly on both views', () => {
  const a = { x: 10, y: 20, w: 30 }, b = { x: 600, y: 900, w: 15 }
  const z = smoothZoom(a, b)
  const s = z.at(0), e = z.at(1)
  for (const [p, q] of [[s, a], [e, b]] as const) {
    assert.ok(Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6 && Math.abs(p.w - q.w) < 1e-6)
  }
  assert.ok(z.at(0.5).w > a.w, 'zooms out on the way')
  const still = smoothZoom(a, { x: 10, y: 20, w: 60 })
  assert.ok(Math.abs(still.at(1).w - 60) < 1e-9)
})
