// Purchases on the demo site (no API): "Pay" puts the frame straight on the
// demo wall, with no checkout and no money, so the whole purchase (the
// finale on the wall, the postcard, "You") can be tried locally. Kept in this tab's
// sessionStorage: a reload keeps them, a new tab starts clean.

import type { WallFrame } from '../composables/useWall.ts'
import { initialsOf } from './frames.ts'
import { GIFT_NAME } from './gifts.ts'
import { swatchOf } from './swatches.ts'

const KEY = 'rm.demo.buys'

export interface DemoBuy {
  x: number
  y: number
  name: string
  note: string
  photo: string | null
  gift: boolean
}

export function parseDemoBuys(raw: string | null): WallFrame[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((f): f is WallFrame => !!f && typeof f === 'object' && Number.isInteger(f.id) && Number.isInteger(f.x) && Number.isInteger(f.y)) : []
  } catch {
    return []
  }
}

export function readDemoBuys(): WallFrame[] {
  try {
    return parseDemoBuys(sessionStorage.getItem(KEY))
  } catch {
    return []
  }
}

/** The frame a demo purchase puts on the wall: the next id and number after `frames`. */
export function demoFrame(buy: DemoBuy, frames: readonly WallFrame[], now = Date.now()): WallFrame {
  let id = 0
  let number = 0
  for (const f of frames) {
    if (f.id > id) id = f.id
    if ((f.number ?? 0) > number) number = f.number!
  }
  id += 1
  const [color, ink] = swatchOf(id, buy.x, buy.y, 1)
  return {
    id, number: number + 1, x: buy.x, y: buy.y, size: 1,
    name: buy.gift ? GIFT_NAME : buy.name.trim(),
    note: buy.gift ? '' : buy.note.trim(),
    color, ink, initials: buy.gift ? '' : initialsOf(buy.name),
    placedAt: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(now),
    liveAt: now,
    photoUrl: buy.gift ? null : buy.photo,
    country: null,
    gift: buy.gift ? 'wrapped' : null,
    community: null,
  }
}

export function saveDemoBuy(frame: WallFrame): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...readDemoBuys(), frame]))
  } catch { /* full or blocked: the frame stays until the wall reloads */ }
}
