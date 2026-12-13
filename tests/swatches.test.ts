import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAIN_SWATCHES, swatchOf, ZONE_SWATCHES } from '../app/shared/swatches.ts'
import { ZONES } from '../app/shared/wall.ts'

const lum = (hex: string) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0)
const near = (a: string, b: string, k: number) =>
  [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= Math.ceil(255 * k))

test('every zone has a swatch, lighter towards the heart', () => {
  for (const z of ZONES) assert.ok(ZONE_SWATCHES[z.id], `zone ${z.id}`)
  const l = PLAIN_SWATCHES.map(([fill]) => lum(fill))
  for (let i = 1; i < l.length; i++) assert.ok(l[i]! < l[i - 1]!, `zone ${i + 1} darker than zone ${i}`)
})

test('a frame takes its zone tone, a little lighter or darker by its id', () => {
  for (const z of ZONES) {
    const [fill, ink] = ZONE_SWATCHES[z.id]!
    for (let id = 1; id <= 50; id++) {
      const [c, k] = swatchOf(id, z.min, z.min)
      assert.ok(near(c, fill, 0.045), `${c} near ${fill}`)
      assert.equal(k, ink)
    }
  }
})

test('neighbours differ, and the same frame always gets the same swatch', () => {
  const shades = new Set<string>()
  for (let id = 1; id <= 100; id++) shades.add(swatchOf(id, 500, 500)[0])
  assert.ok(shades.size > 5)
  assert.deepEqual(swatchOf(42, 500, 500), swatchOf(42, 500, 500))
})

test('a big frame takes the zone of its middle cell', () => {
  // A 4×4 frame whose corner is just outside Chambers but whose middle is inside.
  const z1 = ZONES[0]!
  const [fill] = swatchOf(1, z1.min - 1, z1.min - 1, 4)
  assert.ok(near(fill, ZONE_SWATCHES[1]![0], 0.045))
})
