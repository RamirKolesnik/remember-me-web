/**
 * What every drawing layer of the wall reads for one frame: the camera turned
 * into screen px (the cell → px functions, the visible cells, the open part of
 * the wall, the heart's center) plus the beat and the effects switch. Built
 * once per draw() by makeScene; the layers in this folder only read it.
 * Covered by tests/layers.test.ts.
 */
import { HEART, isHeart, WALL_SIZE } from '../../shared/wall.ts'
import type { Camera } from '../camera.ts'
import { visibleCells } from '../camera.ts'
import { clamp } from '../motion.ts'

/** The open part of the wall, in cells (see openArea in grid.ts). */
export interface Area { min: number; max: number }

export interface Scene {
  /** Size of a cell in CSS px, and the canvas in CSS px. */
  s: number
  width: number
  height: number
  /** Cell → screen px (screenX / screenY from camera.ts, inlined: they run for every cell on screen). */
  sx: (x: number) => number
  sy: (y: number) => number
  /** The whole wall's side in px. */
  W: number
  /** The cells on screen, inclusive. */
  x0: number
  x1: number
  y0: number
  y1: number
  /** The open part of the wall, in screen px: left, top, side. */
  ox: number
  oy: number
  ow: number
  /** The heart's center in screen px. */
  hcx: number
  hcy: number
  /** How far the warmth of the heart reaches, in screen px. */
  reach: number
  /** Seams between the cells, in px; 0 when cells are too small to show them. */
  seam: number
  /** The heartbeat's shape now (0 at rest, 1 on the beat). */
  beat: number
  /** The effects switch is off: no glow, no pulses, no lit new frames. */
  calm: boolean
  /**
   * How far out the camera is, 0 → 1 (farOf). Far out the frames cover the
   * seams, so the vessels, the blood and the beat move over them.
   */
  far: number
}

/** 0 with cells of FAR_FROM px and more, 1 with cells of FAR_TO px and less. */
export const FAR_FROM = 8
export const FAR_TO = 4
export const farOf = (s: number) => clamp((FAR_FROM - s) / (FAR_FROM - FAR_TO), 0, 1)

/** A ring running over the open part of the wall: the heart's beat, a tap's wave, a new frame's pulse. */
export interface Ring { x: number; y: number; r: number; a: number; rgb: string; w: number }

export function makeScene(cam: Camera, open: Area, beat: number, calm: boolean): Scene {
  const { cx, cy, s, width, height } = cam
  const sx = (x: number) => (x - cx) * s + width / 2
  const sy = (y: number) => (y - cy) * s + height / 2
  const { x0, x1, y0, y1 } = visibleCells(cam)
  const ow = (open.max - open.min + 1) * s
  return {
    s, width, height, sx, sy,
    W: WALL_SIZE * s,
    x0, x1, y0, y1,
    ox: sx(open.min), oy: sy(open.min), ow,
    hcx: sx(HEART.cx), hcy: sy(HEART.cy),
    reach: Math.max(ow * 0.75, 220),
    seam: s >= 6 ? clamp(s * 0.04, 1, 3) : 0,
    beat,
    calm,
    far: farOf(s),
  }
}

/** Clip to the open part of the wall. */
export function clipOpen(ctx: CanvasRenderingContext2D, sc: Scene) {
  ctx.beginPath()
  ctx.rect(sc.ox, sc.oy, sc.ow, sc.ow)
  ctx.clip()
}

/** Clip to the rings not on sale yet: the wall minus its open part. */
export function clipClosed(ctx: CanvasRenderingContext2D, sc: Scene) {
  ctx.beginPath()
  ctx.rect(sc.sx(0), sc.sy(0), sc.W, sc.W)
  ctx.rect(sc.ox, sc.oy, sc.ow, sc.ow)
  ctx.clip('evenodd')
}

/** Once someone owns the heart, their photo hangs on it in a gold locket, over the ventricles. */
export const LOCKET = { x: HEART.x + 7, y: HEART.y + 17, size: 10 }
/** Where a frame shows: the heart's owner in the locket, everyone else in their cell. */
export const boxOf = (f: { x: number; y: number; size: number }) => (isHeart(f.x, f.y, f.size) ? LOCKET : f)

/** Whether a box of cells (top left x, y and side) is at least partly on screen. */
export const onScreen = (sc: Scene, q: { x: number; y: number; size: number }) =>
  !(q.x + q.size < sc.x0 || q.x > sc.x1 || q.y + q.size < sc.y0 || q.y > sc.y1)

/** Drop the spent items of a list of effects (waves, blood, drops), in place. */
export function prune<T>(list: T[], spent: (item: T) => boolean) {
  for (let i = list.length - 1; i >= 0; i--) if (spent(list[i]!)) list.splice(i, 1)
}
