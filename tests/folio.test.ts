import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BELT, BOSS, DIAMOND, FOLIO, folioGeo, folioHeight, folioLayout, GEAR, HEART_PLAIN, HEART_SMALL, LEVER_COLORS, LEVER_OFF, LEVER_ON, LOCK,
  MAGNIFIER, MAGNIFIER_BIG, PANEL, panelAway, panelGeo, panelHeight, panelLayout, PEWTER, roundBoss, sheetColumns, sheetEdge, snapPx,
  SOUND_OFF, SOUND_ON, spritePaths, strapLayout, strapSlot,
} from '../app/canvas/folio.ts'

test('art pixels are whole device pixels', () => {
  for (const dpr of [1, 1.25, 1.5, 2, 2.625, 3]) {
    for (const k of [2.7, 3, 4]) {
      const s = snapPx(k, dpr)
      assert.ok(Math.abs(s * dpr - Math.round(s * dpr)) < 1e-9, `k ${k} at dpr ${dpr}`)
      assert.ok(s <= k + 1e-9)
    }
  }
})

test('Find is as wide as the book on a desktop and fits a laptop', () => {
  const big = folioLayout(1440, 900)
  assert.deepEqual([big.k, big.w, big.top], [4, FOLIO.maxW, 44])
  const laptop = folioLayout(1366, 768, 1)
  assert.equal(laptop.k, 4)
  // The usual words (search, chips, a country, three communities) need about 174 art px.
  assert.ok(laptop.maxH >= 174, String(laptop.maxH))
  // Narrow desktops: smaller art pixels before the folio gets narrower.
  const narrow = folioLayout(724, 700)
  assert.equal(narrow.k, 3)
  assert.ok(narrow.w * narrow.k <= 724 - 32)
})

test('on a phone Find spans the screen, its tab below the top edge', () => {
  for (const [vw, vh, dpr] of [[390, 844, 3], [360, 640, 2], [430, 932, 3], [320, 568, 2]] as const) {
    const l = folioLayout(vw, vh, dpr, true)
    assert.ok(l.w * l.k <= vw - 8 && l.w * l.k > vw - 8 - 2 * l.k, `${vw}: ${l.w} × ${l.k}`)
    assert.ok(l.top >= FOLIO.tabUp * l.k, `${vw}: the tab sticks up ${FOLIO.tabUp * l.k}px from ${l.top}`)
    assert.ok((l.w - 2 * FOLIO.side) * l.k >= 250, `${vw}: room for the words`)
  }
})

test('the folio is as tall as its words, up to the screen', () => {
  assert.equal(folioHeight(560, 4, 200), FOLIO.top + 140 + FOLIO.bottom)
  assert.equal(folioHeight(561, 4, 200), FOLIO.top + 141 + FOLIO.bottom)
  assert.equal(folioHeight(5000, 4, 200), 200)
})

test('the words sit inside the page frame, the canvas holds the shadow and the ribbon', () => {
  for (const [w, h] of [[174, 174], [174, 64], [143, 200], [126, 48]] as const) {
    const g = folioGeo(w, h)
    const frame = { l: g.PX0 + g.FI, r: g.PX1 - g.FI, t: g.PY0 + g.FI, b: g.PY1 - g.FI }
    assert.ok(FOLIO.side > frame.l && w - FOLIO.side <= frame.r, `${w}×${h}: sides`)
    assert.ok(FOLIO.top > frame.t && h - FOLIO.bottom <= frame.b, `${w}×${h}: top and bottom`)
    assert.equal(g.cw, w + 2 + FOLIO.shadow.x)
    assert.equal(g.ch, h + 2 + FOLIO.shadow.y + FOLIO.hang)
    // The ribbon hangs from under the pages, left of the middle.
    assert.ok(g.RX + 7 < w / 2)
  }
})

