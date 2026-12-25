// Public profiles as the API sends them (GET /profiles/:handle, /me/profile).
// The book's profile and its form: useMe, shared/profileBook.ts.
import { fromApi, type WallFrame } from '~/composables/useWall'
import type { ApiProfile, FrameProfile, MyProfileAnswer } from '~/shared/api'

export type { ApiProfile, FrameProfile, MyProfileAnswer }

export type ProfileFrame = WallFrame & { beatAt: number | null }

export function profileFrames(p: ApiProfile): ProfileFrame[] {
  return p.frames.map((f) => ({ ...fromApi(f), beatAt: f.beatAt ? Date.parse(f.beatAt) : null }))
}
