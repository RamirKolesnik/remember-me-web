/**
 * The far view in pictures: while frames are plain squares on screen (smaller
 * than SQUARE_PX), each chunk of the wall (chunks.ts) is drawn once into a
 * tile and a frame of the drawing loop only lays the tiles down. A tile is
 * drawn again only when its frames change, the filter changes, or the zoom
 * moves to another level. Frames that change on their own every frame (the
 * selected one, new ones, the one a flight heads to) are left out of the tiles
 * and drawn live over them by drawFrames, exactly as before.
 * The pure part (tileLevel) is covered by tests/chunks.test.ts.
 */
import type { WallFrame } from '../composables/useWall.ts'
import { isHeart, WALL_SIZE } from '../shared/wall.ts'
import { CHUNK, CHUNKS, changedChunks, chunkRange, type FrameIndex } from './chunks.ts'
import { drawSquare, SQUARE_PX } from './layers/frames.ts'
import type { Scene } from './layers/scene.ts'

/**
 * Tile px per cell, ×1.25 apart. A tile is drawn at the first level at or above
 * the screen's px per cell, so it is never enlarged and shrunk by 1.25× at most:
 * the squares land on fractional px as they did when drawn straight on screen, and
 * the far view looks the same (a bigger step leaves it grainier and brighter).
 * Above the last level (sharp screens zoomed in) frames are drawn live.
 */
export const LEVELS: readonly number[] = Array.from({ length: 16 }, (_, k) => Math.round(0.5 * 1.25 ** k * 1000) / 1000)

/** The level for s CSS px per cell on a screen of dpr, or null: draw the frames live. */
export function tileLevel(s: number, dpr: number, maxSize = 1): number | null {
  if (s * maxSize >= SQUARE_PX) return null
  const want = s * dpr
  return LEVELS.find((p) => p >= want) ?? null
}

/** A chunk's side in cells: CHUNK, less for the last chunks of a row or column. */
export const chunkSide = (c: number) => Math.min(CHUNK, WALL_SIZE - c * CHUNK)

export interface TilesInput {
  index: FrameIndex<WallFrame>
  /** The wall's filter: the rest fade back. */
  spot: { ids: ReadonlySet<number> } | null
  /** Frames drawn live over the tiles, so left out of them. */
  live: ReadonlySet<number>
  dpr: number
}

export function createTiles(newCanvas: (w: number, h: number) => HTMLCanvasElement) {
  const tiles = new Map<number, HTMLCanvasElement>()
  let pixels = 0
  let level = 0
  let index: FrameIndex<WallFrame> | null = null
  let spot: TilesInput['spot'] | undefined
  let live: ReadonlySet<number> = new Set()

  function drop(i: number) {
    const t = tiles.get(i)
    if (!t) return
    pixels -= t.width * t.height
    tiles.delete(i)
  }
  function clear() {
    tiles.clear()
    pixels = 0
  }
  const dropFrame = (id: number) => {
    const f = index?.byId.get(id)
    if (f) drop(Math.floor(f.y / CHUNK) * CHUNKS + Math.floor(f.x / CHUNK))
  }

  /** Forgets the tiles that no longer show what they would be drawn with now. */
  function sync(input: TilesInput, p: number) {
    if (p !== level || input.spot !== spot) {
      clear()
      level = p
      spot = input.spot
    }
    if (input.index !== index) {
      for (const i of changedChunks(index, input.index)) drop(i)
      index = input.index
    }
    if (input.live !== live) {
      for (const id of live) if (!input.live.has(id)) dropFrame(id)
      for (const id of input.live) if (!live.has(id)) dropFrame(id)
      live = input.live
    }
  }

  function build(i: number, p: number): HTMLCanvasElement {
    const cx = i % CHUNKS, cy = Math.floor(i / CHUNKS)
    const c = newCanvas(Math.ceil(chunkSide(cx) * p), Math.ceil(chunkSide(cy) * p))
    const t = c.getContext('2d')!
    const ox = cx * CHUNK, oy = cy * CHUNK
    for (const f of index!.chunks[i]!) {
      // The heart's owner shows in the locket, drawn with the heart.
      if (live.has(f.id) || isHeart(f.x, f.y, f.size)) continue
      t.globalAlpha = spot && !spot.ids.has(f.id) ? 0.15 : 1
      drawSquare(t, f, f.gift === 'wrapped', (f.x - ox) * p, (f.y - oy) * p, f.size * p)
    }
    pixels += c.width * c.height
    return c
  }

  /**
   * Lays down the tiles on screen. False when this view is not drawn from
   * tiles (frames too big to be plain squares): then drawFrames draws them all.
   */
  function draw(ctx: CanvasRenderingContext2D, sc: Scene, input: TilesInput): boolean {
    const p = tileLevel(sc.s, input.dpr, input.index.maxSize)
    if (p === null) return false
    sync(input, p)
    const { dpr } = input
    // Tile edges on whole device px, so neighbours meet without a seam.
    const snap = (v: number) => Math.round(v * dpr) / dpr
    const { cx0, cx1, cy0, cy1 } = chunkRange(sc)
    const used = new Set<number>()
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const i = cy * CHUNKS + cx
        if (!input.index.chunks[i]!.length) continue
        let tile = tiles.get(i)
        if (tile) tiles.delete(i)
        else tile = build(i, p)
        // Most recently used last, for the budget below.
        tiles.set(i, tile)
        used.add(i)
        const x0 = snap(sc.sx(cx * CHUNK)), x1 = snap(sc.sx(cx * CHUNK + chunkSide(cx)))
        const y0 = snap(sc.sy(cy * CHUNK)), y1 = snap(sc.sy(cy * CHUNK + chunkSide(cy)))
        ctx.drawImage(tile, 0, 0, chunkSide(cx) * p, chunkSide(cy) * p, x0, y0, x1 - x0, y1 - y0)
      }
    }
    // Keep a few screens' worth of tiles for panning back; forget the oldest beyond that.
    const budget = Math.max(4e6, 4 * sc.width * sc.height * dpr * dpr)
    for (const i of tiles.keys()) {
      if (pixels <= budget) break
      if (!used.has(i)) drop(i)
    }
    return true
  }

  return { draw, clear }
}
