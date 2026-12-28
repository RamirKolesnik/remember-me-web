import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CARD, cardFit, cardLayout, cardPad, COMMUNITY_PHOTO, COMMUNITY_ROOMY, COMMUNITY_SEAL, LINKED_HEARTS, paintEmptySlot, paintSeal, photoFrameSize,
  SEAL, SEAL_DROP, sealRoom, sealSize, sealSpots, sheetTop, signSpot, SPOT_PHOTO, SPOT_SIGNS, spotKind, WAX, type SealId, type SpotKind,
} from '../app/canvas/frameCard.ts'
import { GLYPHS } from '../app/shared/glyphs.ts'
import { TAG_STYLE } from '../app/shared/tags.ts'

const whole = (css: number, dpr: number) => Math.abs(css * dpr - Math.round(css * dpr)) < 1e-9

test('a wide screen: the card is as wide as the panel, left of its bookmarks, under the header', () => {
  const l = cardLayout(1440, 900)
  assert.deepEqual([l.k, l.w, l.left, l.top, l.phone], [4, 106, 1440 - 82 - 424, 84, false])
  assert.equal(l.maxH, Math.floor((900 - 84 - 88) / 4))
  // Seals hang below it: room for them is kept under the folio.
  const s = cardLayout(1440, 900, 1, false, SEAL_DROP)
  assert.ok((84 + s.maxH * s.k) + SEAL_DROP * s.k <= 900 - 16, String(s.maxH))
  // A short screen: smaller art pixels, the same width.
  const short = cardLayout(1280, 680)
  assert.equal(short.k, 3)
  assert.ok(Math.abs(short.w * short.k - CARD.widthPx) < short.k)
  // Windows at 125 % and 150 %: the left edge on a whole device pixel, the pixels square.
  for (const dpr of [1.25, 1.5]) {
    const d = cardLayout(1536.8, 864, dpr)
    assert.ok(whole(d.left, dpr), `${dpr}: ${d.left}`)
    assert.ok(whole(d.k, dpr), `${dpr}: ${d.k}`)
  }
})

test('a phone: a sheet across the screen, its top below the header', () => {
  for (const [vw, vh, dpr] of [[390, 844, 3], [360, 640, 2], [430, 932, 3], [320, 568, 2]] as const) {
    const l = cardLayout(vw, vh, dpr, true)
    assert.ok(l.w * l.k <= vw - 6 && l.w * l.k > vw - 6 - l.k, `${vw}: ${l.w} × ${l.k}`)
    assert.ok(whole(l.left, dpr), `${vw}: left ${l.left}`)
    const top = sheetTop(l, l.maxH, vh, dpr)
    assert.ok(top >= CARD.phoneMinTop - l.k, `${vw}: the tallest sheet starts at ${top}`)
    assert.ok(whole(top, dpr))
    // Its front edge just past the bottom of the screen.
    assert.ok(Math.abs((vh - top) / l.k - (l.maxH - CARD.phoneUnder)) < 1, `${vw}`)
    assert.ok((l.w - 2 * CARD.side) * l.k >= 250, `${vw}: room for the words`)
  }
})

test('the photo is as big as it can be; a short screen shrinks it, then the words scroll', () => {
  const l = cardLayout(1440, 900)
  const few = cardFit(l, 300)
  assert.equal(few.photo, CARD.photo.max)
  assert.equal(few.h, CARD.top + Math.ceil(300 / 4) + CARD.photo.max + 2 * CARD.rail + CARD.bottom)
  // Longer words: the photo gives way so it all fits.
  const more = cardFit(l, 400)
  assert.ok(more.photo < CARD.photo.max && more.photo >= CARD.photo.min, String(more.photo))
  assert.ok(more.h <= l.maxH)
  assert.ok(CARD.top + 400 / 4 + more.photo + 2 * CARD.rail + CARD.bottom <= l.maxH + 1e-9)
  // Never smaller than its smallest: past that the folio stops growing and scrolls.
  const lots = cardFit(l, 2000)
  assert.equal(lots.photo, CARD.photo.min)
  assert.equal(lots.h, l.maxH)
  // A phone: its own sizes, and the safe area at the bottom adds to the sheet.
  const p = cardLayout(390, 844, 3, true)
  const plain = cardFit(p, 300)
  assert.equal(plain.photo, CARD.photo.phoneMax)
  const safe = cardFit(p, 300, 34)
  assert.equal(safe.h - plain.h, Math.ceil(34 / p.k))
  assert.equal(cardPad(p, 34).bottom, CARD.phoneBottom + Math.ceil(34 / p.k))
})

