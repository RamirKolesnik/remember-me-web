// What the wall page lights up in yellow: one filter at a time, a tag, a
// country, a community (its outline, not its frames) or "My frames" (the
// frames this visitor bought).
import { countryName } from './countries.ts'
import { hasTag, TAG_STYLE } from './tags.ts'
import type { Milestones, TagId } from './wall.ts'
import type { GlyphId } from './glyphs.ts'

export type Lit = { tag: TagId | null; country: string | null; community: number | null; mine: boolean }

type LitFrame = { id: number; number: number | null; x: number; y: number; size: number; country?: string | null }

/** The frames lit by the filter; none when nothing is lit. A community lights its outline, not its frames. */
export function litFrames<F extends LitFrame>(frames: readonly F[], lit: Lit, mine: readonly F[], milestones: Milestones | null): F[] {
  if (lit.mine) return [...mine]
  if (lit.tag) return frames.filter((f) => hasTag(f, lit.tag!, milestones))
  return lit.country ? frames.filter((f) => f.country === lit.country) : []
}

/** What the ribbon under the header shows by its words: a tag's pixel glyph, a flag or the community icon. */
export type LitGlyph = GlyphId | 'community'

/** The ribbon under the header: what is lit up right now, or null. `name` is the lit community's. */
export function litLabel(lit: Lit, count: number, name?: string | null): { glyph: LitGlyph | null; flag: string | null; label: string; count: number } | null {
  if (lit.mine) return { glyph: 'mine', flag: null, label: 'My frames', count }
  if (lit.tag) return { glyph: lit.tag, flag: null, label: TAG_STYLE[lit.tag].plural, count }
  if (lit.country) return { glyph: null, flag: lit.country, label: countryName(lit.country), count }
  if (lit.community) return { glyph: 'community', flag: null, label: name || 'Community', count }
  return null
}

/** Esc with no card or panel open: the filter goes, one kind at a time. */
export function escapeLit(lit: Lit): Lit {
  if (lit.tag) return { ...lit, tag: null }
  if (lit.country) return { ...lit, country: null }
  if (lit.community) return { ...lit, community: null }
  return { ...lit, mine: false }
}
