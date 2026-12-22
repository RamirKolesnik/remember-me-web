import { test } from 'node:test'
import assert from 'node:assert/strict'
import { onPlane, paintBeam } from '../app/canvas/stage.ts'

test('onPlane: the cell under the view is the anchor; the wall turns round it', () => {
  const geo = { AX: 1000, AY: 1600 }
  const view = { cx: 400, cy: 400, s: 10, theta: 0 }
  assert.deepEqual(onPlane(geo, view, 400, 400), { x: 1000, y: 1600 })
  assert.deepEqual(onPlane(geo, view, 403, 398), { x: 1030, y: 1580 })
  // Turned a quarter back: a cell to the right of the view lies straight ahead, up the plane.
  const q = onPlane(geo, { ...view, theta: -Math.PI / 2 }, 405, 400)
  assert.ok(Math.abs(q.x - 1000) < 1e-9 && Math.abs(q.y - 1550) < 1e-9)
})

/** A 2D context that records what is drawn. */
function recorder() {
  const calls: { name: string; args: unknown[] }[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name]
      if (name === 'createLinearGradient') return () => ({ addColorStop() {} })
      return (...args: unknown[]) => { calls.push({ name, args }) }
    },
    set(target, name: string, value) {
      target[name] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const fills = () => calls.filter((c) => c.name === 'fillRect').map((c) => c.args)
  return { ctx, calls, fills }
}

test('paintBeam: pixel columns of light and the sparks rising in it, the same at the same moment', () => {
  const at = (t: number) => {
    const r = recorder()
    paintBeam(r.ctx, 64, 400, 2, t)
    return r
  }
  const a = at(1000)
  assert.equal(a.calls.filter((c) => c.name === 'clearRect').length, 1)
  // 16 columns of 4 px, 16 sparks.
  assert.equal(a.fills().length, 32)
  assert.deepEqual(at(1000).fills(), a.fills())
  assert.notDeepEqual(at(1500).fills().slice(16), a.fills().slice(16))
  // Every spark is a whole 4 px pixel inside the pillar.
  for (const [x, y, w, h] of a.fills().slice(16) as number[][]) {
    assert.deepEqual([w, h], [4, 4])
    assert.ok(x! >= 0 && x! + 4 <= 64 && y! % 4 === 0 && y! <= 400)
  }
})
