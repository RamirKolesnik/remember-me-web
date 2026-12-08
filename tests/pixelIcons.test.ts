import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PIXEL_ICONS, pixelPath, pixelSize } from '../app/shared/pixelIcons.ts'

test('every icon is a 12×12 bitmap of # and .', () => {
  for (const [name, rows] of Object.entries(PIXEL_ICONS)) {
    assert.equal(rows.length, 12, name)
    for (const row of rows) assert.match(row, /^[#.]{12}$/, name)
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
