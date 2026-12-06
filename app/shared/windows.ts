// Splits the wall into square-ish windows for GET /wall/frames, which refuses
// a window over 250,000 cells. Covers every cell from 0 to size - 1 exactly once.

/** Same limit as MAX_VIEW_CELLS in the API. */
export const MAX_WINDOW_CELLS = 250_000

export type Window = [x0: number, y0: number, x1: number, y1: number]

export function wallWindows(size: number, maxCells = MAX_WINDOW_CELLS): Window[] {
  const side = Math.floor(Math.sqrt(maxCells))
  const n = Math.ceil(size / side)
  const step = Math.ceil(size / n)
  const out: Window[] = []
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      out.push([x, y, Math.min(size, x + step) - 1, Math.min(size, y + step) - 1])
    }
  }
  return out
}
