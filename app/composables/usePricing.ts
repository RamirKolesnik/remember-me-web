import { milestonesOf, NOTHING_SOLD, pricing, zoneOfCell, type Milestones, type Pricing, type Sold, type ZoneId } from '~/shared/wall'
import type { WallFrame } from '~/composables/useWall'


/** Frames per zone on the demo wall (no API). */
function soldOnWall(frames: readonly WallFrame[]): Sold {
  const sold: Record<ZoneId, number> = { ...NOTHING_SOLD }
  for (const f of frames) {
    if (f.size !== 1) continue // the heart is not in any zone's count
    sold[zoneOfCell(f.x, f.y).id]++
  }
  return sold
}

/**
 * Current prices and waves. Live: from the shared poll (useLive, every 10 s
 * while the tab is visible). Demo: worked out from the demo wall.
 * `pricing` is null until the first answer arrives.
 */
export function usePricing() {
  const api = useApi()
  const { frames } = useWall()
  const live = useLive()

  const sold = computed<Sold | null>(() => {
    const s = live.pricing.value?.sold
    return s ? { 1: Number(s['1'] ?? 0), 2: Number(s['2'] ?? 0), 3: Number(s['3'] ?? 0), 4: Number(s['4'] ?? 0) } : null
  })
  const current = computed<Pricing | null>(() => {
    if (!api.live) return pricing(soldOnWall(frames.value))
    return sold.value ? pricing(sold.value) : null
  })
  /** Zone ids not on sale yet. */
  const closedZones = computed<ZoneId[]>(() => current.value?.zones.filter((z) => !z.open).map((z) => z.zone.id) ?? [])

  /** First wave, first frame and last spot of each zone: for the tags (tagsOf). Null until known. */
  const milestones = computed<Milestones | null>(() =>
    api.live ? live.pricing.value?.milestones ?? null : milestonesOf(frames.value))

  return { pricing: current, closedZones, milestones, refresh: live.refresh }
}