test('seals: a row in the middle; wide screens hang them from under the page, a phone stands them up', () => {
  const W = 106, H = 160
  for (let n = 1; n <= 6; n++) {
    const s = sealSpots(n, W, H, false)
    assert.equal(s.length, n)
    const left = s[0]!.x, right = s[n - 1]!.x + SEAL.w
    assert.ok(left >= 2 && right <= W - 2, `${n}: ${left}..${right}`)
    assert.ok(Math.abs((left + right) / 2 - W / 2) <= 1, `${n}: centred`)
    for (const x of s) {
      // From under the page (it ends 11 rows above the bottom) to below the folio.
      assert.ok(x.y < H - 11 && x.y + x.h > H, `${n}`)
      assert.ok(x.y + x.h - H <= SEAL_DROP)
      assert.equal(x.h, x.len + SEAL.wax + 4)
      assert.equal(x.edge, H - 1 - x.y)
    }
  }
  assert.ok(new Set(sealSpots(3, W, H, false).map((x) => x.h)).size === 3, 'each hangs a little differently')
  for (const x of sealSpots(3, 128, 150, true)) {
    assert.ok(x.y < 0 && x.y + x.h === 6, 'standing above the sheet, its foot under the page')
    assert.equal(x.h, x.len + SEAL.wax)
  }
  assert.deepEqual(sealSpots(0, W, H, false), [])
})

test('on a short laptop screen the seals keep clear of the belt in the corner', () => {
  // 1440 × 900: the card ends high enough, the seals hang above the belt.
  const big = cardLayout(1440, 900, 1, false, SEAL_DROP)
  assert.equal(sealRoom(big, 147, 1440, 900), big.w)
  // 1366 × 768, the card as tall as it may be: the seals reach down beside the belt.
  const l = cardLayout(1366, 768, 1, false, SEAL_DROP)
  const room = sealRoom(l, l.maxH, 1366, 768)
  assert.ok(room < l.w, String(room))
  const beltLeft = 1366 - 16 - 42 * 4
  for (let n = 1; n <= 4; n++) {
    const s = sealSpots(n, l.w, l.maxH, false, room)
    const right = s[n - 1]!.x + SEAL.w
    assert.ok(l.left + right * l.k <= beltLeft - 4, `${n}: ${right}`)
    assert.ok(s[0]!.x >= 2)
  }
  // One or two seals still hang in the middle.
  const one = sealSpots(1, l.w, l.maxH, false, room)[0]!
  assert.ok(Math.abs(one.x + SEAL.w / 2 - l.w / 2) <= 1)
  // A phone: no belt beside the sheet.
  const p = cardLayout(390, 844, 3, true, SEAL_DROP)
  assert.equal(sealRoom(p, 160, 390, 844, 3), p.w)
})

test('every tag and the heart has its wax and glyph', () => {
  const ids = [...Object.keys(TAG_STYLE), 'heart'] as SealId[]
  for (const id of ids) {
    assert.ok(WAX[id], id)
    assert.equal(WAX[id].ribbon.length, 3, id)
    assert.equal(GLYPHS[id].length, 7, id)
  }
  assert.deepEqual(photoFrameSize(50), { w: 50 + 2 * CARD.rail + 2, h: 50 + 2 * CARD.rail + 3 })
})

