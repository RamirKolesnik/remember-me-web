// Founding a community (components/CommunityScroll.vue, the owner's idea,
// 27.12.2026): once enough people have settled round a frame of the visitor's,
// a parchment to name the group unrolls by itself, once per frame. Put away,
// it waits behind a red dot on the profile's button and in the profile's
// Communities (shared/profileBook.ts). Its address is /?found=<frame id>; the
// same parchment, for a community that has its name, changes it.

import { withoutBuy } from './buy.ts'
import { canFound, COMMUNITY_ABOUT_MAX, COMMUNITY_NAME_MAX, COMMUNITY_THRESHOLD, communityTextError, tidyName, touches, type CommunityTextError } from './community.ts'
import { parseId } from './nearby.ts'

type Query = Record<string, unknown>

/** The frame /?found=… asks for; null without it. */
export const foundOf = (q: Query): number | null => parseId(q.found)

/** The address with the parchment for the group round a frame, in place of the book and the purchase. */
export const foundQuery = (q: Query, frame: number): Query => ({ ...withoutBuy(q), found: String(frame) })

// ---- Which group can be named ----------------------------------------------------

/** One of the visitor's frames, with how many people settled round it (the frame not counted). */
interface Headable { id: number; members: number; inGroup: boolean }

/** Their frames whose group can be named now: enough people round it, not in somebody else's, no name yet. The biggest group first. */
export function foundable<F extends Headable>(frames: readonly F[], named: readonly { headFrameId: number }[]): F[] {
  const has = new Set(named.map((c) => c.headFrameId))
  return frames.filter((f) => canFound(f.members) && !f.inGroup && !has.has(f.id)).sort((a, b) => b.members - a.members || a.id - b.id)
}

/** Their frames a group is growing round, not enough people yet: the nearest to its name first. */
export function growing<F extends Headable>(frames: readonly F[], named: readonly { headFrameId: number }[]): F[] {
  const has = new Set(named.map((c) => c.headFrameId))
  return frames.filter((f) => f.members > 0 && !canFound(f.members) && !f.inGroup && !has.has(f.id)).sort((a, b) => b.members - a.members || a.id - b.id)
}

const LATER = 'rm.found.later'

/** The frames whose parchment was put away: it does not unroll by itself again. */
export function readLater(): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LATER) ?? '[]')
    return Array.isArray(v) ? v.filter((id): id is number => Number.isInteger(id)) : []
  } catch {
    return []
  }
}
export function writeLater(ids: readonly number[]): void {
  try {
    localStorage.setItem(LATER, JSON.stringify(ids.slice(-200)))
  } catch { /* private mode: it unrolls again on the next visit */ }
}

// ---- What the parchment still lacks -----------------------------------------------

export type FoundGap = 'name' | 'about' | 'picture' | 'signature'
export const FOUND_GAPS: Readonly<Record<FoundGap, string>> = { name: 'name', about: 'description', picture: 'picture', signature: 'signature' }

export interface FoundState { name: string; about: string; /** The picture is fine, or there is none. */ picture: boolean; signed: boolean }

/** What is still to be done before the group can be named, first things first. A picture and a description are optional, but have to be right. */
export function foundGaps(s: FoundState): FoundGap[] {
  const gaps: FoundGap[] = []
  if (communityTextError(tidyName(s.name), '')) gaps.push('name')
  if (aboutError(s.about)) gaps.push('about')
  if (!s.picture) gaps.push('picture')
  if (!s.signed) gaps.push('signature')
  return gaps
}
/** What is wrong with the description alone. */
export const aboutError = (about: string): CommunityTextError | null => communityTextError('x', about.trim())

/** What the API's answers mean, on the parchment. */
export const FOUND_ERRORS: Record<string, string> = {
  name_required: 'Give it a name.',
  name_too_long: `At most ${COMMUNITY_NAME_MAX} characters.`,
  about_too_long: `At most ${COMMUNITY_ABOUT_MAX} characters.`,
  links_not_allowed: "Links aren't allowed — an @handle is fine.",
  community_name_taken: 'Another community already has this name.',
  too_few_members: `It needs more than ${COMMUNITY_THRESHOLD} people round your frame first.`,
  in_a_community: 'This frame is already part of another community.',
  not_your_frame: "This frame isn't yours on this key.",
  unknown_photo: 'That picture expired. Upload it again.',
}

// ---- "Settle with", on the purchase's parchment -------------------------------------

/** A frame the chosen cell touches. */
interface Neighbour { id: number; number: number | null; gift: unknown; community: number | null }

/**
 * The neighbour a buyer may settle with: a member of a named community first,
 * then the oldest frame the cell touches. Null when there is nobody (a gift
 * still wrapped is nobody yet). It is only offered: the cell joins a group
 * when the buyer ticks it.
 */
export function neighbourOf<F extends Neighbour>(cell: { x: number; y: number }, frameAt: (x: number, y: number) => F | null): F | null {
  const near: F[] = []
  touches(cell.x, cell.y, (x, y) => {
    const f = frameAt(x, y)
    if (f && f.gift !== 'wrapped' && !near.includes(f)) near.push(f)
    return false
  })
  near.sort((a, b) => Number(!a.community) - Number(!b.community) || (a.number ?? Infinity) - (b.number ?? Infinity) || a.id - b.id)
  return near[0] ?? null
}
