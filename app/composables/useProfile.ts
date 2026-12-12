// Public profiles as the API sends them (GET /profiles/:handle, /me/profile).
import { fromApi, type WallFrame } from '~/composables/useWall'
import type { ApiProfile, FrameProfile, MyProfileAnswer } from '~/shared/api'

export type { ApiProfile, FrameProfile, MyProfileAnswer }

export type ProfileFrame = WallFrame & { beatAt: number | null }

export function profileFrames(p: ApiProfile): ProfileFrame[] {
  return p.frames.map((f) => ({ ...fromApi(f), beatAt: f.beatAt ? Date.parse(f.beatAt) : null }))
}

/** What the API's profile errors mean, for the form. */
export const PROFILE_ERRORS: Record<string, string> = {
  handle_too_short: 'At least 3 characters.',
  handle_too_long: 'At most 24 characters.',
  handle_chars: 'Only letters, digits and _.',
  handle_reserved: "That one's reserved. Try another.",
  handle_taken: "Someone's already @that. Try another.",
  name_required: 'Add a name.',
  links_not_allowed: "Links aren't allowed — an @handle is fine.",
  no_frames: 'A profile needs at least one frame of yours on the wall.',
  no_frames_shown: 'Show at least one frame.',
}
