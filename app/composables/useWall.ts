import { demoCountry } from '~/shared/countries'
import { cellsOf, overlapsHeart, WALL_SIZE, type FrameSize } from '~/shared/wall'
import type { GiftState } from '~/shared/gifts'

/** What a wrapped gift is called until its recipient names it. */
export const GIFT_NAME = 'A gift'
import { wallWindows } from '~/shared/windows'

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
  /** 'wrapped': a paid gift nobody has opened yet, shown as a gift box. */
  gift: GiftState
  /** The named community the frame belongs to (as a member or its head), if any. */
  community: number | null
}

export interface ApiFrame {
  id: number
  number: number | null
  x: number
  y: number
  size: number
  name: string
  note: string
  photoUrl: string | null
  country?: string | null
  placedAt: string | null
  gift?: GiftState
  community?: number | null
}

/** Swatches shown while a photo loads, or when there is none. */
const PALETTE: readonly [string, string][] = [
  ['#C9C3F0', '#3C3489'], ['#F4C0D1', '#72243E'], ['#9FE1CB', '#085041'],
  ['#FAC775', '#633806'], ['#B5D4F4', '#0C447C'], ['#F5C4B3', '#712B13'],
  ['#C0DD97', '#27500A'], ['#D3D1C7', '#444441'],
]

const initialsOf = (name: string) =>
  name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || '?'

const monthOf = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : ''

export function fromApi(f: ApiFrame): WallFrame {
  const [color, ink] = PALETTE[f.id % PALETTE.length]!
  const gift: GiftState = f.gift === 'wrapped' || f.gift === 'unwrapped' ? f.gift : null
  // A wrapped gift has no name yet: it reads "A gift" everywhere.
  const name = gift === 'wrapped' ? GIFT_NAME : f.name
  return {
    id: f.id, number: f.number ?? null, x: f.x, y: f.y, size: f.size as FrameSize, name, note: gift === 'wrapped' ? '' : f.note,
    gift,
    color, ink, initials: gift === 'wrapped' ? '' : initialsOf(f.name), placedAt: monthOf(f.placedAt),
    liveAt: f.placedAt ? Date.parse(f.placedAt) : null, photoUrl: f.photoUrl,
    country: typeof f.country === 'string' && /^[A-Z]{2}$/.test(f.country) ? f.country : null,
    community: typeof f.community === 'number' && f.community > 0 ? f.community : null,
  }
}

const FIRST = ['Aziza', 'Timur', 'Lena', 'Diego', 'Mei', 'Omar', 'Sofia', 'Ravi', 'Nodira', 'Jonas', 'Aiko', 'Malik', 'Elif', 'Kofi', 'Ana', 'Yusuf', 'Ingrid', 'Bekzod', 'Chloe', 'Arjun']
const LAST = ['K.', 'R.', 'M.', 'S.', 'T.', 'B.', 'A.', 'L.', 'N.', 'H.']
const NOTES = [
  'Was here before it was cool.', 'Hi mom!', 'Say hi on insta — @{h}', 'To whoever finds this: be kind today.',
  'First frame I ever bought. Not the last.', 'Remember us — {n} & friends, Tashkent.', 'Find me on X: @{h}',
  'Ship it.', 'Forever is a long time. Good.', 'Painter, runner, dad. @{h}',
]

/** Deterministic demo wall, used when no API is configured. */
function buildDemoFrames(): WallFrame[] {
  let seed = 20261122
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const taken = new Uint8Array(WALL_SIZE * WALL_SIZE)
  const fits = (x: number, y: number, n: number) => {
    if (x < 0 || y < 0 || x + n > WALL_SIZE || y + n > WALL_SIZE || overlapsHeart(x, y, n)) return false
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (taken[(y + j) * WALL_SIZE + x + i]) return false
    return true
  }
  const frames: WallFrame[] = []
  const gauss = () => rnd() + rnd() + rnd() - 1.5
  for (let t = 0; t < 12000 && frames.length < 1800; t++) {
    const n: FrameSize = 1
    const spread = rnd() < 0.85 ? 34 : 160
    const x = Math.round(WALL_SIZE / 2 + gauss() * spread)
    const y = Math.round(WALL_SIZE / 2 + gauss() * spread)
    if (!fits(x, y, n)) continue
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) taken[(y + j) * WALL_SIZE + x + i] = 1
    const [color, ink] = PALETTE[Math.floor(rnd() * PALETTE.length)]!
    // About one in forty demo frames is a gift nobody has opened yet.
    const wrapped = rnd() < 0.025
    const first = FIRST[Math.floor(rnd() * FIRST.length)]!
    const last = LAST[Math.floor(rnd() * LAST.length)]!
    const handle = `${first.toLowerCase()}.${Math.floor(rnd() * 90 + 10)}`
    const note = NOTES[Math.floor(rnd() * NOTES.length)]!.replace('{h}', handle).replace('{n}', first)
    frames.push({
      id: frames.length + 1, number: frames.length + 1, x, y, size: n,
      name: wrapped ? GIFT_NAME : `${first} ${last}`, note: wrapped ? '' : note,
      color, ink, initials: wrapped ? '' : first[0]! + last[0]!,
      placedAt: `${['Sep', 'Oct', 'Nov'][Math.floor(rnd() * 3)]} 2026`, liveAt: null, photoUrl: null,
      country: wrapped ? null : demoCountry(frames.length + 1),
      gift: wrapped ? 'wrapped' : null,
      community: null,
    })
  }
  return frames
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
    try {
      if (!api.live) {
        index(buildDemoFrames(), [])
      } else {
        const windows = wallWindows(WALL_SIZE)
        const parts = await Promise.all(windows.map(([x0, y0, x1, y1]) =>
          api.get<{ frames: ApiFrame[] }>(`/wall/frames?x0=${x0}&y0=${y0}&x1=${x1}&y1=${y1}`)))
        const { holds } = await api.get<{ holds: { x: number; y: number; size: number }[] }>('/wall/holds')
        const byId = new Map<number, WallFrame>()
        for (const p of parts) for (const f of p.frames) byId.set(f.id, fromApi(f))
        index([...byId.values()], holds)
      }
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
