// Pixel glyphs for what lights up the wall (21.12.2026): the tags, My frames,
// the heart. 7×7 bitmaps ('#' = lit) drawn in the tag's colour with a dark copy
// one pixel lower (components/TagGlyph.vue): Find's chips, a frame's tags in
// Find, the lit ribbon. The pixel fonts have no ★ ✦ ♡ of their own, and the
// fallback glyphs looked blurry next to the leather.
import type { TagId } from './wall.ts'

export type GlyphId = TagId | 'mine' | 'heart'

export const GLYPHS: Record<GlyphId, readonly string[]> = {
  'founder': [
    '...#...',
    '...#...',
    '#######',
    '.#####.',
    '..###..',
    '.##.##.',
    '.#...#.',
  ],
  'lucky': [
    '...#...',
    '...#...',
    '..###..',
    '#######',
    '..###..',
    '...#...',
    '...#...',
  ],
  'heart-neighbour': [
    '.......',
    '.##.##.',
    '#..#..#',
    '#.....#',
    '.#...#.',
    '..#.#..',
    '...#...',
  ],
  'first-in-zone': [
    '.......',
    '...#...',
    '..###..',
    '..###..',
    '.#####.',
    '.#####.',
    '#######',
  ],
  'last-spot': [
    '.......',
    '.#####.',
    '.#####.',
    '.#####.',
    '.#####.',
    '.#####.',
    '.......',
  ],
  'first-wave': [
    '.......',
    '.##..#.',
    '#..##..',
    '.......',
    '.##..#.',
    '#..##..',
    '.......',
  ],
  'mine': [
    '.......',
    '..###..',
    '.#####.',
    '.#####.',
    '.#####.',
    '..###..',
    '.......',
  ],
  'heart': [
    '.......',
    '.##.##.',
    '#######',
    '#######',
    '.#####.',
    '..###..',
    '...#...',
  ],
}
