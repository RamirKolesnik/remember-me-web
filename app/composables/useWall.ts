import { buildDemoFrames, demoCount, openedQuery } from '~/shared/demo'
import { readDemoBuys } from '~/shared/demoBuys'
import type { ApiFrame } from '~/shared/api'
import { GIFT_NAME, type GiftState } from '~/shared/gifts'
import { fromApi, fromCells } from '~/shared/frames'
import { cellsOf, WALL_SIZE, type FrameSize } from '~/shared/wall'

export { GIFT_NAME, fromApi }
export type { ApiFrame }

export interface WallFrame {
  id: number
  /** Order in which the frame went live: "I'm #4,812 on the wall". */
  number: number | null
  x: number
  y: number
  size: FrameSize
  name: string
  note: string
  color: string
  ink: string
  initials: string
  placedAt: string
  /** When the frame went live (ms), for "5 min ago". Null on demo frames. */
  liveAt: number | null
  photoUrl: string | null
  /** ISO country code of the buyer, null when unknown. */
  country: string | null
  /** 'wrapped': a paid gift nobody has opened yet, shown as a sealed chest. */
  gift: GiftState
  /** The named community the frame belongs to (as a member or its head), if any. */
  community: number | null
  /**
   * Loaded light with the wall (GET /wall/cells): `note` is not known yet,
   * the card asks for it (useFrameDetail). Whole frames leave it out.
   */
  light?: true
}

// One wall per browser tab, shared by every page.
const state = {
  frames: shallowRef<WallFrame[]>([]),
  status: ref<'idle' | 'loading' | 'ready' | 'error'>('idle'),
  occupancy: null as Int32Array | null,
  /** Cells on hold by other buyers: taken for the spot picker, invisible on the wall. */
  held: null as Uint8Array | null,
  ids: new Map<number, WallFrame>(),
}

function index(frames: WallFrame[], holds: { x: number; y: number; size: number }[]) {
  const occ = new Int32Array(WALL_SIZE * WALL_SIZE)
  frames.forEach((f, i) => {
    for (const c of cellsOf(f)) occ[c.y * WALL_SIZE + c.x] = i + 1
  })
  const held = new Uint8Array(WALL_SIZE * WALL_SIZE)
  for (const h of holds) {
    for (let a = 0; a < h.size; a++) for (let b = 0; b < h.size; b++) held[(h.y + b) * WALL_SIZE + h.x + a] = 1
  }
  state.occupancy = occ
  state.held = held
  state.ids = new Map(frames.map((f) => [f.id, f]))
  state.frames.value = frames
}

/** Puts frames that went live since the wall loaded onto it. Returns the ones added. */
function addFrames(incoming: WallFrame[]): WallFrame[] {
  const occ = state.occupancy
  if (!occ) return []
  const added = incoming.filter((f) => !state.ids.has(f.id))
  if (!added.length) return []
  const frames = [...state.frames.value, ...added]
  added.forEach((f, k) => {
    const i = frames.length - added.length + k
    for (const cell of cellsOf(f)) {
      const c = cell.y * WALL_SIZE + cell.x
      occ[c] = i + 1
      if (state.held) state.held[c] = 0
    }
    state.ids.set(f.id, f)
  })
  state.frames.value = frames
  return added
}

/**
 * Swaps frames the wall already shows for a newer version of them (a gift
 * box that was just unwrapped). Unknown frames are left to addFrames.
 * Returns the ones replaced.
 */
function updateFrames(incoming: WallFrame[]): WallFrame[] {
  const changed = incoming.filter((f) => state.ids.has(f.id))
  if (!changed.length) return []
  const byId = new Map(changed.map((f) => [f.id, f]))
  // Same positions in the list, so the occupancy index stays right.
  state.frames.value = state.frames.value.map((f) => byId.get(f.id) ?? f)
  for (const f of changed) state.ids.set(f.id, f)
  return changed
}

export function useWall() {
  const api = useApi()

  async function load(force = false) {
    if (!import.meta.client) return
    if (state.status.value === 'loading' || (state.status.value === 'ready' && !force)) return
    state.status.value = 'loading'
    // Load timings, read by the load test (?demo=N&bench, app/canvas/bench.ts).
    performance.mark('rm:wall:start')
    try {
      if (!api.live) {
        const frames = buildDemoFrames(demoCount(openedQuery()))
        // Frames "bought" in this tab (shared/demoBuys.ts), where they still fit.
        const ids = new Set(frames.map((f) => f.id))
        const taken = new Set(frames.map((f) => `${f.x},${f.y}`))
        for (const f of readDemoBuys()) {
          if (ids.has(f.id) || taken.has(`${f.x},${f.y}`)) continue
          frames.push(f)
          ids.add(f.id)
          taken.add(`${f.x},${f.y}`)
        }
        performance.mark('rm:wall:fetched')
        index(frames, [])
      } else {
        // The whole wall in one light answer: notes come with the card.
        const [cells, { holds }] = await Promise.all([api.wall.cells(), api.wall.holds()])
        const frames = fromCells(cells)
        performance.mark('rm:wall:fetched')
        index(frames, holds)
      }
      performance.mark('rm:wall:indexed')
      state.status.value = 'ready'
    } catch (err) {
      console.error('Loading the wall failed', err)
      state.status.value = 'error'
    }
  }

  const frameAt = (x: number, y: number): WallFrame | null => {
    if (!state.occupancy || x < 0 || y < 0 || x >= WALL_SIZE || y >= WALL_SIZE) return null
    const i = state.occupancy[y * WALL_SIZE + x]!
    return i ? state.frames.value[i - 1] ?? null : null
  }

  const isFree = (x: number, y: number, size: number) => {
    if (!state.occupancy) return false
    for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) {
      const cx = x + a, cy = y + b
      if (cx < 0 || cy < 0 || cx >= WALL_SIZE || cy >= WALL_SIZE) return false
      const k = cy * WALL_SIZE + cx
      if (state.occupancy[k] || state.held?.[k]) return false
    }
    return true
  }

  const cellsTaken = computed(() => state.frames.value.reduce((s, f) => s + cellsOf(f).length, 0))
  const byId = (id: number) => state.ids.get(id) ?? null
  const byNumber = (n: number) => state.frames.value.find((f) => f.number === n) ?? null

  return {
    frames: state.frames, status: state.status, load, frameAt, isFree, cellsTaken, byId, byNumber, addFrames, updateFrames,
    isDemo: !api.live,
  }
}