test('the strap fills its box, about 45 px tall, in whole device pixels', () => {
  for (const dpr of [1, 1.25, 1.5, 2, 3]) {
    const s = strapLayout(400, dpr)
    assert.ok(Math.abs(s.k * dpr - Math.round(s.k * dpr)) < 1e-9)
    assert.ok(s.h * s.k >= 40 && s.h * s.k <= 50, `dpr ${dpr}: ${s.h * s.k}px`)
    assert.ok(s.w * s.k <= 400 && s.w * s.k > 400 - s.k)
    const slot = strapSlot(s.w, s.h)
    assert.ok(slot.x1 > slot.x0 && slot.y1 - slot.y0 >= 7, `dpr ${dpr}: the words' slot`)
  }
})

test('sprites: one path per colour, a run per row', () => {
  assert.deepEqual(spritePaths(['aab', '.a.'], { a: '#111', b: '#222' }), [
    { d: 'M0 0h2v1h-2zM1 1h1v1h-1z', fill: '#111' },
    { d: 'M2 0h1v1h-1z', fill: '#222' },
  ])
  assert.deepEqual(spritePaths(['xy'], { y: '#333' }), [{ d: 'M1 0h1v1h-1z', fill: '#333' }])
  const square = (rows: readonly string[], w: number, h: number) => {
    assert.equal(rows.length, h)
    for (const r of rows) assert.equal(r.length, w)
  }
  square(MAGNIFIER, 7, 7)
  square(MAGNIFIER_BIG, 9, 9)
  square(BOSS, 11, 12)
  square(DIAMOND, 5, 5)
})

test('the panel: as the demo on a desktop, slimmer leather on a short screen', () => {
  const big = panelLayout(1440, 900)
  assert.deepEqual([big.k, big.w, big.top, big.maxH], [4, 106, PANEL.topPx, 182])
  // It ends above the belt in the corner.
  assert.ok(big.top + big.maxH * big.k <= 900 - PANEL.belowPx)
  const laptop = panelLayout(1366, 768, 1.25)
  assert.equal(laptop.k, 4)
  assert.ok(laptop.top + laptop.maxH * laptop.k <= 768 - PANEL.belowPx)
  const short = panelLayout(1280, 650, 1)
  assert.equal(short.k, 3)
  // About as wide whatever the art pixel, so the pages keep their room.
  for (const l of [big, laptop, short]) assert.ok(Math.abs(l.w * l.k - PANEL.widthPx) <= l.k, `${l.w} × ${l.k}`)
  for (const dpr of [1, 1.25, 1.5, 2]) {
    const l = panelLayout(1440, 900, dpr)
    assert.ok(Math.abs(l.k * dpr - Math.round(l.k * dpr)) < 1e-9, `dpr ${dpr}`)
  }
})

test('the panel on a phone: a sheet across the screen from a third of the way down', () => {
  for (const [vw, vh, dpr] of [[390, 844, 3], [360, 640, 2], [430, 932, 3], [320, 568, 2]] as const) {
    const l = panelLayout(vw, vh, dpr, true)
    assert.ok(l.w * l.k <= vw - 6 && l.w * l.k > vw - 6 - l.k, `${vw}: ${l.w} × ${l.k}`)
    assert.ok(l.top >= 150 && l.top < vh / 2, `${vw}: top ${l.top}`)
    // The bookmarks above the sheet clear the header (76 px).
    assert.ok(l.top - PANEL.phoneMarks.up * l.k >= 76, `${vw}: marks at ${l.top - PANEL.phoneMarks.up * l.k}`)
    // It reaches past the bottom of the screen.
    assert.ok(l.top + l.maxH * l.k > vh, `${vw}: ends at ${l.top + l.maxH * l.k}`)
    assert.ok((l.w - 2 * PANEL.side) * l.k >= 250, `${vw}: room for the words`)
  }
  assert.deepEqual(panelLayout(390, 844, 3, true).k, 3)
})

