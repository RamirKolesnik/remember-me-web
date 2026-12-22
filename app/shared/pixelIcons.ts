// The site's icons: Pixelarticons (https://pixelarticons.com, MIT License,
// Copyright (c) Gerrit Halfmann), drawn on a 24×24 grid in 2×2 blocks, so at
// 24 px one block is 2 px, the same grid as the site's pixel corners.
// A few icons also have a 12×12 bitmap ('#' = lit pixel), used at 12 px,
// where the 24-grid paths would land on half pixels.

/** Pixelarticons paths, viewBox 0 0 24 24. */
export const PIXEL_ICONS = {
  // search — Find
  search: 'M22 22h-2v-2h2v2Zm-2-2h-2v-2h2v2Zm-6-2H6v-2h8v2Zm4 0h-2v-2h2v2ZM6 16H4v-2h2v2Zm10 0h-2v-2h2v2ZM4 14H2V6h2v8Zm14 0h-2V6h2v8ZM6 6H4V4h2v2Zm10 0h-2V4h2v2Zm-2-2H6V2h8v2Z',
  // audio-waveform — Live
  feed: 'M3 7h2v5H3zm4 0h2v13H7zm4-3h2v16h-2zm4 0h2v13h-2zM5 5h2v2H5zm4 15h2v2H9zm4-18h2v2h-2zm4 15h2v2h-2zm2-5h2v5h-2zm2-2h2v2h-2zM1 12h2v2H1z',
  // globe — Countries
  globe: 'M6 2h12v2H6zm0 18h12v2H6zM4 4h2v2H4zm5 0h2v2H9zm0 14h2v2H9zm4 0h2v2h-2zM7 6h2v12H7zm8 0h2v12h-2zm-2-2h2v2h-2zm7 0h-2v2h2zM2 6h2v12H2zm20 0h-2v12h2zM4 18h2v2H4zm16 0h-2v2h2z M3 11h18v2H3z',
  // users — Communities
  people: 'M5 2h6v2H5zm10 0h4v2h-4zM5 10h6v2H5zm10 0h4v2h-4zm4-6h2v6h-2zm-8 0h2v6h-2zM3 4h2v6H3zM0 18h2v4H0zm14 0h2v4h-2zm8 0h2v4h-2zM4 14h8v2H4zm12 0h4v2h-4zM2 16h2v2H2zm10 0h2v2h-2zm8 0h2v2h-2z',
  // dollar — Prices
  prices: 'M17 18h-4v4h-2v-4H7v-2h10v2Zm2-2h-2v-3h2v3Zm-2-3H7v-2h10v2ZM7 11H5V8h2v3Zm6-5h4v2H7V6h4V2h2v4Z',
  // map
  map: 'M4 20h2v2H2V6h2v14Zm12 0h2v2h-4v-2h-2v-2h2V8h-2V6h4v14Zm-8 0H6v-2h2v2Zm12 0h-2v-2h2v2ZM10 4h2v2h-2v10h2v2H8V4H6V2h4v2Zm12 14h-2V4h-2V2h4v16ZM6 6H4V4h2v2Zm12 0h-2V4h2v2Z',
  // gift — gift a spot
  gift: 'M4 6h16v2H4zM2 8h2v4H2zm2 4h16v2H4zm16-4h2v4h-2zM6 4h2v2H6zm2-2h3v2H8zm3 2h2v2h-2zm2-2h3v2h-3zm3 2h2v2h-2zM4 14h2v6H4zm2 6h12v2H6zm12-6h2v6h-2zm-7-6h2v4h-2zm0 6h2v6h-2z',
  // user — My frames
  user: 'M9 2h6v2H9zm0 8h6v2H9zm6-6h2v6h-2zM7 4h2v6H7zM4 18h2v4H4zm14 0h2v4h-2zM8 14h8v2H8zm-2 2h2v2H6zm10 0h2v2h-2z',
  // settings-cog — settings: Zones · Effects
  gear: 'M4 20h3v-2h4v4h2v-4h4v2h-2v4H9v-4H7v2H2v-5h2v3Zm18 2h-5v-2h3v-3h2v5ZM6 11H2v2h4v4H4v-2H0V9h4V7h2v4Zm14-2h4v6h-4v2h-2v-4h4v-2h-4V7h2v2Zm-6 7h-4v-2h4v2Zm-4-2H8v-4h2v4Zm6 0h-2v-4h2v4Zm-2-4h-4V8h4v2ZM7 4H4v3H2V2h5v2Zm8 0h2V2h5v5h-2V4h-3v2h-4V2h-2v4H7V4h2V0h6v4Z',
  // grid-3x3 — Zones
  layers: 'M4 2h16v2H4zm0 18h16v2H4zM2 4h2v16H2zm18 0h2v16h-2zM4 8h16v2H4zm0 6h16v2H4z M8 4h2v16H8zm6 0h2v16h-2z',
  // heart
  heart: 'M13 22h-2v-2h2v2Zm-2-2H9v-2h2v2Zm4 0h-2v-2h2v2Zm-6-2H7v-2h2v2Zm8 0h-2v-2h2v2ZM7 16H5v-2h2v2Zm12 0h-2v-2h2v2ZM5 14H3v-2h2v2Zm16 0h-2v-2h2v2ZM3 12H1V6h2v6Zm20 0h-2V6h2v6ZM13 8h-2V6h2v2ZM5 6H3V4h2v2Zm6 0H9V4h2v2Zm4 0h-2V4h2v2Zm6 0h-2V4h2v2ZM9 4H5V2h4v2Zm10 0h-4V2h4v2Z',
  // share
  share: 'M20 22H4V20H20V22ZM4 20H2V14H4V20ZM22 20H20V14H22V20ZM13 4H15V6H17V8H13V18H11V8H7V6H9V4H11V2H13V4ZM9 14H4V12H9V14ZM20 14H15V12H20V14Z',
  // flag — report a frame (drawn here, 2× the 12 px bitmap)
  flag: 'M4 2h2v2h-2zM4 4h14v2h-14zM4 6h16v2h-16zM4 8h14v2h-14zM4 10h2v10h-2z',
  // close
  close: 'M7 19H5V17H7V19ZM19 19H17V17H19V19ZM9 15V17H7V15H9ZM17 17H15V15H17V17ZM11 15H9V13H11V15ZM15 15H13V13H15V15ZM13 13H11V11H13V13ZM11 11H9V9H11V11ZM15 11H13V9H15V11ZM9 9H7V7H9V9ZM17 9H15V7H17V9ZM7 7H5V5H7V7ZM19 7H17V5H19V7Z',
  // chevron-right
  chevron: 'M16 13v-2h-2v2h2Zm-2-2V9h-2v2h2Zm0 4v-2h-2v2h2Zm-2-6V7h-2v2h2Zm0 8v-2h-2v2h2ZM10 7V5H8v2h2Zm0 12v-2H8v2h2Z',
  // more-horizontal
  more: 'M3 9h2v2H3zm8 0h2v2h-2zm8 0h2v2h-2zM1 11h2v2H1zm8 0h2v2H9zm8 0h2v2h-2zM3 13h2v2H3zm8 0h2v2h-2zm8 0h2v2h-2zM5 11h2v2H5zm8 0h2v2h-2zm8 0h2v2h-2z',
  // plus
  plus: 'M13 11h7v2h-7v7h-2v-7H4v-2h7V4h2v7Z',
  // minus
  minus: 'M4 11h16v2H4z',
  // volume-2 — sound on (the heart's voice)
  'sound-on': 'M13 22h-2v-2H9v-2h2V6H9V4h2V2h2v20Zm-4-4H7v-2h2v2Zm10 0h-4v-2h4v2ZM7 10H5v4h2v2H3V8h4v2Zm14 6h-2V8h2v8Zm-4-2h-2v-4h2v4ZM9 8H7V6h2v2Zm10 0h-4V6h4v2Z',
  // volume — sound off
  'sound-off': 'M17 22h-2v-2h-2v-2h2V6h-2V4h2V2h2v20Zm-4-4h-2v-2h2v2ZM11 8v2H9v4h2v2H7V8h4Zm2 0h-2V6h2v2Z',
  // eye — show on the wall (drawn here, 2× the 12 px bitmap)
  eye: 'M8 4h8v2h-8zM4 6h4v2h-4zM16 6h4v2h-4zM2 8h2v2h-2zM10 8h4v2h-4zM20 8h2v2h-2zM0 10h2v2h-2zM8 10h8v2h-8zM22 10h2v2h-2zM0 12h2v2h-2zM8 12h8v2h-8zM22 12h2v2h-2zM2 14h2v2h-2zM10 14h4v2h-4zM20 14h2v2h-2zM4 16h4v2h-4zM16 16h4v2h-4zM8 18h8v2h-8z',
  // eye, crossed out — hide from the wall
  'eye-off': 'M2 2h2v2h-2zM4 4h2v2h-2zM8 4h8v2h-8zM4 6h4v2h-4zM16 6h4v2h-4zM2 8h2v2h-2zM8 8h2v2h-2zM20 8h2v2h-2zM0 10h2v2h-2zM10 10h2v2h-2zM22 10h2v2h-2zM0 12h2v2h-2zM12 12h2v2h-2zM22 12h2v2h-2zM2 14h2v2h-2zM14 14h2v2h-2zM20 14h2v2h-2zM4 16h4v2h-4zM16 16h4v2h-4zM8 18h8v2h-8zM18 18h2v2h-2zM20 20h2v2h-2z',
} as const satisfies Record<string, string>