test('a community\'s seal: one, bigger, in the middle; on a phone by the sheet\'s left end', () => {
  assert.equal(sealSize('community'), COMMUNITY_SEAL)
  assert.equal(sealSize('founder'), SEAL)
  assert.equal(sealSize(), SEAL)
  const W = 106, H = 160
  const [s] = sealSpots(1, W, H, false, W, COMMUNITY_SEAL)
  assert.ok(Math.abs(s!.x + COMMUNITY_SEAL.w / 2 - W / 2) <= 1, 'centred')
  assert.ok(s!.y + s!.h > H && s!.y + s!.h - H <= COMMUNITY_SEAL.drop)
  const [p] = sealSpots(1, 128, 150, true, 128, COMMUNITY_SEAL)
  assert.equal(p!.x, COMMUNITY_SEAL.aside)
  assert.equal(p!.y + p!.h, 6, 'its foot under the page')
  // Room for it is kept under the folio.
  const l = cardLayout(1440, 900, 1, false, COMMUNITY_SEAL.drop, COMMUNITY_ROOMY)
  assert.ok(l.top + (l.maxH + COMMUNITY_SEAL.drop) * l.k <= 900 - 16)
  // Two hearts linked: one raised, one pressed in, symmetrical enough to fit inside the groove.
  const w = LINKED_HEARTS[0]!.length
  for (const row of LINKED_HEARTS) assert.match(row, new RegExp(`^[.o#]{${w}}$`))
  assert.ok(Math.hypot(w / 2, 1) < COMMUNITY_SEAL.r - 1.2 && w % 2 === 1)
  // Painted: both hearts are there, nothing outside its canvas.
  const at = new Map<string, string>()
  let fill = ''
  const ctx = {
    canvas: { width: COMMUNITY_SEAL.w, height: s!.h },
    clearRect() {},
    set fillStyle(v: string) { fill = v },
    get fillStyle() { return fill },
    fillRect(x: number, y: number) { at.set(`${x},${y}`, fill) },
    getImageData: () => ({ data: new Uint8ClampedArray(COMMUNITY_SEAL.w * s!.h * 4) }),
    putImageData() {},
  } as unknown as CanvasRenderingContext2D
  paintSeal(ctx, 'community', s!, false)
  const count = (c: string) => [...at.values()].filter((v) => v === c).length
  const cells = (ch: string) => LINKED_HEARTS.join('').split(ch).length - 1
  assert.equal(count(WAX.community.deep), cells('#'))
  assert.equal(count(WAX.community.hi), cells('o') + 3, 'and the light on the rim')
  for (const k of at.keys()) {
    const [x, y] = k.split(',').map(Number) as [number, number]
    assert.ok(x >= 0 && y >= 0 && x < COMMUNITY_SEAL.w && y < s!.h, k)
  }
})

test('a community\'s card: smaller art pixels on a laptop, so all of it fits', () => {
  // Its words and buttons with two lines about it, 3 px a pixel.
  const l = cardLayout(1366, 768, 1, false, COMMUNITY_SEAL.drop, COMMUNITY_ROOMY)
  assert.equal(l.k, 3)
  assert.equal(cardLayout(1366, 768, 1, false, SEAL_DROP).k, 4, 'a frame\'s card is as it was')
  assert.equal(cardLayout(1440, 900, 1, false, COMMUNITY_SEAL.drop, COMMUNITY_ROOMY).k, 4)
  const fit = cardFit(l, 340, 0, COMMUNITY_PHOTO)
  assert.ok(fit.photo >= COMMUNITY_PHOTO.min && fit.h <= l.maxH)
  assert.ok(CARD.top + 340 / 3 + fit.photo + 2 * CARD.rail + CARD.bottom <= l.maxH + 1e-9, 'nothing to scroll')
})

