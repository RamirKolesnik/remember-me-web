// How tags look on the site and what the wall's filter shows. The rules of
// which frame gets which tag are in wall.ts (tagsOf), shared with the API.
// Keep the colours in step with TAG_COLOR in the API's story.ts.
import { isHeart, tagsOf, zoneOfFrame, type Milestones, type TagId } from './wall.ts'
import { tierOf } from './tiers.ts'

/** The heart's own red (--heart). */
export const HEART_COLOR = '#FF3B52'

/** A frame's zone colour, or the heart's red: its row on a profile. */
export function frameAccent(f: { x: number; y: number; size: number }): string {
  return isHeart(f.x, f.y, f.size) ? HEART_COLOR : tierOf(zoneOfFrame(f.x, f.y, f.size).id).accent
}

export const TAG_STYLE: Record<TagId, { color: string; icon: string; plural: string }> = {
  'founder': { color: '#FF3B52', icon: '★', plural: 'Founders' },
  'first-wave': { color: '#5ED3C4', icon: '≈', plural: 'First wave' },
  'first-in-zone': { color: '#8BDB96', icon: '▲', plural: 'First in zone' },
  'last-spot': { color: '#FF9F43', icon: '■', plural: 'Last spots' },
  'lucky': { color: '#FFD27A', icon: '✦', plural: 'Lucky numbers' },
  'heart-neighbour': { color: '#FF8FA2', icon: '♡', plural: 'Heart neighbours' },
}

/**
 * Tags the wall can be filtered by, in the filter bar's order. Zones have
 * their own switch, and "First wave" is every frame until wave 2 opens.
 */
export const FILTER_TAGS: readonly TagId[] = ['founder', 'lucky', 'heart-neighbour', 'first-in-zone', 'last-spot']

export const isFilterTag = (id: TagId): boolean => FILTER_TAGS.includes(id)

/** The filter's rim on the wall: one bright yellow for every tag. */
export const SPOTLIGHT_COLOR = '#FFE14D'

interface Framed { number: number | null; x: number; y: number; size: number }

/** Frames with each filter tag, counted in one pass over the wall. */
export function tagCounts(frames: readonly Framed[], m: Milestones | null): Record<TagId, number> {
  const counts = Object.fromEntries(Object.keys(TAG_STYLE).map((k) => [k, 0])) as Record<TagId, number>
  for (const f of frames) for (const t of tagsOf(f, m)) counts[t.id]++
  return counts
}

export const hasTag = (f: Framed, id: TagId, m: Milestones | null): boolean => tagsOf(f, m).some((t) => t.id === id)

/** What a frame wears: its zone (or the heart), then its tags. */
export interface FramePill {
  key: string
  label: string
  icon: string
  color: string
  title: string
  /** The tag, for its pixel glyph; null for the zone and the heart. */
  tag: TagId | null
  /** Tags the wall's filter has: clicking one lights them all up. */
  filter: TagId | null
}

/** A wax seal on a frame's card (canvas/frameCard.ts): one of its tags, or the heart itself. */
export interface CardSeal {
  id: TagId | 'heart'
  label: string
  title: string
  /** Tags the wall's filter has: clicking the seal lights them all up. */
  filter: TagId | null
}

/**
 * The seals on a frame's card (22.12.2026): its tags, most special first.
 * "First wave" waits for the second wave to open (until then every frame has
 * it); the heart's owner gets the heart's own seal.
 */
export function cardSeals(f: Framed, m: Milestones | null): CardSeal[] {
  const list: CardSeal[] = []
  if (isHeart(f.x, f.y, f.size)) list.push({ id: 'heart', label: 'The heart', title: 'One of one: the heart of the wall', filter: null })
  for (const tag of tagsOf(f, m)) {
    if (tag.id === 'first-wave' && m && m.firstWaveLast === null) continue
    list.push({ id: tag.id, label: tag.label, title: tag.title, filter: isFilterTag(tag.id) ? tag.id : null })
  }
  return list
}

export function framePills(f: Framed, m: Milestones | null): FramePill[] {
  const list: FramePill[] = []
  if (isHeart(f.x, f.y, f.size)) {
    list.push({ key: 'heart', label: 'Heart', icon: '♥', color: 'var(--heart)', title: 'The heart of the wall · one of one', tag: null, filter: null })
  } else {
    const t = tierOf(zoneOfFrame(f.x, f.y, f.size).id)
    list.push({ key: 'zone', label: t.name, icon: '●', color: t.accent, title: `In the ${t.name}`, tag: null, filter: null })
  }
  for (const tag of tagsOf(f, m)) {
    const st = TAG_STYLE[tag.id]
    list.push({ key: tag.id, label: tag.label, icon: st.icon, color: st.color, title: tag.title, tag: tag.id, filter: isFilterTag(tag.id) ? tag.id : null })
  }
  return list
}