export type IconName = keyof typeof PIXEL_ICONS

/** Hand-checked 12×12 versions for icons shown at 12 px. */
export const SMALL_ICONS: Partial<Record<IconName, readonly string[]>> = {
  eye: [
    '............',
    '............',
    '....####....',
    '..##....##..',
    '.#...##...#.',
    '#...####...#',
    '#...####...#',
    '.#...##...#.',
    '..##....##..',
    '....####....',
    '............',
    '............',
  ],
  'eye-off': [
    '............',
    '.#..........',
    '..#.####....',
    '..##....##..',
    '.#..#.....#.',
    '#....#.....#',
    '#.....#....#',
    '.#.....#..#.',
    '..##....##..',
    '....####.#..',
    '..........#.',
    '............',
  ],
  search: [
    '............',
    '...####.....',
    '..#....#....',
    '.#......#...',
    '.#......#...',
    '.#......#...',
    '.#......#...',
    '..#....#....',
    '...####.#...',
    '.........#..',
    '..........#.',
    '............',
  ],
  close: [
    '............',
    '............',
    '..#.....#...',
    '...#...#....',
    '....#.#.....',
    '.....#......',
    '....#.#.....',
    '...#...#....',
    '..#.....#...',
    '............',
    '............',
    '............',
  ],
  chevron: [
    '............',
    '............',
    '....#.......',
    '.....#......',
    '......#.....',
    '.......#....',
    '......#.....',
    '.....#......',
    '....#.......',
    '............',
    '............',
    '............',
  ],
  heart: [
    '............',
    '..##...##...',
    '.#..#.#..#..',
    '#....#....#.',
    '#.........#.',
    '#.........#.',
    '.#.......#..',
    '..#.....#...',
    '...#...#....',
    '....#.#.....',
    '.....#......',
    '............',
  ],
  people: [
    '............',
    '..###...##..',
    '.#...#.#..#.',
    '.#...#.#..#.',
    '.#...#.#..#.',
    '..###...##..',
    '............',
    '..###...##..',
    '.#...#.#..#.',
    '#.....#....#',
    '#.....#....#',
    '............',
  ],
  share: [
    '............',
    '.....#......',
    '....###.....',
    '...#.#.#....',
    '.....#......',
    '.....#......',
    '.##..#..##..',
    '#.........#.',
    '#.........#.',
    '#.........#.',
    '.#########..',
    '............',
  ],
  plus: [
    '............',
    '............',
    '......#.....',
    '......#.....',
    '......#.....',
    '......#.....',
    '..#########.',
    '......#.....',
    '......#.....',
    '......#.....',
    '......#.....',
    '............',
  ],
  user: [
    '............',
    '....####....',
    '...#....#...',
    '...#....#...',
    '...#....#...',
    '....####....',
    '............',
    '...######...',
    '..#......#..',
    '.#........#.',
    '.#........#.',
    '............',
  ],
  flag: [
    '............',
    '..#.........',
    '..#######...',
    '..########..',
    '..#######...',
    '..#.........',
    '..#.........',
    '..#.........',
    '..#.........',
    '..#.........',
    '............',
    '............',
  ],
}

/** The lit pixels of a bitmap as one SVG path, one 1×1 square each. */
export function pixelPath(rows: readonly string[]): string {
  let d = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') d += `M${x} ${y}h1v1h-1z`
  })
  return d
}

/** Icons are sharp only at whole multiples of 12 px: 12, 24, 36… */
export function pixelSize(size: number): number {
  return Math.max(1, Math.round(size / 12)) * 12
}
