// The profile in the book (components/PurchaseBook.vue, the Profile tab; the
// owner's pick of 25.12.2026, "the charter and its seals"): its address, its
// pages and how the book turns between them and the purchase, the seals a
// key's frames carry, the ledger, the profile form's rules and the red dot of
// a new seal on the header's button.
//
// Every owner key has a profile from its first frame on (the API makes it):
// every frame of the key is on it, always public. A key with no frame yet
// sees what the profile will be; one that only gave gifts sees its gifts.
//
// Anybody else's profile opens in the same book, to read only (the guest
// book, the owner's pick of 26.12.2026): /?who=<handle>, three bookmarks.

import { withoutBuy, type BuyMode } from './buy.ts'
import { BIO_MAX, HANDLE_MAX, handleError, normalizeHandle, PROFILE_NAME_MAX } from './profile.ts'
import { RANK_PAGES, type RankPage } from './ranks.ts'
import { cardSeals } from './tags.ts'
import { containsLink, FOUNDERS, HEART_NEIGHBOURS, type Milestones, type TagId } from './wall.ts'

/** The profile's pages: the bookmarks' and the form behind Overview's "Edit". */
export type ProfilePage = 'overview' | 'edit' | 'medals' | 'frames' | 'gifts' | 'key'

/** The bookmarks on the right edge, top to bottom. */
export const PROFILE_MARKS = ['overview', 'medals', 'frames', 'gifts', 'key'] as const
export type ProfileMark = typeof PROFILE_MARKS[number]

const PAGES: readonly ProfilePage[] = ['overview', 'edit', 'medals', 'frames', 'gifts', 'key']

type Query = Record<string, unknown>

/** The page /?profile=… asks for (Overview when it names none); null without ?profile. */
export function profileOf(q: Query): ProfilePage | null {
  if (!('profile' in q) || q.profile === undefined) return null
  const p = String(q.profile ?? '')
  return (PAGES as readonly string[]).includes(p) ? (p as ProfilePage) : 'overview'
}

/** A link that opens the book at the profile. */
export function meLink(page: ProfilePage = 'overview'): { path: string; query: Record<string, string> } {
  return { path: '/', query: { profile: page } }
}

/** The address with the book at a page of the profile: the purchase's part goes. */
export function profileQuery(q: Query, page: ProfilePage): Query {
  return { ...withoutBuy(q), profile: page }
}

/** The address with the book at the purchase (For me or a gift): the profile's part goes. */
export function buyQuery(q: Query, mode: BuyMode): Query {
  return { ...withoutBuy(q), buy: mode }
}

/** Old "My frames" addresses (/me, /me#profile, /me#community-12) → the profile's page. */
export function meLegacyPage(hash: string): ProfilePage {
  if (hash === '#profile') return 'edit'
  if (hash.startsWith('#community-')) return 'frames'
  return 'overview'
}

// ---- Somebody's profile, to read -----------------------------------------------

/** The bookmarks of somebody's profile, top to bottom: no gifts, no key, nothing to edit. */
export const GUEST_MARKS = ['overview', 'medals', 'frames'] as const
export type GuestPage = typeof GUEST_MARKS[number]

/** Whose profile /?who=<handle>&page=… opens and at which page; null without a handle. */
export function guestOf(q: Query): { handle: string; page: GuestPage } | null {
  const handle = normalizeHandle(typeof q.who === 'string' ? q.who : '').slice(0, HANDLE_MAX + 1)
  if (!handle) return null
  const p = String(q.page ?? '')
  return { handle, page: (GUEST_MARKS as readonly string[]).includes(p) ? (p as GuestPage) : 'overview' }
}

/** The address with the book at a page of somebody's profile (Overview goes unsaid). */
export function guestQuery(q: Query, handle: string, page: GuestPage = 'overview'): Query {
  return { ...withoutBuy(q), who: handle, ...(page === 'overview' ? {} : { page }) }
}

/** A link that opens the book at somebody's profile. */
export function guestLink(handle: string): { path: string; query: Record<string, string> } {
  return { path: '/', query: { who: handle } }
}

/** A profile's link to share: /p/?u=<handle>, a prerendered page (it answers 200) that opens the book. */
export function profileLink(origin: string, baseURL: string, handle: string): string {
  const base = `/${baseURL.replace(/^\/+|\/+$/g, '')}/`.replace(/\/+/g, '/')
  return `${origin.replace(/\/+$/, '')}${base}p/?u=${encodeURIComponent(handle)}`
}

