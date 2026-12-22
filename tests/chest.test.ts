import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHEST, chestPixels, chestPlan, GIFT_COLOR, gridPaths, wallChestArt } from '../app/canvas/chest.ts'

const SIZES = [10, 16, 20, 24, 31, 34, 40, 44, 50, 52]

test('the chest: its front an odd width, so the ribbon and the seal sit on its middle column; an even n, its side in shadow', () => {
  for (const n of SIZES) {
    const p = chestPlan(n)
    assert.equal(p.w % 2, 1, `${n}: odd front`)
    assert.equal(p.w, n % 2 === 0 ? n - 1 : n, `${n}: the side, a column`)
    assert.ok(Number.isInteger(p.cx), `${n}`)
    assert.equal(p.ribbonX + (p.ribbonW - 1) / 2, p.cx, `${n}: ribbon centred`)
    assert.equal(p.ribbonW % 2, 1, `${n}`)
    // The lid over the body, the band over the seam.
    assert.ok(p.band >= 1 && p.seam - p.band > 1 && p.seam < n - 3, `${n}: lid over body`)
    // The lid's planks closer together towards the top; the body's in order, under the seam.
    if (p.lidLines.length === 2) assert.ok(p.lidLines[0]! < p.lidLines[1]! - p.lidLines[0]!, `${n}: the dome's planks`)
    for (const y of p.lidLines) assert.ok(y > 0 && y < p.seam - p.band - 1, `${n}: lid line ${y}`)
    for (const y of p.gaps) assert.ok(y > p.seam + 1 && y < n - 2, `${n}: gap ${y}`)
    // The straps mirror each other round the middle, wood between them and the ribbon.
    if (p.straps.length) {
      const [l, r] = p.straps as [number, number]
      assert.equal(p.cx - l, r + p.strapW - 1 - p.cx, `${n}: straps mirrored`)
      assert.ok(l >= 1, `${n}: wood outside the straps`)
      assert.ok(l + p.strapW <= p.ribbonX - 1 && r >= p.ribbonX + p.ribbonW + 1, `${n}: wood between the straps and the ribbon`)
    }
  }
  // A small chest has no straps; from 24 it gets rivets and the ribbon's ends.
  assert.deepEqual(chestPlan(10).straps, [])
  assert.equal(chestPlan(20).big, false)
  assert.equal(chestPlan(24).big, true)
})

test('the chest fills its square: n × n, every pixel chest, the same every time', () => {
  const colours = new Set<string>([CHEST.line, ...Object.values(CHEST.wood), ...Object.values(CHEST.pewter), ...Object.values(CHEST.ribbon), ...Object.values(CHEST.wax)])
  for (const n of SIZES) {
    const g = chestPixels(n)
    assert.equal(g.length, n)
    assert.ok(g.every((row) => row.length === n && row.every((c) => colours.has(c))), `${n}: every pixel the chest's`)
    assert.deepEqual(chestPixels(n), g, `${n}: same grain`)
    const p = chestPlan(n)
    // Lit at the top left; the base's row in shadow, the side's column too.
    assert.equal(g[0]![0], CHEST.wood.hi, `${n}: top left`)
    assert.ok(g[n - 1]!.every((c) => c === CHEST.wood.deep), `${n}: base`)
    if (p.w < n) assert.equal(g[1]![n - 1], CHEST.wood.deep, `${n}: side`)
    // The seam's line from edge to edge; the seal on it, in the middle: wax.
    assert.equal(g[p.seam]![0], CHEST.line, `${n}: seam`)
    assert.equal(g[p.seam]![n - 1], CHEST.line, `${n}: seam`)
    assert.ok((Object.values(CHEST.wax) as string[]).includes(g[p.seam]![p.cx]!), `${n}: seal ${g[p.seam]![p.cx]}`)
    // The ribbon over the top of the lid.
    assert.ok((Object.values(CHEST.ribbon) as string[]).includes(g[0]![p.cx]!), `${n}: ribbon`)
    // The straps' pewter from the top.
    for (const x of p.straps) assert.equal(g[0]![x], CHEST.pewter.hi, `${n}: strap at ${x}`)
  }
})

test('the chest as SVG paths: every pixel drawn once, in its colour', () => {
  for (const n of [10, 20, 44]) {
    const g = chestPixels(n)
    const area = new Map<string, number>()
    for (const row of g) for (const c of row) area.set(c, (area.get(c) ?? 0) + 1)
    const paths = gridPaths(g)
    assert.equal(paths.length, area.size, `${n}: one path per colour`)
    for (const { fill, d } of paths) {
      const runs = [...d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)]
      assert.equal(runs.map((r) => r[0]).join(''), d, `${n} ${fill}: only runs`)
      assert.equal(runs.reduce((a, r) => a + Number(r[3]), 0), area.get(fill), `${n} ${fill}: its pixels`)
    }
  }
})

test('the wall: 20 art pixels across a cell, 40 zoomed far in, 10 in a small one; far out, a square of the red wood', () => {
  assert.equal(wallChestArt(240), 40)
  assert.equal(wallChestArt(160), 40)
  assert.equal(wallChestArt(159), 20)
  assert.equal(wallChestArt(80), 20)
  assert.equal(wallChestArt(20), 20)
  assert.equal(wallChestArt(19.5), 10)
  assert.equal(wallChestArt(6), 10)
  assert.match(GIFT_COLOR, /^#[0-9A-F]{6}$/)
})
