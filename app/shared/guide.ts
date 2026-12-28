// The guide (/guide, pages/guide.vue, the owner's pick of 28.12.2026): how the
// wall works, what can be done on it, and its rules, on one long scroll. Here
// are its chapters, their links and the facts that come from the wall's rules
// (shared/wall.ts), so the guide cannot say anything the wall does not do.
import { tierOf } from './tiers.ts'
import { formatUsd, WAVE_UNLOCK_SHARE, ZONE_POINTS, ZONES, type Zone, type ZoneId } from './wall.ts'

/** The guide's three parts, in their order on the scroll. */
export const GUIDE_PARTS = [
  { id: 'use', title: 'What you can do' },
  { id: 'works', title: 'How it works' },
  { id: 'rules', title: 'The rules' },
] as const
export type GuidePart = typeof GUIDE_PARTS[number]['id']

/** The chapters in their order. The ids are in links people may keep: do not rename them. `mark`: the words on its bookmark. */
export const CHAPTERS = [
  { id: 'wall', part: 'use', mark: 'The wall', title: 'The wall and its heart' },
  { id: 'find', part: 'use', mark: 'Find', title: 'Find somebody' },
  { id: 'claim', part: 'use', mark: 'Claim a cell', title: 'Claim your cell' },
  { id: 'gift', part: 'use', mark: 'Gifts', title: 'Give a cell' },
  { id: 'share', part: 'use', mark: 'Share', title: 'Share your frame' },
  { id: 'key', part: 'use', mark: 'Your key', title: 'Your profile and your key' },
  { id: 'community', part: 'use', mark: 'Communities', title: 'Start a community' },
  { id: 'prices', part: 'works', mark: 'Prices', title: 'Rings and prices' },
  { id: 'seals', part: 'works', mark: 'Seals', title: 'Wax seals' },
  { id: 'ranks', part: 'works', mark: 'Ranks', title: 'Ranks and points' },
  { id: 'content', part: 'rules', mark: 'What can go up', title: 'What can go on the wall' },
  { id: 'privacy', part: 'rules', mark: 'Privacy', title: 'What everybody sees' },
  { id: 'forever', part: 'rules', mark: 'Forever', title: 'How forever works' },
] as const satisfies readonly { id: string; part: GuidePart; mark: string; title: string }[]
export type ChapterId = typeof CHAPTERS[number]['id']

export const chapterTitle = (id: ChapterId): string => CHAPTERS.find((c) => c.id === id)!.title

/** The guide, or one chapter of it. */
export function guideLink(id?: ChapterId): { path: string; hash?: string } {
  return id ? { path: '/guide', hash: `#${id}` } : { path: '/guide' }
}

/** "#gift" → the chapter; anything else → null. */
export function chapterOf(hash: string): ChapterId | null {
  const id = hash.replace(/^#/, '')
  return CHAPTERS.find((c) => c.id === id)?.id ?? null
}

/** The chapter being read: the last one that begins above the line `at`; null above the first. `tops`: where each begins, in order. */
export function readingAt(tops: readonly { id: ChapterId; top: number }[], at: number): ChapterId | null {
  let now: ChapterId | null = null
  for (const t of tops) if (t.top <= at) now = t.id
  return now
}

export interface RingRow {
  id: ZoneId
  name: string
  color: string
  /** The first price and the last. */
  from: string
  to: string
  /** What opens it. */
  opens: string
  points: number
}

const names = (zones: readonly Zone[]) => zones.map((z) => tierOf(z.id).name).join(' and ')
const SHARE = WAVE_UNLOCK_SHARE === 0.5 ? 'half' : `${Math.round(WAVE_UNLOCK_SHARE * 100)}%`

/** What opens a wave: "From the start", "When half of Veins is sold". */
export function waveOpens(wave: number): string {
  if (wave === 1) return 'From the start'
  const before = ZONES.filter((z) => z.wave === wave - 1)
  return `When ${SHARE} of ${names(before)} is sold`
}

/** The rings, from the heart outwards. */
export function ringRows(): RingRow[] {
  return ZONES.map((z) => ({
    id: z.id,
    name: tierOf(z.id).name,
    color: tierOf(z.id).accent,
    from: formatUsd(z.stepsCents[0]!),
    to: formatUsd(z.stepsCents.at(-1)!),
    opens: waveOpens(z.wave),
    points: ZONE_POINTS[z.id],
  }))
}

/** How many prices every ring goes through, in a word when it is a small number. */
export const PRICE_STEPS = ZONES[0]!.stepsCents.length
