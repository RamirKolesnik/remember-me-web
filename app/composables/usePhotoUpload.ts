import { ApiError } from '~/composables/useApi'
import { squarePhoto } from '~/composables/useDraft'
import { photoFileError } from '~/shared/draft'

/** What the API's photo errors mean (the purchase's photo, the profile's own). */
export const PHOTO_ERRORS: Record<string, string> = {
  rejected_by_moderation: "This photo didn't pass moderation. Try another one.",
  too_large: 'That image is too large.',
  not_an_image: "That file doesn't look like an image.",
}

/**
 * The draft's photo: crops the chosen file to a square, uploads it (the API
 * moderates it then and there) and keeps its key in the draft. On the demo
 * site every photo passes.
 */
export function usePhotoUpload() {
  const api = useApi()
  const draft = useDraft()
  const state = ref<'empty' | 'checking' | 'ok' | 'error'>(draft.value.photo && (!api.live || draft.value.photoKey) ? 'ok' : 'empty')
  const error = ref('')
  // The draft is wiped once it is paid for: the next deed starts without a photo.
  watch(() => draft.value.photo, (p) => { if (!p && state.value !== 'checking') state.value = 'empty' })

  async function onPhoto(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    error.value = ''
    const bad = photoFileError(file)
    if (bad) {
      state.value = 'error'
      error.value = bad
      return
    }
    state.value = 'checking'
    draft.value.photoKey = null
    try {
      const dataUrl = await squarePhoto(file)
      draft.value.photo = dataUrl
      if (api.live) {
        const res = await api.uploadPhoto(dataUrl)
        draft.value.photoKey = res.photoKey
      } else {
        await new Promise((r) => setTimeout(r, 500)) // demo: every photo passes
      }
      state.value = 'ok'
    } catch (err) {
      state.value = 'error'
      const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
      error.value = PHOTO_ERRORS[code] ?? "Couldn't upload the photo. Try again."
    }
  }

  return { state, error, onPhoto }
}
