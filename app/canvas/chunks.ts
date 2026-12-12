/**
 * The wall's frames sorted into chunks of CHUNK × CHUNK cells, so a frame of
 * the drawing loop only walks the chunks on screen instead of every frame on
 * the wall, and the far view can keep one picture per chunk (tiles.ts).
 * Built once per new list of frames; pure. Covered by tests/chunks.test.ts.
 */
import { isHeart, WALL_SIZE } from '../shared/wall.ts'

/** A chunk's side, in cells. */
export const CHUNK = 64
/** Chunks along a side of the wall (the last one is narrower). */
export const CHUNKS = Math.ceil(WALL_SIZE / CHUNK)

export interface Placed { id: number; x: number; y: number; size: number }

export interface FrameIndex<F extends Placed> {
  /** The frames whose top left cell is in chunk i (i = cy * CHUNKS + cx), in the order of the list. */
  chunks: F[][]
  byId: Map<number, F>
  /**
   * The largest frame's side, in cells: how far a frame reaches past its chunk.
   * The heart's owner does not count: it shows in the locket, drawn with the heart.
   */
  maxSize: number
}

export const chunkOf = (x: number, y: number) =>
  Math.floor(Math.min(Math.max(y, 0), WALL_SIZE - 1) / CHUNK) * CHUNKS + Math.floor(Math.min(Math.max(x, 0), WALL_SIZE - 1) / CHUNK)

export function indexFrames<F extends Placed>(frames: readonly F[]): FrameIndex<F> {
  const chunks: F[][] = Array.from({ length: CHUNKS * CHUNKS }, () => [])
  const byId = new Map<number, F>()
  let maxSize = 1
  for (const f of frames) {
    chunks[chunkOf(f.x, f.y)]!.push(f)
    byId.set(f.id, f)
    if (f.size > maxSize && !isHeart(f.x, f.y, f.size)) maxSize = f.size
  }
  return { chunks, byId, maxSize }
}

/** The cells on screen, inclusive (Scene's x0..y1). */
export interface CellBox { x0: number; x1: number; y0: number; y1: number }

/**
 * The chunks that can hold a frame on screen, inclusive: every frame that
 * onScreen (layers/scene.ts) lets through is in one of them.
 */
export function chunkRange(box: CellBox, maxSize = 1) {
  const c = (v: number) => Math.floor(Math.min(Math.max(v, 0), WALL_SIZE - 1) / CHUNK)
  return { cx0: c(box.x0 - maxSize), cx1: c(box.x1), cy0: c(box.y0 - maxSize), cy1: c(box.y1) }
}

/** The frames of the chunks on screen, chunk by chunk (row by row). Some may still be just off screen. */
export function* framesNear<F extends Placed>(index: FrameIndex<F>, box: CellBox): Generator<F> {
  const { cx0, cx1, cy0, cy1 } = chunkRange(box, index.maxSize)
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) yield* index.chunks[cy * CHUNKS + cx]!
  }
}

/**
 * The chunks whose frames differ between two indexes: a frame came, went or
 * was replaced by a new version (useWall swaps the objects of changed frames
 * and keeps the others). Null before: all of them.
 */
export function changedChunks<F extends Placed>(before: FrameIndex<F> | null, after: FrameIndex<F>): number[] {
  const out: number[] = []
  for (let i = 0; i < after.chunks.length; i++) {
    const a = before?.chunks[i], b = after.chunks[i]!
    if (!a || a.length !== b.length || a.some((f, k) => f !== b[k])) out.push(i)
  }
  return out
}
