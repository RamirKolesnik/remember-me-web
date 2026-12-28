// Prints the story card's art (app/canvas/storyArt.ts) into the API's
// assets/story as small PNGs, one pixel per art pixel: the API draws the card
// without a canvas. Run it after a change to the art, then commit the PNGs in
// the API's repo.
//
//   npm run story-art       writes to ../remember-me-api/assets/story
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { STORY_ART } from '../app/shared/storyCard.ts'
import { WAX, type SealId } from '../app/canvas/frameCard.ts'
import { storyFrame, storyGround, storyPages, storySeal } from '../app/canvas/storyArt.ts'

/** Just enough of a canvas for the painters: flat boxes, copies, two ways to blend. */
class Sheet {
  w = 0
  h = 0
  px = new Float64Array(0)
  fillStyle = '#000'
  globalAlpha = 1
  globalCompositeOperation = 'source-over'
  saved: [string, number, string][] = []
  get canvas() { return this }
  get width() { return this.w }
  set width(v: number) { this.w = v; this.px = new Float64Array(v * this.h * 4) }
  get height() { return this.h }
  set height(v: number) { this.h = v; this.px = new Float64Array(this.w * v * 4) }
  getContext() { return this }
  save() { this.saved.push([this.fillStyle, this.globalAlpha, this.globalCompositeOperation]) }
  restore() { [this.fillStyle, this.globalAlpha, this.globalCompositeOperation] = this.saved.pop()! }

  /** One pixel, colour 0..255 and alpha 0..1, onto what is there. */
  blend(x: number, y: number, r: number, g: number, b: number, a: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const o = (y * this.w + x) * 4, p = this.px, under = p[o + 3]!
    const op = this.globalCompositeOperation
    a *= this.globalAlpha
    // Shares of the new pixel and of the old one in the result.
    const [mine, old] = op === 'source-over' ? [a, under * (1 - a)]
      : op === 'destination-over' ? [a * (1 - under), under]
        : op === 'source-in' ? [a * under, 0] : (() => { throw new Error(`no ${op} here`) })()
    const sum = mine + old
    const c = [r, g, b]
    for (let i = 0; i < 3; i++) p[o + i] = sum ? (c[i]! * mine + p[o + i]! * old) / sum : 0
    p[o + 3] = sum
  }

  fillRect(x: number, y: number, w: number, h: number) {
    const s = this.fillStyle
    const c = s.startsWith('rgba') ? s.match(/[\d.]+/g)!.map(Number)
      : [...(s.length === 4 ? [1, 2, 3].map((i) => parseInt(s[i]! + s[i]!, 16)) : [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))), 1]
    if (![x, y, w, h, ...c].every(Number.isFinite) || ![x, y, w, h].every(Number.isInteger)) throw new Error(`off the grid: ${s} at ${x}, ${y}, ${w}×${h}`)
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.blend(i, j, c[0]!, c[1]!, c[2]!, c[3]!)
  }

  clearRect() { this.px.fill(0) }
  drawImage(from: Sheet, x: number, y: number) {
    for (let j = 0; j < from.h; j++) {
      for (let i = 0; i < from.w; i++) {
        const o = (j * from.w + i) * 4
        if (from.px[o + 3]) this.blend(x + i, y + j, from.px[o]!, from.px[o + 1]!, from.px[o + 2]!, from.px[o + 3]!)
      }
    }
  }

  getImageData() { return { data: this.bytes() } }
  bytes() { return Uint8ClampedArray.from(this.px, (v, i) => (i % 4 === 3 ? v * 255 : v)) }

  png(): Buffer {
    const rows = Buffer.alloc((this.w * 4 + 1) * this.h), bytes = this.bytes()
    for (let y = 0; y < this.h; y++) rows.set(bytes.subarray(y * this.w * 4, (y + 1) * this.w * 4), y * (this.w * 4 + 1) + 1)
    const head = Buffer.alloc(13)
    head.writeUInt32BE(this.w, 0)
    head.writeUInt32BE(this.h, 4)
    head.set([8, 6, 0, 0, 0], 8)
    const chunk = (type: string, data: Buffer) => {
      const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), size = Buffer.alloc(4), crc = Buffer.alloc(4)
      size.writeUInt32BE(data.length)
      crc.writeUInt32BE(crc32(body))
      return Buffer.concat([size, body, crc])
    }
    return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
  }
}

Object.assign(globalThis, { document: { createElement: () => new Sheet() } })
const png = (art: HTMLCanvasElement) => (art as unknown as Sheet).png()

const api = resolve(import.meta.dirname, '..', '..', 'remember-me-api')
if (!existsSync(join(api, 'package.json'))) throw new Error(`no API repo at ${api}`)
const dir = join(api, 'assets', 'story')
mkdirSync(dir, { recursive: true })

const files: Record<string, Buffer> = {
  'ground.png': png(storyGround()),
  'pages.png': png(storyPages()),
}
for (const photo of [STORY_ART.frame.photo, STORY_ART.frame.small]) files[`frame-${photo}.png`] = png(storyFrame(photo))
// A community's seal is not on a frame's story card.
for (const id of (Object.keys(WAX) as (keyof typeof WAX)[]).filter((k): k is SealId => k !== 'community')) {
  STORY_ART.seal.hang.forEach((_, hang) => { files[`seal-${id}-${hang}.png`] = png(storySeal(id, hang)) })
}
for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, name), data)
console.log(`${Object.keys(files).length} pictures, ${Object.values(files).reduce((s, b) => s + b.length, 0)} bytes in ${dir}`)