/** "Fly through all": every frame in turn, oldest first (/?tour=…); null when there is nothing to tour. */
export function tourLink(frames: readonly { number: number | null }[]): { path: string; query: { tour: string } } | null {
  const numbers = frames.map((f) => f.number).filter((n) => n !== null)
  return numbers.length > 1 ? { path: '/', query: { tour: numbers.join(',') } } : null
}

// ---- The pages' order ----------------------------------------------------------

/**
 * What a page of the book shows: a step of the purchase, a page of the
 * profile, one of the ranks (shared/ranks.ts) or of somebody's profile (whose:
 * useGuestBook).
 */
export type BookLeaf =
  | { tab: 'buy'; mode: BuyMode; step: number }
  | { tab: 'profile'; page: ProfilePage }
  | { tab: 'ranks'; page: RankPage }
  | { tab: 'guest'; page: GuestPage }

/** The book's order: For me's steps, the gift's, the profile's pages, the ranks, then somebody's profile, as the tabs and bookmarks sit. */
export function leafRank(l: BookLeaf): number {
  if (l.tab === 'buy') return (l.mode === 'gift' ? 10 : 0) + l.step
  if (l.tab === 'guest') return 40 + GUEST_MARKS.indexOf(l.page)
  if (l.tab === 'ranks') return 30 + RANK_PAGES.indexOf(l.page)
  return 20 + PAGES.indexOf(l.page)
}

/** Which way the page turns: 1 forward, -1 back, 0 for the same page. */
export function leafTurn(from: BookLeaf, to: BookLeaf): -1 | 0 | 1 {
  return Math.sign(leafRank(to) - leafRank(from)) as -1 | 0 | 1
}

/** Who can open which bookmark: a key with frames all of them, one with only gifts its gifts and its key. */
export function markOpen(mark: ProfileMark, has: { frames: boolean; gifts: boolean }): boolean {
  if (mark === 'overview') return true
  if (mark === 'gifts' || mark === 'key') return has.frames || has.gifts
  return has.frames
}

/** The page the book shows for an asked one: a locked page shows Overview instead. */
export function shownPage(page: ProfilePage, has: { frames: boolean; gifts: boolean }): ProfilePage {
  if (page === 'edit') return has.frames ? 'edit' : 'overview'
  return markOpen(page, has) ? page : 'overview'
}

// ---- Seals -------------------------------------------------------------------

/** A tag as a wax seal of the profile: what it is and the frames that carry it. */
export interface Seal {
  id: TagId
  label: string
  /** One line on what it means (as on the frame cards). */
  title: string
  /** Frames of the key that carry it. */
  count: number
  /** Their ids, in the order given (oldest first). */
  frames: number[]
}

/** Every seal, in the board's order. */
export const SEAL_ORDER: readonly TagId[] = ['founder', 'lucky', 'heart-neighbour', 'first-wave', 'first-in-zone', 'last-spot']

const SEAL_WORDS: Record<TagId, { label: string; title: string }> = {
  'founder': { label: 'Founder', title: `One of the first ${FOUNDERS.toLocaleString('en-US')} frames on the wall` },
  'lucky': { label: 'Lucky number', title: 'A number people chase, like #777, #5000 or #12345' },
  'heart-neighbour': { label: 'Heart neighbour', title: `Right next to the heart · one of ${HEART_NEIGHBOURS} spots` },
  'first-wave': { label: 'First wave', title: 'Bought before the second wave opened' },
  'first-in-zone': { label: 'First in zone', title: 'The first frame in its zone' },
  'last-spot': { label: 'Last spot', title: 'Took the last free spot in its zone' },
}

interface Framed { id: number; number: number | null; x: number; y: number; size: number }

/**
 * The seals of a key's frames, every one of the six, earned or not. A frame
 * carries the seals its card shows (cardSeals): "First wave" waits for the
 * second wave to open, until then every frame would have it.
 */
export function sealsOf(frames: readonly Framed[], m: Milestones | null): Seal[] {
  const by = new Map<TagId, number[]>(SEAL_ORDER.map((id) => [id, []]))
  for (const f of frames) {
    for (const s of cardSeals(f, m)) if (s.id !== 'heart') by.get(s.id)?.push(f.id)
  }
  return SEAL_ORDER.map((id) => ({ id, ...SEAL_WORDS[id], count: by.get(id)!.length, frames: by.get(id)! }))
}

