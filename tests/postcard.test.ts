import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CARD, photoFrameSize } from '../app/canvas/frameCard.ts'
import { POSTCARD, postcardLayout, storyWide } from '../app/canvas/postcard.ts'
import { drawDemoStory } from '../app/canvas/demoStory.ts'

const whole = (css: number, dpr: number) => Math.abs(css * dpr - Math.round(css * dpr)) < 1e-9

test('a wide screen: the folio in the middle, the picture as big as fits', () => {
  for (const [vw, vh, dpr] of [[1440, 900, 1], [1920, 1080, 1], [1366, 768, 1], [1536.8, 864, 1.25], [1280, 640, 1], [730, 900, 2], [1024, 420, 2]] as const) {
    const l = postcardLayout(vw, vh, dpr)
    const at = `${vw}×${vh}`
    assert.ok(whole(l.k, dpr) && whole(l.left, dpr) && whole(l.top, dpr), at)
    assert.ok(l.left >= 0 && l.top >= POSTCARD.marginPx - 1, `${at}: ${l.left}, ${l.top}`)
    assert.ok(l.left + l.w * l.k <= vw + 1, at)
    assert.ok(Math.abs(l.pic.w / l.pic.h - 9 / 16) < 0.01, at)
    assert.ok(l.pic.h >= POSTCARD.tall.min && l.pic.h <= POSTCARD.tall.max, `${at}: ${l.pic.h}`)
    // The words keep their column beside the picture.
    const words = l.w - 2 * l.pad.side - l.pic.w - 2 * CARD.rail - POSTCARD.gap
    assert.ok(words * l.k >= POSTCARD.wordsPx, at)
  }
  assert.equal(postcardLayout(1440, 900).pic.h, POSTCARD.tall.max)
  // The picture sits whole on the page.
  const l = postcardLayout(1366, 768)
  assert.equal(l.h, l.pad.top + l.pic.h + 2 * CARD.rail + l.pad.bottom)
})

test('a phone: a sheet from the bottom, the picture over the words', () => {
  for (const [vw, vh, dpr] of [[390, 844, 3], [360, 640, 2], [430, 932, 3], [320, 568, 2]] as const) {
    const l = postcardLayout(vw, vh, dpr, true, 220, 0)
    const at = `${vw}×${vh}`
    assert.ok(l.top >= POSTCARD.phoneMinTop - 1, `${at}: ${l.top}`)
    assert.ok(Math.abs(l.top + (l.h - CARD.phoneUnder) * l.k - vh) < 1, `${at}: its front edge past the bottom`)
    assert.ok(l.pic.w + 2 * CARD.rail <= l.w - 2 * l.pad.side, at)
    assert.ok(l.pic.h >= POSTCARD.phoneTall.min, at)
  }
  // Longer words or a home bar: the picture gives way, the sheet does not grow past the screen.
  const few = postcardLayout(390, 700, 3, true, 180, 0)
  const more = postcardLayout(390, 700, 3, true, 260, 0)
  const bar = postcardLayout(390, 700, 3, true, 180, 34)
  assert.ok(more.pic.h < few.pic.h && bar.pic.h < few.pic.h)
  assert.ok(more.top >= POSTCARD.phoneMinTop - 1 && bar.top >= POSTCARD.phoneMinTop - 1)
})

test('the pewter frame fits a picture that is not square', () => {
  assert.deepEqual(photoFrameSize(50), photoFrameSize(50, 50))
  assert.deepEqual(photoFrameSize(storyWide(144), 144), { w: 81 + 12 + 2, h: 144 + 12 + 3 })
})

test('the demo picture: the words of the card, the initials without a photo', async () => {
  const said: string[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k === 'fillText' ? (s: string) => said.push(s)
      : k === 'measureText' ? (s: string) => ({ width: s.length * 40 })
        : k === 'getImageData' ? () => ({ data: [] })
          : k === 'canvas' ? { width: 1, height: 1 } : t[k as string] ?? (() => {})),
    set: (t, k, v) => { t[k as string] = v; return true },
  }) as unknown as CanvasRenderingContext2D
  Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) } })
  await drawDemoStory(ctx, {
    number: 4812, x: 512, y: 440, size: 1, name: 'Alexandra Konstantinopolskaya', color: '#345678', ink: '#ffffff', initials: 'AK',
    zone: 'Chambers', tags: [], photo: null, site: 'localhost:3000',
  })
  for (const s of ['AK', "I'm heartbeat", '#4,812', 'Alexandra', 'Konstantinopolskaya', 'Chambers · Cell (512, 440)', 'On the wall. Forever.', 'The Living Wall · localhost:3000']) assert.ok(said.includes(s), s)
})
