import { emptyDraft, type Draft } from '~/shared/draft'

export type { Draft }

const STORAGE_KEY = 'rm-draft'
let restored = false

/**
 * The frame being bought, shared between the purchase steps. Kept in
 * sessionStorage too, so it survives the trip to the checkout page and back.
 */
export function useDraft() {
  const draft = useState<Draft>('draft', emptyDraft)
  if (import.meta.client && !restored) {
    restored = true
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY)
      if (saved) {
        // Drafts saved before frames became 1x1 still carry a size: drop it.
        const { size: _size, ...rest } = JSON.parse(saved)
        draft.value = { ...draft.value, ...rest }
      }
    } catch { /* storage unavailable: keep the in-memory draft */ }
    watch(draft, (d) => {
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(d)) } catch { /* full or blocked */ }
    }, { deep: true })
  }
  return draft
}

/** Crops an image file to a centered square and returns a JPEG data URL. */
export async function squarePhoto(file: File, side = 512): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const s = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, (bitmap.width - s) / 2, (bitmap.height - s) / 2, s, s, 0, 0, side, side)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.86)
}