/** The seals as "founder:2,lucky:1": what the owner has seen, kept in the browser. */
export function sealTally(seals: readonly Seal[]): string {
  return seals.filter((s) => s.count > 0).map((s) => `${s.id}:${s.count}`).join(',')
}

/**
 * A seal the owner has not seen yet: a new kind, or one more of a kind. A
 * browser that kept no tally yet has seen them all: it starts its tally
 * from what there is (useMe), so only seals that come later light the dot.
 */
export function hasNewSeal(seals: readonly Seal[], seen: string | null): boolean {
  if (seen === null) return false
  const before = new Map<string, number>()
  for (const part of (seen ?? '').split(',')) {
    const [id, n] = part.split(':')
    if (id && Number.isFinite(Number(n))) before.set(id, Number(n))
  }
  return seals.some((s) => s.count > (before.get(s.id) ?? 0))
}

// ---- The ledger --------------------------------------------------------------

const DAY = 86_400_000

/** Days on the wall since the first frame became the key's (at least 1). */
export function daysOnWall(first: number | null, now: number): number {
  return first === null ? 0 : Math.max(1, Math.round((now - first) / DAY))
}

/** "Dec 7": a day in the book. */
export function shortDay(ms: number | null): string {
  return ms === null ? '' : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** The portrait's side on a profile's left page, art pixels: smaller over a two-line name or a long bio, so the words fit under it. */
export function portraitOf(p: { name: string; bio: string }): number {
  return p.bio.length + (p.name.length > 20 ? 40 : 0) > 90 ? 20 : 30
}

/** #4,812 */
export const hashNum = (n: number | null): string => (n ? `#${n.toLocaleString('en-US')}` : '')

// ---- The profile form ----------------------------------------------------------

/** What the API's profile errors mean, for the form. */
export const PROFILE_ERRORS: Record<string, string> = {
  handle_too_short: 'At least 3 characters.',
  handle_too_long: 'At most 24 characters.',
  handle_chars: 'Only letters, digits and _.',
  handle_reserved: "That one's reserved. Try another.",
  handle_taken: "Someone's already @that. Try another.",
  name_required: 'Add a name.',
  links_not_allowed: "Links aren't allowed — an @handle is fine.",
  no_frames: 'A profile needs at least one frame of yours on the wall.',
  unknown_photo: 'That photo expired. Upload it again.',
}

export interface ProfileForm { handle: string; name: string; bio: string }

/** What is wrong with the form as typed, field by field ('' for fine). */
export function profileFormErrors(f: ProfileForm): { handle: string; name: string; bio: string } {
  const h = normalizeHandle(f.handle)
  const he = handleError(h)
  return {
    handle: he ? PROFILE_ERRORS[he]! : '',
    name: !f.name.trim() ? PROFILE_ERRORS.name_required!
      : f.name.trim().length > PROFILE_NAME_MAX ? `At most ${PROFILE_NAME_MAX} characters.`
        : containsLink(f.name) ? PROFILE_ERRORS.links_not_allowed! : '',
    bio: f.bio.trim().length > BIO_MAX ? `At most ${BIO_MAX} characters.`
      : containsLink(f.bio) ? PROFILE_ERRORS.links_not_allowed! : '',
  }
}

// ---- The key -----------------------------------------------------------------

/** The owner key on the page: its ends only, the middle dotted out. */
export function maskedKey(key: string): string {
  return key.length < 13 ? key : `${key.slice(0, 8)}-••••-••••-${key.slice(-5)}`
}

/** The key's file ("Download"): the key and where to paste it. */
export function keyFileText(key: string): string {
  return `The Living Wall — your key\n\n${key}\n\nThis key is how you prove your frames and gifts are yours, on any device.\n`
    + 'On the site, open your profile (the button at the top right), turn to Key and paste it there. Keep it private.\n'
}

/** Saves the key as a text file. */
export function downloadKey(key: string): void {
  const url = URL.createObjectURL(new Blob([keyFileText(key)], { type: 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'living-wall-key.txt'
  a.click()
  URL.revokeObjectURL(url)
}
