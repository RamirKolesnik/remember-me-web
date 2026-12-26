/**
 * The demo site's story picture (no API): the same 1080×1920 card the API
 * draws (remember-me-api, src/domain/story.ts), on a canvas in the browser, so
 * the share postcard can be seen and used without a server. The live site
 * never uses it. Where everything goes is shared with the API
 * (shared/storyCard.ts), the art is canvas/storyArt.ts; the fonts and the
 * photo are loaded by composables/usePostcard.ts.
 */
import { STORY, STORY_ART, STORY_DARK, storyPlan, type StoryCard, type StoryFace } from '../shared/storyCard.ts'
import { storyFrame, storyGround, storyPages, storySeal } from './storyArt.ts'

type Ctx = CanvasRenderingContext2D

export interface StoryInput extends StoryCard {
  /** The frame's swatch and its initials: shown when there is no photo. */
  color: string
  ink: string
  initials: string
  photo: CanvasImageSource | null
}

/** Weight and family of each face; loaded before drawing (usePostcard.ts). */
export const STORY_FONTS: Record<StoryFace, readonly [number, string]> = {
  regular: [400, 'Inter'],
  semibold: [600, 'Inter'],
  blackletter: [400, "'Jacquard 12'"],
  number: [900, 'Doto'],
  pixel: [400, "'Pixelify Sans'"],
}
export const storyFont = (face: StoryFace, px: number) => `${STORY_FONTS[face][0]} ${px}px ${STORY_FONTS[face][1]}, Inter, system-ui, sans-serif`

export async function drawDemoStory(ctx: Ctx, f: StoryInput) {
  const { u, seal } = STORY_ART
  const plan = await storyPlan(f, (text, face, px) => {
    ctx.font = storyFont(face, px)
    return ctx.measureText(text).width
  })
  /** Art at its place, its pixels square. */
  const blow = (art: HTMLCanvasElement, x = 0, y = 0) => {
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(art, x * u, y * u, art.width * u, art.height * u)
    ctx.imageSmoothingEnabled = true
  }
  blow(storyGround())
  for (const s of plan.seals) blow(storySeal(s.id, s.hang), s.x, seal.y)
  blow(storyPages())

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const { x, y, side } = plan.photo
  ctx.fillStyle = f.color
  ctx.fillRect(x, y, side, side)
  if (f.photo) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(f.photo, x, y, side, side)
  } else {
    const px = Math.round(side * 0.36)
    ctx.font = storyFont('semibold', px)
    ctx.fillStyle = f.ink
    ctx.fillText(f.initials, x + side / 2, y + side / 2 + Math.round(px * 0.364))
  }
  blow(storyFrame(plan.frame.photo), plan.frame.x, plan.frame.y)

  for (const b of plan.boxes) {
    ctx.fillStyle = b.color
    ctx.fillRect(b.x, b.y, b.w, b.h)
  }
  for (const l of plan.lines) {
    ctx.font = storyFont(l.face, l.px)
    // Doto's glyphs lie to the left of their boxes: nudged back to the middle.
    const mid = STORY.w / 2 + (l.face === 'number' ? 0.05 * l.px : 0)
    if (l.drop) {
      ctx.fillStyle = STORY_DARK
      ctx.fillText(l.text, mid, l.y + l.drop)
    }
    ctx.fillStyle = l.color
    ctx.fillText(l.text, mid, l.y)
  }
}
