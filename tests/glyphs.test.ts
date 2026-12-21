import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GLYPHS } from '../app/shared/glyphs.ts'
import { FILTER_TAGS, framePills, TAG_STYLE } from '../app/shared/tags.ts'
import { HEART } from '../app/shared/wall.ts'

test('every tag, My frames and the heart have a 7×7 pixel glyph', () => {
  for (const id of [...Object.keys(TAG_STYLE), 'mine', 'heart']) {
    const rows = GLYPHS[id as keyof typeof GLYPHS]
    assert.ok(rows, id)
    assert.equal(rows.length, 7, id)
    for (const row of rows) assert.match(row, /^[#.]{7}$/, id)
    assert.ok(rows.join('').includes('#'), id)
  }
  for (const id of FILTER_TAGS) assert.ok(GLYPHS[id], id)
})

test('a frame wears its zone first, then its tags, each with its glyph', () => {
  const pills = framePills({ number: 777, x: 400, y: 400, size: 1 }, null)
  assert.equal(pills[0]!.key, 'zone')
  assert.equal(pills[0]!.tag, null)
  const founder = pills.find((p) => p.key === 'founder')
  assert.ok(founder)
  assert.equal(founder.tag, 'founder')
  assert.equal(founder.filter, 'founder')
  assert.ok(pills.some((p) => p.tag === 'lucky'), '777 is a lucky number')
  const heart = framePills({ number: 1, x: HEART.x, y: HEART.y, size: HEART.size }, null)
  assert.equal(heart[0]!.key, 'heart')
})
