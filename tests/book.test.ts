import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ART_H, ART_W, bookGeo, bookLayout, flipColumns, FLIP_STEPS, mono, PAGE_U, PHONE_PAGE_PX, PROFILE_PAGE_PX, rng, SCENE, turnAngle } from '../app/canvas/book.ts'

test('the noise is the same for the same seed', () => {
  const a = rng(7), b = rng(7), c = rng(8)
  const xs = Array.from({ length: 50 }, () => a())
  assert.deepEqual(Array.from({ length: 50 }, () => b()), xs)
  assert.notDeepEqual(Array.from({ length: 50 }, () => c()), xs)
  for (const x of xs) assert.ok(x >= 0 && x < 1)
})

test('a curve goes through its points without overshooting', () => {
  const pts: [number, number][] = [[0, 20], [4, 12], [28, 6.5], [48, 5.2], [70, 6], [100, 12], [112, 22]]
  const ys = mono(pts)
  assert.equal(ys.length, PAGE_U + 1)
  for (const [u, y] of pts) assert.equal(ys[u], Math.round(y))
  for (let k = 0; k < pts.length - 1; k++) {
    const [u0, y0] = pts[k]!, [u1, y1] = pts[k + 1]!
    for (let u = u0; u <= u1; u++) {
      assert.ok(ys[u]! >= Math.round(Math.min(y0, y1)) && ys[u]! <= Math.round(Math.max(y0, y1)), `u=${u}`)
    }
  }
})

test('two pages, either side of the spine, tall and curled', () => {
  const g = bookGeo()
  const [left, right] = g.side
  assert.equal(g.w, ART_W)
  assert.equal(g.h, ART_H)
  assert.equal(left.x(0), 18)
  assert.equal(right.x(0), 245)
  // The spine sits between the two pages' last columns.
  assert.ok(left.x(PAGE_U) < 131 && right.x(PAGE_U) > 132)
  for (const sd of g.side) {
    for (let u = 0; u <= PAGE_U; u++) assert.ok(sd.B(u) - sd.T(u) > 100, `u=${u}`)
    // The two columns past the outer edge bow in, shorter and shorter.
    assert.ok(sd.B(-2) - sd.T(-2) > 0 && sd.B(-2) - sd.T(-2) < sd.B(-1) - sd.T(-1) && sd.B(-1) - sd.T(-1) < sd.B(0) - sd.T(0))
    // The top curls up at the edges and dips at the spine.
    assert.ok(sd.top[50]! < sd.top[0]! && sd.top[50]! < sd.top[PAGE_U]!)
    assert.ok(sd.x(0) >= 0 && sd.x(0) < ART_W)
  }
  assert.equal(bookGeo(), g)
})

test('taller pages for phones only move the bottoms down', () => {
  const g = bookGeo(), t = bookGeo(40)
  assert.equal(t.h, ART_H + 40)
  for (let s = 0; s < 2; s++) {
    for (let u = 0; u <= PAGE_U; u++) {
      assert.equal(t.side[s]!.top[u], g.side[s]!.top[u])
      assert.equal(t.side[s]!.bot[u], g.side[s]!.bot[u]! + 40)
    }
  }
})

test('a page turns from one side of the book to the other', () => {
  const g = bookGeo()
  const edge = (th: number, dir: 1 | -1) => flipColumns(g, th, dir).find((c) => c.i === FLIP_STEPS)!.x
  // Forward: the right page's outer edge lifts and lands on the left.
  assert.ok(Math.abs(edge(0.02, 1) - 245) <= 3)
  assert.ok(Math.abs(edge(Math.PI - 0.02, 1) - 18) <= 4)
  // Back: the other way round.
  assert.ok(Math.abs(edge(0.02, -1) - 18) <= 3)
  assert.ok(Math.abs(edge(Math.PI - 0.02, -1) - 245) <= 4)
  for (const th of [0, 0.4, 1.2, Math.PI / 2, 2.2, 3]) {
    for (const dir of [1, -1] as const) {
      const cols = flipColumns(g, th, dir)
      assert.equal(cols.length, FLIP_STEPS + 1)
      for (const c of cols) {
        assert.ok(c.top < c.bot)
        assert.ok(c.x >= 0 && c.x < ART_W)
        assert.ok(c.light >= 0 && c.light <= 1)
      }
    }
  }
  // Half way it stands up off the book; flat at the start.
  assert.ok(Math.max(...flipColumns(g, Math.PI / 2, 1).map((c) => c.lift)) > 10)
  assert.equal(Math.max(...flipColumns(g, 0, 1).map((c) => c.lift)), 0)
})

