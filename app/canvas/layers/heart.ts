/**
 * The heart and what comes out of it: the pixel heart with its glow, its
 * owner's locket, the drop that falls onto it after a purchase, blood down the
 * vessels, the explosion's drops and flash, the red edge of a long hold.
 * The layers only read; the component keeps the state (beats, blood, drops)
 * and drops what is spent (bloodSpent, dropSpent with prune from scene.ts).
 * Covered by tests/layers.test.ts.
 */
import { HEART, HEART_ART, HEART_COLORS, isHeartGlow } from '../../shared/wall.ts'
import { frameAccent } from '../../shared/tags.ts'
import type { WallFrame } from '../../composables/useWall.ts'
import { BLOOD, DROP_PX, dropImage } from '../art.ts'
import { clamp } from '../motion.ts'
import { clipOpen, LOCKET, type Scene } from './scene.ts'
import { VESSEL_REACH, VESSELS, vesselOnScreen, vesselPx } from './grid.ts'

/** Gold: the locket, and the heartbeat of a frame this visitor just bought. */
export const MINE_COLOR = '#FFD27A'

// The heart is pixel art, one pixel per cell: drawn once into a small canvas
// (its glow into another) and scaled up without smoothing, so it stays crisp.
let heartImgs: { art: HTMLCanvasElement; glow: HTMLCanvasElement } | null = null
export function heartImages() {
  if (heartImgs) return heartImgs
  const art = document.createElement('canvas')
  art.width = HEART.w
  art.height = HEART.h
  const a = art.getContext('2d')!
  HEART_ART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = HEART_COLORS[row[i]!]
      if (!c) continue
      a.fillStyle = c
      a.fillRect(i, j, 1, 1)
    }
  })
  const glow = document.createElement('canvas')
  glow.width = HEART.w + 2
  glow.height = HEART.h + 2
  const g = glow.getContext('2d')!
  g.fillStyle = '#E5453A'
  for (let j = -1; j <= HEART.h; j++) {
    for (let i = -1; i <= HEART.w; i++) if (isHeartGlow(HEART.x + i, HEART.y + j)) g.fillRect(i + 1, j + 1, 1, 1)
  }
  heartImgs = { art, glow }
  return heartImgs
}

/** The heart is on screen, or close enough that its glow is. */
export function heartOnScreen(sc: Scene) {
  const hx = sc.sx(HEART.x), hy = sc.sy(HEART.y), hw = HEART.w * sc.s, hh = HEART.h * sc.s
  return hx + hw > -100 && hy + hh > -100 && hx < sc.width + 100 && hy < sc.height + 100
}

export interface HeartLook {
  /** How strong the beat is now (0 at rest, 1 on the beat; more in the explosion). */
  beat: number
  /** How stirred the heart is by the visitor (0..1). */
  stir: number
  /** The explosion swells the heart for a moment; held long, it trembles. */
  pump: number
}

/** The heart of the wall. It beats (lub-dub): the ring of glow around it brightens and the drawing lights up. */
export function drawHeart(ctx: CanvasRenderingContext2D, sc: Scene, look: HeartLook) {
  const { art, glow } = heartImages()
  const { s, calm } = sc
  const { beat: b, stir, pump } = look
  const x = sc.sx(HEART.x), y = sc.sy(HEART.y)
  const w = HEART.w * s, h = HEART.h * s
  ctx.save()
  if (pump) {
    const k = 1 + pump
    ctx.translate(x + w / 2, y + h / 2)
    ctx.scale(k, k)
    ctx.translate(-(x + w / 2), -(y + h / 2))
  }
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = calm ? 0.14 : Math.min(1, 0.14 + 0.16 * b + 0.22 * stir)
  ctx.drawImage(glow, x - s, y - s, w + 2 * s, h + 2 * s)
  ctx.globalAlpha = 1
  if (!calm) {
    ctx.shadowColor = `rgba(255, 50, 80, ${Math.min(1, 0.35 + 0.4 * b + 0.3 * stir)})`
    ctx.shadowBlur = clamp(s * (1.5 + 1.5 * b) * (1 + 0.8 * stir), 8, 80)
  }
  ctx.drawImage(art, x, y, w, h)
  ctx.shadowBlur = 0
  if (b > 0.02) {
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.22 * Math.min(1, b)
    ctx.drawImage(art, x, y, w, h)
  }
  ctx.restore()
}

