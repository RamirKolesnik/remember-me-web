// Pictures for the demo wall's communities, small pixel scenes: what an owner
// would upload. SVG in the code, so the demo needs no files.

const svg = (body: string) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`)
const r = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/** An owl on a branch under the moon. */
const OWL = svg([
  r(0, 0, 24, 24, '#1D2552'), r(0, 12, 24, 12, '#2B3570'), r(17, 2, 4, 6, '#F6E7B4'), r(16, 3, 6, 4, '#F6E7B4'),
  r(3, 3, 1, 1, '#FFFFFF'), r(9, 2, 1, 1, '#C9D2FF'), r(1, 9, 1, 1, '#C9D2FF'), r(13, 5, 1, 1, '#FFFFFF'), r(21, 11, 1, 1, '#FFFFFF'),
  r(6, 7, 12, 13, '#8A5A3A'), r(7, 6, 2, 2, '#8A5A3A'), r(15, 6, 2, 2, '#8A5A3A'), r(5, 10, 1, 8, '#6B4028'), r(18, 10, 1, 8, '#6B4028'),
  r(9, 14, 6, 6, '#D9B384'), r(10, 15, 1, 1, '#8A5A3A'), r(13, 15, 1, 1, '#8A5A3A'), r(11, 17, 2, 1, '#8A5A3A'),
  r(7, 9, 4, 4, '#FFE9A8'), r(13, 9, 4, 4, '#FFE9A8'), r(8, 10, 2, 2, '#1A1014'), r(14, 10, 2, 2, '#1A1014'), r(11, 12, 2, 2, '#E8913A'),
  r(0, 20, 24, 2, '#3E2519'), r(0, 22, 24, 2, '#1D2552'), r(8, 19, 2, 2, '#E8913A'), r(14, 19, 2, 2, '#E8913A'),
].join(''))

/** The sun going down behind mountains. */
const PEAKS = svg([
  r(0, 0, 24, 6, '#7A2E5D'), r(0, 6, 24, 4, '#C5485A'), r(0, 10, 24, 4, '#EE7B4F'), r(0, 14, 24, 10, '#F7B25C'),
  r(9, 7, 7, 9, '#FFE9A8'), r(8, 8, 9, 7, '#FFE9A8'),
  ...Array.from({ length: 10 }, (_, i) => r(6 - Math.min(i, 6), 11 + i, 1 + 2 * i - Math.max(0, i - 6), 1, '#4A2B4F')),
  ...Array.from({ length: 12 }, (_, i) => r(17 - i, 10 + i, 1 + 2 * i, 1, '#33203F')),
  r(17, 10, 1, 1, '#FFFFFF'), r(16, 11, 3, 1, '#FFFFFF'), r(16, 12, 1, 1, '#FFFFFF'), r(18, 12, 1, 1, '#FFFFFF'),
  r(0, 20, 24, 4, '#1E1428'),
].join(''))

/** A cup of coffee. */
const CUP = svg([
  r(0, 0, 24, 24, '#3F7F77'), r(0, 18, 24, 6, '#2C5A55'), r(4, 10, 13, 9, '#F3E9EA'), r(5, 19, 11, 1, '#CDBFC2'), r(17, 11, 3, 2, '#F3E9EA'),
  r(19, 13, 2, 3, '#F3E9EA'), r(17, 16, 3, 2, '#F3E9EA'), r(5, 11, 11, 2, '#4B2A1C'), r(3, 20, 15, 1, '#E3D5D8'),
  r(8, 14, 2, 2, '#CF312A'), r(11, 14, 2, 2, '#CF312A'), r(8, 15, 5, 2, '#CF312A'), r(9, 17, 3, 1, '#CF312A'),
  r(7, 6, 1, 3, '#BFE0DA'), r(8, 4, 1, 2, '#BFE0DA'), r(11, 5, 1, 4, '#BFE0DA'), r(12, 3, 1, 2, '#BFE0DA'),
].join(''))

export const DEMO_PICTURES: readonly string[] = [OWL, PEAKS, CUP]
