/**
 * The flight's layer: the drop of blood on its way, the way it lit, the ring
 * of the arrival and the finale on top of the frame (a birth out of the light,
 * a gift's lid flying off). State and timing: canvas/flight.ts.
 * Covered by tests/canvasFlight.test.ts.
 */
import { pointAt, routeUpTo } from '../../shared/flight.ts'
import { BLOOD, drawGiftBox, GIFT_RIBBON, roundRectPath } from '../art.ts'
import { clamp, cruise, wayAt } from '../motion.ts'
import { ARRIVE_MS, FINALE_MS, type Arrival, type Flight } from '../flight.ts'
import type { Scene } from './scene.ts'

/** The drop, the way it lit, the ring of the arrival and the finale on top of the frame. */
export function drawFlight(ctx: CanvasRenderingContext2D, sc: Scene, f: Flight | null, a: Arrival | null, now: number) {
  if (!f && !a) return
  const { s, sx, sy } = sc
  const route = f ? f.route : a!.route
  let l = 0, fade = 1, dropR = 0
  if (f) {
    const t = now - f.t0
    if (t >= f.beatEnd) l = wayAt(f, cruise(Math.min(1, (t - f.beatEnd) / Math.max(1, f.bEnd - f.beatEnd)))) * route.length
    // The drop swells out of the heart on its beat (after a falling drop's impulse).
    const swell = f.fall ? f.fallEnd + (f.beatEnd - f.fallEnd) * 0.45 : f.aEnd
    dropR = t < swell ? 0 : Math.min(1, (t - swell) / (f.beatEnd - swell))
  } else {
    l = route.length
    fade = 1 - (now - a!.at) / ARRIVE_MS
    if (fade <= 0) return
  }
  const w = clamp(s * 0.12, 3, 6)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (l > 0) {
    const way = routeUpTo(route, l)
    ctx.beginPath()
    ctx.moveTo(sx(way[0]!), sy(way[1]!))
    for (let i = 2; i < way.length; i += 2) ctx.lineTo(sx(way[i]!), sy(way[i + 1]!))
    // The way the blood has come: a deep red line, darker than the blood itself.
    ctx.shadowColor = 'rgba(200, 30, 50, 0.6)'
    ctx.shadowBlur = 8
    ctx.strokeStyle = `rgba(185, 28, 44, ${0.85 * fade})`
    ctx.lineWidth = w
    ctx.stroke()
    ctx.shadowBlur = 0
  }
  // The drop: the same blood that runs from the heart when it is tapped,
  // burgundy at the tail to scarlet at the head (owner, 09.12.2026), swelling
  // out of the heart on its beat.
  // (During the game the drop has become the little heart at the frame.)
  if (f && dropR > 0 && !f.sync) {
    const len = Math.max(7 * s, 64) * (0.35 + 0.65 * dropR)
    const bw = clamp(s * 0.2, 4, 10)
    ctx.lineCap = 'butt'
    for (const [share, rgb, al] of BLOOD) {
      const piece = routeUpTo(route, l, Math.max(0, l - (len * share) / s))
      if (piece.length < 4) continue
      ctx.beginPath()
      ctx.moveTo(sx(piece[0]!), sy(piece[1]!))
      for (let i = 2; i < piece.length; i += 2) ctx.lineTo(sx(piece[i]!), sy(piece[i + 1]!))
      ctx.strokeStyle = `rgba(${rgb}, ${al})`
      ctx.lineWidth = bw * (1 + 0.6 * (1 - share))
      ctx.stroke()
    }
    // At the very start it is still a bead at the heart's edge.
    if (l < 0.5) {
      const p = pointAt(route, 0)
      ctx.fillStyle = 'rgb(245, 62, 62)'
      const r = bw * 0.8 * dropR
      ctx.fillRect(sx(p.x) - r, sy(p.y) - r, 2 * r, 2 * r)
    }
  }
  ctx.restore()

  if (!a) return
  const age = (now - a.at) / 1000
  const size = Math.max(a.size * s, 4)
  const px = sx(a.x), py = sy(a.y), fcx = px + size / 2, fcy = py + size / 2
  ctx.save()
  // The ring of the arrival, and a bright rim that fades.
  if (age < 1.2) {
    const k = age / 1.2
    ctx.beginPath()
    ctx.arc(fcx, fcy, size / 2 + k * 160, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 120, 140, ${0.8 * (1 - k)})`
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
  ctx.shadowBlur = 16
  ctx.strokeStyle = `rgba(255, 226, 220, ${fade})`
  ctx.lineWidth = 2.5
  roundRectPath(ctx, px - 2, py - 2, size + 4, size + 4, 0)
  ctx.stroke()
  ctx.restore()

  const k = (now - a.at) / (FINALE_MS[a.finale] || 1)
  if (a.finale === 'birth' && k < 1) {
    // Light that the photo comes out of.
    ctx.save()
    ctx.globalAlpha = 1 - k
    ctx.shadowColor = 'rgba(255, 230, 200, 1)'
    ctx.shadowBlur = 30 * (1 - k)
    ctx.fillStyle = '#FFF4E6'
    const g = size * (1 - 0.4 * k)
    roundRectPath(ctx, fcx - g / 2, fcy - g / 2, g, g, 0)
    ctx.fill()
    ctx.restore()
  } else if (a.finale === 'unwrap' && k < 1) {
    // The lid flies up and away, turning, and the photo shows under it.
    const e = 1 - (1 - k) ** 2
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - k * 1.2)
    ctx.translate(fcx + e * size * 0.25, fcy - e * size * 1.1)
    ctx.rotate(e * 0.6)
    const g = size * (1 + 0.25 * e)
    drawGiftBox(ctx, -g / 2, -g / 2, g, Math.min(3, g / 8))
    ctx.restore()
    // Gold sparks from the box.
    ctx.save()
    ctx.fillStyle = GIFT_RIBBON
    ctx.globalAlpha = 1 - k
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3
      const r = size * 0.4 + e * (40 + (i % 3) * 18)
      ctx.beginPath()
      ctx.arc(fcx + Math.cos(ang) * r, fcy + Math.sin(ang) * r, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}