test('a free cell\'s card: the empty frame is smaller than a photo\'s, and shrinks on a short screen too', () => {
  const l = cardLayout(1440, 900)
  const few = cardFit(l, 260, 0, SPOT_PHOTO)
  assert.equal(few.photo, SPOT_PHOTO.max)
  assert.equal(few.h, CARD.top + Math.ceil(260 / 4) + SPOT_PHOTO.max + 2 * CARD.rail + CARD.bottom)
  assert.ok(SPOT_PHOTO.max < CARD.photo.min, 'nothing hangs in it yet')
  assert.equal(cardFit(l, 2000, 0, SPOT_PHOTO).photo, SPOT_PHOTO.min)
  const p = cardLayout(390, 844, 3, true)
  assert.equal(cardFit(p, 260, 0, SPOT_PHOTO).photo, SPOT_PHOTO.phoneMax)
  // A photo's card is as it was.
  assert.deepEqual(cardFit(l, 300), cardFit(l, 300, 0, CARD.photo))
})

test('a free cell\'s card says the ring is closed first, then that someone is paying, else that it is free', () => {
  assert.equal(spotKind(false, false), 'closed')
  assert.equal(spotKind(false, true), 'closed')
  assert.equal(spotKind(true, true), 'held')
  assert.equal(spotKind(true, false), 'free')
})

test('the empty frame\'s signs: whole sprites, one path per colour, in the middle of the smallest opening', () => {
  for (const kind of ['free', 'held', 'closed'] as SpotKind[]) {
    const { rows, colors } = SPOT_SIGNS[kind]
    const w = rows[0]!.length
    for (const row of rows) {
      assert.equal(row.length, w, kind)
      for (const ch of row) assert.ok(ch === '.' || colors[ch], `${kind}: ${ch}`)
    }
    // The card draws one path per colour, keyed by it.
    const fills = Object.values(colors)
    assert.equal(new Set(fills).size, fills.length, kind)
    // A clear art pixel at least all round, however small the frame gets.
    for (const opening of [SPOT_PHOTO.min, SPOT_PHOTO.phoneMin]) {
      const s = signSpot(opening + 2, SPOT_SIGNS[kind])
      assert.ok(s.x >= 2 && s.y >= 2, `${kind}: ${s.x}, ${s.y}`)
      assert.ok(s.x + s.w <= opening && s.y + s.h <= opening, `${kind}: ${s.x + s.w}, ${s.y + s.h}`)
    }
  }
  // The heart in a 28-pixel opening: the ground starts an art pixel under the rails.
  assert.deepEqual(signSpot(30, SPOT_SIGNS.free), { x: 8, y: 9, w: 13, h: 11 })
})

test('the empty frame\'s ground: set back, its top and left in shadow; a closed ring hatched', () => {
  const paint = (kind: SpotKind, n: number) => {
    const at = new Map<string, string>()
    let fill = ''
    const ctx = {
      canvas: { width: n, height: n },
      clearRect() {},
      set fillStyle(v: string) { fill = v },
      get fillStyle() { return fill },
      fillRect(x: number, y: number) { at.set(`${x},${y}`, fill) },
    } as unknown as CanvasRenderingContext2D
    paintEmptySlot(ctx, n, kind)
    return at
  }
  const n = 30
  const free = paint('free', n)
  assert.equal(free.size, n * n, 'every art pixel')
  assert.equal(free.get('5,1'), '#0A0407', 'the top edge in deep shadow')
  assert.equal(free.get('1,5'), '#0A0407', 'the left edge too')
  assert.equal(free.get(`5,${n - 2}`), '#2C1820', 'the bottom edge caught by the light')
  const closed = paint('closed', n)
  assert.equal(closed.get('12,12'), '#1A1015', 'a hatch line')
  assert.equal(closed.get('12,13'), '#120A0E', 'between the lines')
  assert.deepEqual(paint('free', n), free, 'the same grain every time')
})
