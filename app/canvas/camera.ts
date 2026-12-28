/**
 * The wall's camera: which cell is in the middle of the screen and how big a
 * cell is, in CSS px. Plain data plus pure functions, so WallCanvas.vue and the
 * other canvas modules share one view. Covered by tests/camera.test.ts.
 */
import { CELL_PX, HEART, WALL_SIZE } from '../shared/wall.ts'
import { clamp } from './motion.ts'

export interface Camera {
  /** The cell at the center of the screen (fractional). */
  cx: number
  cy: number
  /** Size of one cell in CSS px. */
  s: number
  /** The canvas in CSS px. */
  width: number
  height: number
}

export const MIN_CELL_PX = 0.6
// Zoomed all the way in, a cell is three times its 100% size.
export const MAX_CELL_PX = CELL_PX * 3
/** How far past the wall's edge (in cells) the center may go. */
const EDGE = 50

export const createCamera = (s: number): Camera => ({ cx: HEART.cx, cy: HEART.cy, s, width: 0, height: 0 })

/** A cell size kept within the zoom limits. */
export const clampScale = (s: number) => clamp(s, MIN_CELL_PX, MAX_CELL_PX)

/** Screen point (CSS px) → cell coordinates (fractional). */
export function toCell(cam: Camera, px: number, py: number) {
  return { fx: cam.cx + (px - cam.width / 2) / cam.s, fy: cam.cy + (py - cam.height / 2) / cam.s }
}

/** Cell coordinates → screen px. */
export const screenX = (cam: Camera, x: number) => (x - cam.cx) * cam.s + cam.width / 2
export const screenY = (cam: Camera, y: number) => (y - cam.cy) * cam.s + cam.height / 2

/**
 * A phone's card covers the bottom of the screen: the view's center row (in
 * cells) that brings a frame (rows y to y + size) into the middle of the room
 * left between `top` and `bottom` (px); null when it shows there already.
 */
export function revealAbove(cam: Camera, y: number, size: number, top: number, bottom: number): number | null {
  const margin = 8
  if (screenY(cam, y) >= top + margin && screenY(cam, y + size) <= bottom - margin) return null
  return y + size / 2 - ((top + bottom) / 2 - cam.height / 2) / cam.s
}

/** A part of the screen, px. */
export interface Room { left: number; top: number; right: number; bottom: number }

/**
 * A card covers part of the screen: the view that brings a box of cells
 * (inclusive) into the middle of the `room` it leaves, further out if the box
 * does not fit there; null when it shows there whole already.
 */
export function boxInRoom(cam: Camera, b: { x0: number; y0: number; x1: number; y1: number }, room: Room): { x: number; y: number; s: number } | null {
  const margin = 12
  const left = room.left + margin, right = room.right - margin, top = room.top + margin, bottom = room.bottom - margin
  if (screenX(cam, b.x0) >= left && screenX(cam, b.x1 + 1) <= right && screenY(cam, b.y0) >= top && screenY(cam, b.y1 + 1) <= bottom) return null
  // No room to speak of (a phone on its side): the wall stays.
  if (right - left < 40 || bottom - top < 40) return null
  const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1
  const s = clampScale(Math.min(cam.s, (right - left) / w, (bottom - top) / h))
  return {
    x: b.x0 + w / 2 - ((left + right) / 2 - cam.width / 2) / s,
    y: b.y0 + h / 2 - ((top + bottom) / 2 - cam.height / 2) / s,
    s,
  }
}

/** Keeps the center on the wall, give or take a margin. */
export function clampCenter(cam: Camera) {
  cam.cx = clamp(cam.cx, -EDGE, WALL_SIZE + EDGE)
  cam.cy = clamp(cam.cy, -EDGE, WALL_SIZE + EDGE)
}

/** Sets the cell size and moves the view so cell (fx, fy) sits under screen point (px, py). */
export function pinTo(cam: Camera, fx: number, fy: number, px: number, py: number, s: number) {
  cam.s = clampScale(s)
  cam.cx = fx - (px - cam.width / 2) / cam.s
  cam.cy = fy - (py - cam.height / 2) / cam.s
  clampCenter(cam)
}

/** Zooms by `factor` keeping the cell under screen point (px, py) in place. */
export function zoomAt(cam: Camera, px: number, py: number, factor: number) {
  const { fx, fy } = toCell(cam, px, py)
  pinTo(cam, fx, fy, px, py, cam.s * factor)
}

/** Moves the view by screen px. */
export function panBy(cam: Camera, dx: number, dy: number) {
  cam.cx += dx / cam.s
  cam.cy += dy / cam.s
  clampCenter(cam)
}

/** Puts cell (x, y) in the middle; with a cell size, zooms to it too (0 keeps the zoom). */
export function centerOn(cam: Camera, x: number, y: number, cellPx?: number) {
  cam.cx = x
  cam.cy = y
  if (cellPx) cam.s = clampScale(cellPx)
  clampCenter(cam)
}

/** Cell size at which a square of `size` cells (a zone) fits on screen. */
export const fitSquarePx = (cam: Camera, size: number) => (Math.min(cam.width, cam.height) * 0.9) / size

/** Cell size at which the whole heart sits comfortably on screen. */
export const heartFitPx = (cam: Camera) =>
  clamp(Math.min((cam.width * 0.5) / HEART.w, (cam.height * 0.62) / HEART.h), MIN_CELL_PX, 32)

/** Center and cell size that show a box of cells (inclusive) whole, in the middle of the screen. */
export function boxView(cam: Camera, bx0: number, by0: number, bx1: number, by1: number) {
  const w = bx1 - bx0 + 1, h = by1 - by0 + 1
  return { x: bx0 + w / 2, y: by0 + h / 2, s: clamp(Math.min((cam.width * 0.45) / w, (cam.height * 0.45) / h), MIN_CELL_PX, 48) }
}

/** The whole cells on screen, cut to the wall. */
export function visibleCells(cam: Camera) {
  const { cx, cy, s, width, height } = cam
  return {
    x0: Math.max(0, Math.floor(cx - width / 2 / s)),
    x1: Math.min(WALL_SIZE, Math.ceil(cx + width / 2 / s)),
    y0: Math.max(0, Math.floor(cy - height / 2 / s)),
    y1: Math.min(WALL_SIZE, Math.ceil(cy + height / 2 / s)),
  }
}

/** What the view shows, in cells (the `view` event). */
export const viewOf = (cam: Camera) => ({ cx: cam.cx, cy: cam.cy, w: cam.width / cam.s, h: cam.height / cam.s })
