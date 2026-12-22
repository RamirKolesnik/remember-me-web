/**
 * The frames on the wall: colour, photo or gift box or initials, a rim lit by
 * passing rings, the selected frame's rim; then, over everything but the heart,
 * the bright rim and number of a frame that just went live.
 */
import { isHeart } from '../../shared/wall.ts'
import { frameAccent } from '../../shared/tags.ts'
import type { WallFrame } from '../../composables/useWall.ts'
import { COLORS, drawGiftBox, GIFT_BOX, PIXEL_FONT, roundRectPath } from '../art.ts'
import { boxOf, onScreen, type Ring, type Scene } from './scene.ts'

/** How long a new frame stays lit, ms. */
export const FRESH_MS = 9000

/**
 * Below this many px a frame is a plain square: no seams, photo, gift box,
 * initials or rim of a passing ring. tiles.ts keeps such views in pictures.
 */
export const SQUARE_PX = 6

/** A frame drawn as a plain square (smaller than SQUARE_PX), at the current globalAlpha. */
export function drawSquare(ctx: CanvasRenderingContext2D, f: Pick<WallFrame, 'color'>, wrapped: boolean, px: number, py: number, size: number) {
  ctx.fillStyle = wrapped ? GIFT_BOX : f.color
  ctx.fillRect(px, py, Math.max(size, 0.8), Math.max(size, 0.8))
}

/** What a frame's face is made of. */
export type Face = Pick<WallFrame, 'color' | 'ink' | 'initials' | 'photoUrl'>

/**
 * A frame's face in its box (px, py: top left; size: side, all px), inset by
 * `inset` all round: its colour, then its photo, its gift box or its initials.
 */
