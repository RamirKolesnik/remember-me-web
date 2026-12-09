import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PIXEL_ICONS, SMALL_ICONS, pixelPath, pixelSize } from '../app/shared/pixelIcons.ts'

test('every icon is a Pixelarticons path on the 24×24 grid', () => {
  for (const [name, d] of Object.entries(PIXEL_ICONS)) {
    assert.match(d, /^M[\d\sMmHhVvZz.,-]+$/, name)
    // Every absolute coordinate stays inside the grid.
    for (const n of d.match(/-?\d+(\.\d+)?/g) ?? []) assert.ok(Math.abs(Number(n)) <= 24, `${name}: ${n}`)
  }
})

test('small icons are 12×12 bitmaps of # and ., each for a known icon', () => {
  for (const [name, rows] of Object.entries(SMALL_ICONS)) {
    assert.ok(name in PIXEL_ICONS, name)
    assert.equal(rows!.length, 12, name)
    for (const row of rows!) assert.match(row, /^[#.]{12}$/, name)
  }
})

test('pixelPath draws one square per lit pixel', () => {
  assert.equal(pixelPath(['#.', '.#']), 'M0 0h1v1h-1zM1 1h1v1h-1z')
})

test('sizes snap to the 12-pixel grid', () => {
  assert.equal(pixelSize(16), 12)
  assert.equal(pixelSize(18), 24)
  assert.equal(pixelSize(24), 24)
  assert.equal(pixelSize(4), 12)
})
