// The rings of the living wall, from the heart outwards: the heart chambers,
// the arteries, the veins and the capillaries at the edge. Colours (09.12.2026):
// Chambers in the site's own red (--accent), Arteries blue, Veins green,
// Capillaries light grey. The API's story.ts keeps its own copy: change both.
//
// tint:   faint fill of the zone on the dark wall (zones switch)
// map:    minimap fill
// accent: legend swatch, progress bar, zone border and highlight

export interface Tier {
  name: string
  tint: string
  map: string
  accent: string
}

export const TIERS: Record<number, Tier> = {
  1: { name: 'Chambers', tint: '#3A1210', map: '#6B2420', accent: '#CF312A' },
  2: { name: 'Arteries', tint: '#101A36', map: '#22386E', accent: '#4D8BFF' },
  3: { name: 'Veins', tint: '#0E2A1C', map: '#1F5A3C', accent: '#3FBF7A' },
  4: { name: 'Capillaries', tint: '#1E1C1D', map: '#3A3739', accent: '#C9C3C6' },
}

export const tierOf = (zoneId: number): Tier => TIERS[zoneId] ?? TIERS[4]!