export function drawFace(ctx: CanvasRenderingContext2D, f: Face, wrapped: boolean, px: number, py: number, size: number, inset: number,
  photo: (url: string) => CanvasImageSource | null) {
  const fx = px + inset, fy = py + inset, fs = size - inset * 2
  if (size >= SQUARE_PX) {
    ctx.fillStyle = wrapped ? GIFT_BOX : f.color
    // Square corners: a plain rect, much cheaper than a path per frame.
    ctx.fillRect(fx, fy, fs, fs)
  } else {
    drawSquare(ctx, f, wrapped, px, py, size)
  }
  const img = !wrapped && f.photoUrl && size >= 8 ? photo(f.photoUrl) : null
  if (wrapped) {
    if (size >= 6) drawGiftBox(ctx, fx, fy, fs, 0)
  } else if (img) {
    // Square corners: the photo fills the frame exactly, no clip needed.
    ctx.drawImage(img, fx, fy, fs, fs)
  } else if (size >= 28) {
    ctx.fillStyle = f.ink
    ctx.font = `600 ${Math.round(Math.min(size * 0.36, 30))}px 'Space Grotesk', Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(f.initials, px + size / 2, py + size / 2 + 1)
  }
}

/**
 * A frame lifted towards the viewer (L 0..1): bigger, raised, lit, its shadow
 * on the wall: the neighbours a landing's ripple passes under, the flight's
 * frame as it hops. Its rim in `rim` ('A' stands for its alpha), `rimA` strong.
 */
export function drawLifted(ctx: CanvasRenderingContext2D, sc: Scene, f: WallFrame, L: number, photo: (url: string) => CanvasImageSource | null,
  rim = 'rgba(255, 170, 182, A)', rimA = 0.95 * L) {
  const { s } = sc
  const cx = sc.sx(f.x + f.size / 2), cy = sc.sy(f.y + f.size / 2)
  const wrapped = f.gift === 'wrapped'
  if (s < SQUARE_PX) {
    const size = s * f.size * (1 + 1.1 * L)
    drawFace(ctx, f, wrapped, cx - size / 2, cy - size / 2, size, 0, photo)
    ctx.fillStyle = `rgba(255, 230, 230, ${0.55 * L})`
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size)
    return
  }
  const k = 1 + 0.55 * L
  const size = s * f.size * k, up = s * 0.32 * L
  ctx.fillStyle = `rgba(10, 2, 6, ${0.5 * L})`
  ctx.fillRect(cx - (s * f.size) / 2 + up * 0.5, cy - (s * f.size) / 2 + up * 0.7, s * f.size, s * f.size)
  const inset = (sc.seam / 2) * k
  const x = cx - size / 2, y = cy - size / 2 - up
  drawFace(ctx, f, wrapped, x, y, size, inset, photo)
  const w = size - 2 * inset
  ctx.fillStyle = `rgba(255, 236, 236, ${0.3 * L})`
  ctx.fillRect(x + inset, y + inset, w, w)
  ctx.strokeStyle = rim.replace('A', String(Math.min(1, rimA)))
  ctx.lineWidth = Math.max(1, Math.min(3, s * 0.08))
  ctx.strokeRect(x + inset, y + inset, w, w)
}

export interface FramesInput {
  /** The frames to draw (those off screen are skipped): all of them, or those near the screen (chunks.ts). */
  frames: Iterable<WallFrame>
  /** This visitor's frames: they do not react to other people's pulses. */
  mine: ReadonlySet<number> | null
  /** The wall's filter: the rest fade back. */
  spot: { ids: ReadonlySet<number> } | null
  selectedId: number | null
  rings: readonly Ring[]
  /** A frame drawn elsewhere for now: the purchase finale's until it lands, the flight's while it hops. */
  hidden: ((id: number) => boolean) | null
  /** The frame's photo once it has loaded, else null. */
  photo: (url: string) => CanvasImageSource | null
  /** When each new frame went live (performance.now() ms). */
  fresh: ReadonlyMap<number, number>
  now: number
}

/** A new frame to light, and how much light is left (1 → 0). */
export interface Lit { f: WallFrame; k: number }

/**
 * Frames, inset so the seams show around every photo. The pulse lights their
 * rims as it passes; the photos themselves are never tinted. Returns the new
 * frames on screen, for drawFresh.
 */
export function drawFrames(ctx: CanvasRenderingContext2D, sc: Scene, input: FramesInput): Lit[] {
  const { s, sx, sy } = sc
  const { mine, spot, rings, now } = input
  const inset = sc.seam / 2
  const lit: Lit[] = []
  for (const f of input.frames) {
    if (!onScreen(sc, f)) continue
    // The heart's owner shows in the locket, drawn with the heart.
    if (isHeart(f.x, f.y, f.size)) continue
    ctx.globalAlpha = spot && !spot.ids.has(f.id) ? 0.15 : 1
    const px = sx(f.x), py = sy(f.y), size = f.size * s
    const fx = px + inset, fy = py + inset, fs = size - inset * 2
    // Frames are square cells, like the wall's pixels: no rounded or stepped corners.
    const rr = 0
    // The purchase finale's frame waits for its landing; the flight's hops over its cell.
    if (input.hidden?.(f.id)) continue
    drawFace(ctx, f, f.gift === 'wrapped', px, py, size, inset, input.photo)
    // Your frames do not react to other people's pulses.
    if (rings.length && size >= 6 && !mine?.has(f.id)) {
      let a = 0
      for (const ring of rings) {
        const d = Math.hypot(px + size / 2 - ring.x, py + size / 2 - ring.y)
        a = Math.max(a, Math.min(ring.a * 2.2, 0.9) * Math.max(0, 1 - Math.abs(d - ring.r) / 22))
      }
      if (a > 0.03) {
        ctx.strokeStyle = `rgba(255, 150, 160, ${Math.min(1, a)})`
        ctx.lineWidth = 2
        roundRectPath(ctx, fx, fy, fs, fs, rr)
        ctx.stroke()
      }
    }
    // The selected frame: a rim in its zone colour, like its card.
    if (f.id === input.selectedId) {
      ctx.save()
      ctx.globalAlpha = 1
      ctx.strokeStyle = frameAccent(f)
      ctx.shadowColor = ctx.strokeStyle
      ctx.shadowBlur = 10
      ctx.lineWidth = 2.5
      ctx.strokeRect(px - 2, py - 2, size + 4, size + 4)
      ctx.restore()
    }
    const at = input.fresh.get(f.id)
    if (at !== undefined && now >= at && !sc.calm) lit.push({ f, k: 1 - (now - at) / FRESH_MS })
  }
  ctx.globalAlpha = 1
  return lit
}

/** New frames: a bright rim for a few seconds and, close enough, their heartbeat number. */
export function drawFresh(ctx: CanvasRenderingContext2D, sc: Scene, lit: readonly Lit[]) {
  const { s, sx, sy } = sc
  for (const { f, k } of lit) {
    if (k <= 0) continue
    const q = boxOf(f)
    const px = sx(q.x), py = sy(q.y), size = Math.max(q.size * s, 4)
    ctx.save()
    ctx.globalAlpha = Math.min(1, k * 1.5)
    ctx.shadowColor = 'rgba(255, 80, 105, 0.9)'
    ctx.shadowBlur = 14
    ctx.strokeStyle = COLORS.fresh
    ctx.lineWidth = 2.5
    roundRectPath(ctx, px - 2, py - 2, size + 4, size + 4, 0)
    ctx.stroke()
    ctx.restore()
    if (f.number !== null && s >= 10) {
      const label = `Heartbeat #${f.number.toLocaleString('en-US')}`
      ctx.save()
      ctx.globalAlpha = Math.min(1, k * 1.5)
      ctx.font = PIXEL_FONT
      const tw = ctx.measureText(label).width + 20
      const lx = px + size / 2 - tw / 2, ly = py - 32
      ctx.fillStyle = 'rgba(42, 10, 16, 0.95)'
      roundRectPath(ctx, lx, ly, tw, 24, 12)
      ctx.fill()
      ctx.strokeStyle = COLORS.fresh
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = COLORS.fresh
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, lx + tw / 2, ly + 12.5)
      ctx.restore()
    }
  }
}
