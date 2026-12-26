import type { WallFrame } from '~/composables/useWall'
import { drawDemoStory, storyFont } from '~/canvas/demoStory'
import { storyFileName } from '~/shared/share'
import { STORY, type StoryFace } from '~/shared/storyCard'
import { tierOf } from '~/shared/tiers'
import { cardTagsOf, milestonesOf, zoneOfFrame } from '~/shared/wall'

// One postcard per browser tab: the frame it shows, and whether it came by
// itself, after the purchase finale.
const state = { frame: shallowRef<WallFrame | null>(null), fresh: ref(false) }
/** Story pictures asked for in this tab, by frame id: a frame never changes, so neither does its picture. */
const pictures = new Map<number, Promise<File>>()

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The API's picture. It is drawn after the payment: 503 while the server is still busy with others. */
async function fetchPicture(url: string): Promise<Blob> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url)
    if (res.ok) return res.blob()
    if (res.status !== 503 || attempt >= 5) throw new Error(`HTTP ${res.status}`)
    await sleep(2000)
  }
}

/** The demo site has no API to draw it: the browser does (canvas/demoStory.ts). */
async function drawPicture(f: WallFrame, wall: readonly WallFrame[]): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = STORY.w
  canvas.height = STORY.h
  let photo: HTMLImageElement | null = null
  if (f.photoUrl) {
    photo = new Image()
    photo.src = f.photoUrl
    await photo.decode().catch(() => { photo = null })
  }
  // The name brings its own letters: Google's fonts come in pieces by alphabet.
  const faces: StoryFace[] = ['regular', 'semibold', 'blackletter', 'number', 'pixel']
  await Promise.all(faces.map((face) => document.fonts.load(storyFont(face, 40), `Aa#1${f.name}`))).catch(() => { /* the system's font will do */ })
  await drawDemoStory(canvas.getContext('2d')!, {
    ...f, photo, site: window.location.host,
    zone: tierOf(zoneOfFrame(f.x, f.y, f.size).id).name,
    tags: cardTagsOf(f, milestonesOf(wall)),
  })
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture came out empty'))), 'image/jpeg', 0.9)
  })
}

/**
 * The share postcard (components/SharePostcard.vue): a frame's 9:16 story
 * picture to post, save or send as a link. It opens by itself when the
 * purchase finale is over (`fresh`, useWallFlights) and from the profile's
 * Frames, for any frame of the visitor's at any time.
 */
export function usePostcard() {
  const api = useApi()
  const { frames } = useWall()

  /** The frame's picture as a file, asked for once: `picture()` early, and it is ready when the postcard comes. */
  function picture(f: WallFrame): Promise<File> {
    let p = pictures.get(f.id)
    if (!p) {
      p = (api.live ? fetchPicture(api.storyUrl(f.id)) : drawPicture(f, frames.value))
        .then((blob) => new File([blob], storyFileName(f.id), { type: blob.type || 'image/jpeg' }))
      pictures.set(f.id, p)
      // Not kept: the next try asks again.
      p.catch(() => pictures.delete(f.id))
    }
    return p
  }

  function open(f: WallFrame, fresh = false) {
    state.frame.value = f
    state.fresh.value = fresh
  }
  function close() {
    state.frame.value = null
  }
  return { frame: state.frame, fresh: state.fresh, open, close, picture }
}