test('the panel is as tall as its page; closed, it moves away past the edge', () => {
  assert.equal(panelHeight(560, 4, 200), PANEL.top + 140 + PANEL.bottom)
  assert.equal(panelHeight(561, 4, 200), PANEL.top + 141 + PANEL.bottom)
  assert.equal(panelHeight(9000, 4, 182), 182)
  // Never shorter than its bookmarks.
  assert.equal(panelHeight(0, 4, 182), PANEL.minH)
  const last = PANEL.marks.first + 3 * PANEL.marks.step + PANEL.marks.h
  assert.ok(last <= panelGeo(106, PANEL.minH).YF - 2, `the last bookmark ends at ${last}`)
  const desk = panelLayout(1440, 900)
  // As the demo: 444 px, so 44 px of bookmark show past the screen's edge.
  assert.equal(panelAway(desk, 900), 444)
  const phone = panelLayout(390, 844, 3, true)
  // The sheet's top goes 9 px below the screen: 39 px of the bookmarks (48 px tall above it) show.
  assert.equal(panelAway(phone, 844, true), 844 - phone.top + 9)
})

test('the panel folio: the words inside the page frame, no ribbon', () => {
  for (const [w, h] of [[106, 182], [106, 60], [141, 159], [128, 190]] as const) {
    const g = panelGeo(w, h)
    assert.equal(g.RX, -1)
    const frame = { l: g.PX0 + g.FI, r: g.PX1 - g.FI, t: g.PY0 + g.FI, b: g.PY1 - g.FI }
    assert.ok(PANEL.side > frame.l && w - PANEL.side <= frame.r, `${w}×${h}: sides`)
    assert.ok(PANEL.top > frame.t && h - PANEL.bottom <= frame.b, `${w}×${h}: top and bottom`)
    assert.deepEqual([g.cw, g.ch], [w + 2 + FOLIO.shadow.x, h + 2 + FOLIO.shadow.y])
  }
})

test('a page turns on the left edge: flat it covers the page, upright it is out of the way', () => {
  const g = panelGeo(106, 160)
  assert.equal(sheetEdge(sheetColumns(g, 0)), g.PX1 + 1)
  assert.ok(sheetEdge(sheetColumns(g, Math.PI / 2)) <= g.PX0 + 8)
  let last = Infinity
  for (let i = 0; i <= 20; i++) {
    const edge = sheetEdge(sheetColumns(g, (i / 20) * Math.PI / 2))
    assert.ok(edge <= last, `step ${i}: ${edge} after ${last}`)
    last = edge
  }
  // It lifts off the page as it turns: never lower than where it lay.
  for (const c of sheetColumns(g, 1)) assert.ok(c.top <= g.PY0 && c.bot <= g.PY1)
})

test('round bosses: a disc with its picture in the middle and a shadow below', () => {
  for (const pic of [SOUND_ON, SOUND_OFF, GEAR]) {
    assert.equal(pic.length, 7)
    for (const r of pic) assert.equal(r.length, 7)
    const b = roundBoss(pic)
    assert.equal(b.length, 14)
    for (const r of b) assert.equal(r.length, 13)
    assert.equal(b[0]![0], '.')
    assert.equal(b[6]![0], 'o')
    assert.ok(b[13]!.includes('S') && !/[^.S]/.test(b[13]!))
    // The picture, struck in where it is drawn.
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) assert.equal(b[y + 3]![x + 3] === 'X', pic[y]![x] === '#')
    for (const ch of b.join('')) assert.ok(ch === '.' || PEWTER[ch], ch)
  }
  for (const lever of [LEVER_ON, LEVER_OFF]) {
    assert.equal(lever.length, 6)
    for (const r of lever) { assert.equal(r.length, 12); for (const ch of r) assert.ok(ch === '.' || LEVER_COLORS[ch], ch) }
  }
  for (const s of [HEART_SMALL, HEART_PLAIN, LOCK]) { assert.equal(s.length, 7); for (const r of s) assert.equal(r.length, 7) }
  assert.ok(BELT.bosses.every((x) => x + 13 <= BELT.w))
})
