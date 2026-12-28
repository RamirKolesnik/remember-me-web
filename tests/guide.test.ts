import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GUIDE, guideLayout, strips } from '../app/canvas/guide.ts'
import { SCROLL, sheetSize } from '../app/canvas/scroll.ts'
import { CHAPTERS, chapterOf, GUIDE_PARTS, guideLink, readingAt, ringRows, waveOpens } from '../app/shared/guide.ts'
import { ZONES } from '../app/shared/wall.ts'

test('every chapter has a link of its own, and its part', () => {
  assert.equal(new Set(CHAPTERS.map((c) => c.id)).size, CHAPTERS.length)
  for (const c of CHAPTERS) {
    assert.deepEqual(guideLink(c.id), { path: '/guide', hash: `#${c.id}` })
    assert.equal(chapterOf(`#${c.id}`), c.id)
  }
  // The parts follow each other: a part is never begun twice.
  const order = CHAPTERS.map((c) => c.part).filter((p, i, all) => p !== all[i - 1])
  assert.deepEqual(order, GUIDE_PARTS.map((p) => p.id))
  assert.deepEqual(guideLink(), { path: '/guide' })
  for (const bad of ['', '#', '#nothing', '#contents']) assert.equal(chapterOf(bad), null)
})

test('the page has every chapter, in the order of the bookmarks', () => {
  const page = readFileSync(new URL('../app/pages/guide.vue', import.meta.url), 'utf8')
  const ids = [...page.matchAll(/<section id="([a-z]+)"/g)].map((m) => m[1])
  assert.deepEqual(ids, CHAPTERS.map((c) => c.id))
})

test('the chapter being read is the last one begun', () => {
  const tops = [{ id: 'wall', top: -900 }, { id: 'find', top: 120 }, { id: 'claim', top: 700 }] as const
  assert.equal(readingAt(tops, 300), 'find')
  assert.equal(readingAt(tops, 100), 'wall')
  assert.equal(readingAt(tops, -1000), null)
})

test('prices and what opens a ring come from the wall', () => {
  const rows = ringRows()
  assert.deepEqual(rows.map((r) => r.name), ['Chambers', 'Arteries', 'Veins', 'Capillaries'])
  assert.deepEqual([rows[0]!.from, rows[0]!.to], ['$29', '$99'])
  assert.deepEqual([rows[3]!.from, rows[3]!.to], ['$1.49', '$3.49'])
  assert.deepEqual(rows.map((r) => r.points), [100, 10, 5, 3])
  assert.equal(waveOpens(1), 'From the start')
  assert.equal(waveOpens(2), 'When half of Chambers and Arteries is sold')
  assert.equal(waveOpens(3), 'When half of Veins is sold')
  // The guide says "another fifth of the ring".
  for (const z of ZONES) assert.equal(z.stepsCents.length, 5)
})

test('the guide fits every screen, on whole device pixels', () => {
  for (const [vw, dpr] of [[2560, 1], [1920, 1], [1440, 2], [1366, 1], [1280, 1.5], [1100, 1], [1024, 2], [820, 2], [768, 2], [760, 1], [430, 3], [390, 3], [360, 2], [320, 2]] as const) {
    const l = guideLayout(vw, dpr), at = `${vw}@${dpr}`
    assert.ok(Math.abs(l.k * dpr - Math.round(l.k * dpr)) < 1e-9, `${at}: k ${l.k}`)
    assert.ok(l.w * l.k <= vw, `${at}: the sheet`)
    if (l.phone) assert.ok(l.words * l.k >= 240, `${at}: the words`)
    else {
      assert.ok(sheetSize(l.w, 1).w * l.k <= vw, `${at}: the rods' ends`)
      // Words beside a picture have room for a line.
      assert.ok((l.words - GUIDE.picture - GUIDE.gap) * l.k >= 250, `${at}: beside a picture`)
    }
    // GuideScroll.vue: 172 px for the bookmarks, the rods' end on the other side.
    if (l.marks) assert.ok(vw - l.w * l.k >= 172 + SCROLL.fin * l.k, `${at}: the bookmarks`)
  }
  assert.ok(GUIDE.hold * 2 >= SCROLL.thick)
})

test('strips cover the sheet once', () => {
  for (const long of [0, 1, GUIDE.strip, GUIDE.strip + 1, 2333]) {
    const s = strips(long)
    assert.equal(s.reduce((n, x) => n + x.rows, 0), long)
    s.forEach((x, i) => assert.equal(x.from, i * GUIDE.strip))
  }
})