test('the turn eases in and out', () => {
  assert.equal(turnAngle(0), 0.02)
  assert.equal(turnAngle(1), Math.PI)
  assert.ok(Math.abs(turnAngle(0.5) - Math.PI / 2) < 1e-9)
  let last = 0
  for (let t = 0; t <= 1; t += 0.05) {
    assert.ok(turnAngle(t) >= last)
    last = turnAngle(t)
  }
  assert.equal(turnAngle(2), Math.PI)
})

test('the book fits the screen in whole device pixels', () => {
  assert.deepEqual(bookLayout(1920, 960, 1), { kind: 'spread', k: 4, dh: 0 })
  assert.deepEqual(bookLayout(1366, 650, 1), { kind: 'spread', k: 3, dh: 0 })
  for (const [w, h, dpr] of [[1536, 730, 1.25], [1440, 790, 2], [2560, 1300, 1], [800, 500, 1.5]] as const) {
    const l = bookLayout(w, h, dpr)
    assert.equal(l.kind, 'spread')
    assert.ok(Math.abs(l.k * dpr - Math.round(l.k * dpr)) < 1e-9)
    assert.ok(l.k <= 4)
    assert.ok(SCENE.w * l.k <= w && SCENE.h * l.k <= h)
  }
})

test('phones get one page, as tall as its text needs', () => {
  for (const [w, h, dpr] of [[390, 844, 3], [360, 640, 2], [414, 896, 2], [320, 568, 2], [375, 667, 2]] as const) {
    const l = bookLayout(w, h, dpr)
    assert.equal(l.kind, 'page')
    assert.ok(Math.abs(l.k * dpr - Math.round(l.k * dpr)) < 1e-9)
    assert.ok(SCENE.page.w * l.k <= w)
    assert.ok(l.dh >= 0 && l.dh <= 120)
    assert.ok((SCENE.h + l.dh) * l.k <= h, `${w}x${h} fits`)
    // The text box gets what it needs, and not more; on a short screen, what fits.
    const box = (108 + l.dh) * l.k
    const full = (SCENE.h + l.dh + 1) * l.k > h - 16
    assert.ok((full || box >= PHONE_PAGE_PX) && box < PHONE_PAGE_PX + l.k, `${w}x${h}: ${box}`)
  }
  // A big phone keeps some wall above and below the book.
  const l = bookLayout(390, 844, 3)
  assert.ok((SCENE.h + l.dh) * l.k < 844 - 120)
  // Too short a screen: the page is as tall as fits.
  const low = bookLayout(390, 560, 3)
  assert.ok((SCENE.h + low.dh) * low.k <= 560 - 16)
})

test("the profile's pages are taller on a phone with room, the same where there is none", () => {
  const buy = bookLayout(390, 844, 2)
  const prof = bookLayout(390, 844, 2, PROFILE_PAGE_PX)
  assert.equal(prof.k, buy.k)
  assert.ok((108 + prof.dh) * prof.k >= PROFILE_PAGE_PX)
  assert.ok((SCENE.h + prof.dh) * prof.k <= 844 - 16)
  const short = bookLayout(375, 560, 2, PROFILE_PAGE_PX)
  assert.ok((SCENE.h + short.dh) * short.k <= 560 - 16, 'never past the screen')
  assert.deepEqual(bookLayout(1440, 900, 1, PROFILE_PAGE_PX), bookLayout(1440, 900, 1), 'a spread is a spread')
})
