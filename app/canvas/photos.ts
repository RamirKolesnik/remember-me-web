/**
 * The wall's photos: loaded lazily, the first time a frame is drawn big enough
 * to show one, and kept for the life of the page. A photo that failed to load
 * is not asked for again. Until it has loaded the caller gets null and draws
 * the frame without it; the load asks for one more draw.
 * Covered by tests/photos.test.ts.
 */

/** The part of HTMLImageElement used here, so tests can pass a fake. */
export type PhotoImage = Pick<HTMLImageElement, 'decoding' | 'onload' | 'onerror' | 'src' | 'complete' | 'naturalWidth'>

export interface Photos<I extends PhotoImage> {
  /** The photo if it is ready to draw; otherwise null (starts loading it once). */
  get(url: string): I | null
}

export function createPhotos<I extends PhotoImage = HTMLImageElement>(
  loaded: () => void,
  makeImage?: () => I,
): Photos<I> {
  const make = makeImage ?? (() => new Image() as unknown as I)
  const images = new Map<string, I | 'error'>()
  return {
    get(url) {
      const got = images.get(url)
      if (got === 'error') return null
      if (got) return got.complete && got.naturalWidth ? got : null
      const img = make()
      img.decoding = 'async'
      img.onload = loaded
      img.onerror = () => images.set(url, 'error')
      img.src = url
      images.set(url, img)
      return null
    },
  }
}