/** The owner's photo in a gold locket on the heart. */
export function drawLocket(ctx: CanvasRenderingContext2D, sc: Scene, owner: WallFrame, selected: boolean,
  photo: (url: string) => CanvasImageSource | null) {
  const x = sc.sx(LOCKET.x), y = sc.sy(LOCKET.y), size = LOCKET.size * sc.s
  const pad = Math.max(1.5, size * 0.06)
  ctx.save()
  if (!sc.calm) {
    ctx.shadowColor = 'rgba(255, 200, 100, 0.7)'
    ctx.shadowBlur = clamp(size * 0.12, 4, 24)
  }
  ctx.beginPath()
  ctx.rect(x, y, size, size)
  ctx.fillStyle = MINE_COLOR
  ctx.fill()
  ctx.restore()
  const ix = x + pad, iy = y + pad, is = size - pad * 2
  const img = owner.photoUrl && is >= 4 ? photo(owner.photoUrl) : null
  ctx.save()
  ctx.beginPath()
  ctx.rect(ix, iy, is, is)
  ctx.clip()
  ctx.fillStyle = owner.color
  ctx.fillRect(ix, iy, is, is)
  if (img) {
    ctx.drawImage(img, ix, iy, is, is)
  } else if (is >= 28) {
    ctx.fillStyle = owner.ink
    ctx.font = `600 ${Math.round(Math.min(is * 0.36, 48))}px 'Space Grotesk', Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(owner.initials, ix + is / 2, iy + is / 2 + 1)
  }
  ctx.restore()
  if (selected) {
    ctx.save()
    ctx.strokeStyle = frameAccent(owner)
    ctx.shadowColor = ctx.strokeStyle
    ctx.shadowBlur = 10
    ctx.lineWidth = 2.5
    ctx.strokeRect(x - 3, y - 3, size + 6, size + 6)
    ctx.restore()
  }
}

/** Where the drop lands: on the heart's upper body, a little above its middle. */
export const IMPACT = { x: HEART.cx, y: HEART.y + 14 }
/** Bits of the drop thrown up on impact: (sideways, upwards) speeds. */
const SPLASH = [[-1.4, 1.6], [-0.7, 2.2], [0.6, 2.0], [1.3, 1.5], [0, 2.6]] as const

/** A flight's timing, as far as the falling drop needs it (ms; phases from t0). */
export interface FallTiming { fall: boolean; t0: number; aEnd: number; fallEnd: number; beatEnd: number }

/**
 * A frame just bought or a gift just opened: a glowing drop falls onto the
 * heart, then an impulse of light runs through the heart from where it landed.
 * Drawn over the heart.
 */
export function drawFall(ctx: CanvasRenderingContext2D, sc: Scene, f: FallTiming | null, now: number) {
  if (!f || !f.fall) return
  const t = now - f.t0
  if (t < f.aEnd || t >= f.beatEnd) return
  const { s, sx, sy } = sc
  const ix = sx(IMPACT.x), iy = sy(IMPACT.y)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  if (t < f.fallEnd) {
    const k = (t - f.aEnd) / (f.fallEnd - f.aEnd)
    const drop = dropImage()
    // Falling, it speeds up and stretches a little.
    const stretch = 1 + 0.18 * k * k
    const w = (drop.width * DROP_PX * s) / Math.sqrt(stretch), h = drop.height * DROP_PX * s * stretch
    const from = -h - 10
    const bottom = from + (iy - from) * k * k
    // It glows, a little more as it nears the heart.
    ctx.shadowColor = `rgba(255, 60, 90, ${0.55 + 0.35 * k})`
    ctx.shadowBlur = clamp(s * (1 + k), 8, 32)
    ctx.drawImage(drop, ix - w / 2, bottom - h, w, h)
  } else {
    const k = (t - f.fallEnd) / (f.beatEnd - f.fallEnd)
    // The impulse: a band of light spreads through the drawing from the impact.
    const { art } = heartImages()
    const r = Math.hypot(HEART.w, HEART.h) * s * 0.85 * (1 - (1 - k) ** 2)
    const band = Math.max(2.5 * s, 18)
    ctx.save()
    ctx.beginPath()
    ctx.arc(ix, iy, r + band, 0, Math.PI * 2)
    if (r > band) ctx.arc(ix, iy, r - band, 0, Math.PI * 2)
    ctx.clip('evenodd')
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.6 * (1 - k)
    ctx.drawImage(art, sx(HEART.x), sy(HEART.y), HEART.w * s, HEART.h * s)
    ctx.restore()
    // A few bits of the drop splash up and fall back.
    if (k < 0.6) {
      const q = k / 0.6
      const d = Math.max(s * DROP_PX, 3)
      ctx.globalAlpha = 1 - q
      ctx.fillStyle = HEART_COLORS[3]!
      for (const [vx, vy] of SPLASH) {
        ctx.fillRect(ix + vx * s * q * 3 - d / 2, iy - (vy * q - 1.6 * q * q) * s * 3 - d / 2, d, d)
      }
    }
  }
  ctx.restore()
}

/** Blood sent down the vessels; speed in cells per second, so zooming does not change the path. */
export interface Blood { at: number; speed: number; power: number }

/** How far the blood has run along the vessels, in cells. */
const bloodRun = (bl: Blood, now: number) => ((now - bl.at) / 1000) * bl.speed

/** Done at the end of the longest path, or once it is well past the screen's edge. */
export function bloodSpent(sc: Scene, bl: Blood, now: number) {
  const { s, width, height, hcx, hcy } = sc
  const d = bloodRun(bl, now)
  if (d < 0) return false
  const farCorner = Math.max(Math.hypot(hcx, hcy), Math.hypot(width - hcx, hcy), Math.hypot(hcx, height - hcy), Math.hypot(width - hcx, height - hcy))
  return d > VESSEL_REACH + 10 || d * s > farCorner * 1.6 + 200
}

/**
 * Blood from the heart: a drop runs down every vessel and on to the end of its
 * path, even after the pointer has left the heart. It is blood, not light:
 * a gradient from dark burgundy at the tail to bright scarlet at the head
 * (owner, 09.12.2026: no white), drawn in steps along the dash. Far out it
 * runs over the frames (draw() calls it after them), a little thinner there
 * (owner, 13.12.2026: fat drops far out).
 */
export function drawBlood(ctx: CanvasRenderingContext2D, sc: Scene, bloods: readonly Blood[], now: number) {
  const { s, sx, sy } = sc
  const vw = vesselPx(s)
  const minW = 2.5 - 0.7 * sc.far
  const thin = 1 - 0.3 * sc.far
  ctx.save()
  clipOpen(ctx, sc)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'butt'
  for (let i = bloods.length - 1; i >= 0; i--) {
    const bl = bloods[i]!
    const d = bloodRun(bl, now) // cells along the path
    if (d < 0) continue
    const len = Math.max(6 * s, 48) * Math.min(1.4, 0.8 + 0.2 * bl.power)
    for (const v of VESSELS) {
      const local = d - v.from
      if (local <= 0 || local - len / s > v.len) continue
      if (!vesselOnScreen(sc, v.box)) continue
      const fade = clamp((v.len - local) / 6 + 0.25, 0, 1) * clamp(local / 2, 0, 1)
      const at = local * s
      ctx.beginPath()
      ctx.moveTo(sx(v.points[0]!), sy(v.points[1]!))
      for (let k = 2; k < v.points.length; k += 2) ctx.lineTo(sx(v.points[k]!), sy(v.points[k + 1]!))
      // Each step covers from its point to the head; the brighter ones on top.
      // Tail to head: [share of the drop's length behind the head, colour, alpha].
      for (const [share, rgb, a] of BLOOD) {
        const seg = len * share
        ctx.setLineDash([seg, 1e7])
        ctx.lineDashOffset = -(at - seg)
        // Wider than the vessel, so the drop reads as blood pushing through it.
        ctx.lineWidth = Math.max(minW, vw * v.width * (1.7 + 0.9 * (1 - share)) * thin)
        ctx.strokeStyle = `rgba(${rgb}, ${a * fade})`
        ctx.stroke()
      }
    }
  }
  ctx.restore()
}

/**
 * Pixel drops: the explosion's blood from the heart, or the celebration's
 * confetti from a frame (ox, oy in cells; g: fall, cells/s²). Velocities in cells per second.
 */
export interface Drop { at: number; vx: number; vy: number; life: number; size: number; color: string; ox?: number; oy?: number; g?: number }

/** The drop has faded out. */
export const dropSpent = (p: Drop, now: number) => ((now - p.at) / 1000) * 1000 > p.life

/** The drops in flight: they slow down as they fly (drag), then fade. */
export function drawDrops(ctx: CanvasRenderingContext2D, sc: Scene, drops: readonly Drop[], now: number) {
  if (!drops.length) return
  ctx.save()
  for (let i = drops.length - 1; i >= 0; i--) {
    const p = drops[i]!
    const t = (now - p.at) / 1000
    if (t < 0) continue
    const k = 1.6
    const dist = (1 - Math.exp(-k * t)) / k
    const fall = p.g ? 0.5 * p.g * t * t : 0
    const px = sc.sx((p.ox ?? HEART.cx) + p.vx * dist), py = sc.sy((p.oy ?? HEART.cy) + p.vy * dist + fall)
    ctx.globalAlpha = Math.max(0, 1 - (t * 1000) / p.life)
    ctx.fillStyle = p.color
    ctx.fillRect(Math.round(px), Math.round(py), p.size, p.size)
  }
  ctx.restore()
}

/** The explosion's flash from the heart over the whole screen; k: 0 → 1 as it fades. */
export function drawBoomFlash(ctx: CanvasRenderingContext2D, sc: Scene, k: number) {
  const { width, height, hcx, hcy } = sc
  const flash = ctx.createRadialGradient(hcx, hcy, 0, hcx, hcy, Math.max(width, height))
  flash.addColorStop(0, `rgba(255, 240, 240, ${0.9 * (1 - k)})`)
  flash.addColorStop(0.25, `rgba(255, 80, 95, ${0.55 * (1 - k)})`)
  flash.addColorStop(1, `rgba(120, 10, 25, ${0.35 * (1 - k)})`)
  ctx.fillStyle = flash
  ctx.fillRect(0, 0, width, height)
}

/** A red edge round the screen that grows while the heart is held (hk: 0..1 of the hold). */
export function drawHoldEdge(ctx: CanvasRenderingContext2D, sc: Scene, hk: number) {
  const { width, height } = sc
  const edge = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75)
  edge.addColorStop(0, 'rgba(160, 10, 30, 0)')
  edge.addColorStop(1, `rgba(160, 10, 30, ${0.45 * hk})`)
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, width, height)
}
