import { ApiError } from '~/composables/useApi'
import { squarePhoto } from '~/composables/useDraft'
import { PHOTO_ERRORS } from '~/composables/usePhotoUpload'
import { fromApi, useWall, type WallFrame } from '~/composables/useWall'
import type { CommunityRequest, MyCommunity, MyGroup, MyProfileAnswer, NamedCommunity } from '~/shared/api'
import { canFound, COMMUNITY_THRESHOLD } from '~/shared/community'
import { demoCommunityInfo, demoCommunityList, demoRoots, demoSampleIds } from '~/shared/demo'
import { readDemoBuys } from '~/shared/demoBuys'
import { demoMine, readDemoGroups, writeDemoGroups } from '~/shared/demoGroups'
import { readDemoProfile, readSample, sampleOf, writeDemoProfile, writeSample } from '~/shared/demoMe'
import { photoFileError } from '~/shared/draft'
import { foundable } from '~/shared/found'
import { giftLink, readGifts } from '~/shared/gifts'
import { readOwnerKey, setOwnerKey } from '~/shared/owner'
import { hasNewSeal, sealsOf, sealTally } from '~/shared/profileBook'
import { handleError, normalizeHandle } from '~/shared/profile'
import type { ZoneId } from '~/shared/wall'

/** One of the key's frames, as the profile shows it. */
export interface MeFrame extends WallFrame {
  /** When it became the key's (paid, or opened if it was a gift), ms. */
  beatAt: number | null
  /** People who settled round it, the frame not counted, and whether it is in someone else's group. */
  members: number
  inGroup: boolean
}
/** A group round somebody else's frame that the key's frames settled in, named or not yet. */
export interface MeGroup extends Omit<MyGroup, 'head'> { head: WallFrame }
/** A community of the key's just named or changed, with every frame in it, its head first. */
export type Named = Pick<NamedCommunity, 'id' | 'name' | 'description' | 'photoUrl' | 'ownPhoto' | 'members' | 'frameIds'>
/** A gift the key gave that nobody opened yet, with its link. */
export interface MeGift extends WallFrame { link: string | null }
/** A gift the key gave that someone opened: only its zone and when. */
export interface MeOpened { zone: ZoneId; openedAt: number }
export interface MeProfile {
  handle: string
  name: string
  bio: string
  photoUrl: string | null
  createdAt: number
  /** The frame whose photo it shows (null: the first one with a photo), unless it has its own. */
  photoFrameId: number | null
  ownPhoto: boolean
}

/** The picture the profile form asks for: as it is, a frame's photo, or one just uploaded. */
export type ProfilePic = { kind: 'keep' } | { kind: 'frame'; id: number | null } | { kind: 'own'; key: string | null; url: string }
export interface ProfileSave { handle: string; name: string; bio: string; pic: ProfilePic }

const SEEN = 'rm.seals.seen'

// One profile per browser tab, shared by the header's button, the book and the wall.
const state = {
  status: ref<'idle' | 'loading' | 'ready' | 'error'>('idle'),
  profile: ref<MeProfile | null>(null),
  frames: ref<MeFrame[]>([]),
  gifts: ref<MeGift[]>([]),
  opened: ref<MeOpened[]>([]),
  communities: ref<MyCommunity[]>([]),
  groups: ref<MeGroup[]>([]),
  /** The seals the owner has seen ("founder:2,lucky:1"), null until this browser keeps a tally. */
  seen: ref<string | null>(null),
  pending: null as Promise<void> | null,
  started: false,
}

const byBeat = (a: MeFrame, b: MeFrame) => (a.beatAt ?? Infinity) - (b.beatAt ?? Infinity) || (a.number ?? Infinity) - (b.number ?? Infinity)

/**
 * The owner key's profile (the book's Profile tab, the header's button): its
 * frames, the gifts it gave, its communities and the profile the API made
 * from its first frame. Live: GET /me/frames and /me/profile; the demo site
 * (no API): this tab's demo purchases and the sample (shared/demoMe.ts).
 * `newSeal`: a seal came that the owner has not seen on the Seals page yet.
 */
export function useMe() {
  const api = useApi()
  const config = useRuntimeConfig()
  const wall = useWall()
  const { milestones } = usePricing()

  function profileOf(a: MyProfileAnswer): MeProfile | null {
    if (!a.profile) return null
    const p = a.profile
    return { handle: p.handle, name: p.name, bio: p.bio, photoUrl: p.photoUrl, createdAt: Date.parse(p.createdAt), photoFrameId: a.photoFrameId ?? null, ownPhoto: !!a.ownPhoto }
  }

  async function loadLive() {
    if (!readOwnerKey()) {
      state.profile.value = null
      state.frames.value = []
      state.gifts.value = []
      state.opened.value = []
      state.communities.value = []
      state.groups.value = []
      return
    }
    const [mine, me] = await Promise.all([api.me.frames(), api.me.profile()])
    const beat = new Map<number, number | null>()
    for (const f of me.profile?.frames ?? []) beat.set(f.id, f.beatAt ? Date.parse(f.beatAt) : null)
    state.frames.value = mine.frames
      .map((f) => {
        const w = fromApi(f)
        return { ...w, beatAt: beat.get(f.id) ?? w.liveAt, members: f.members ?? 0, inGroup: !!f.inGroup }
      })
      .sort(byBeat)
    const saved = readGifts()
    const origin = window.location.origin
    state.gifts.value = mine.gifts.filter((g) => g.gift === 'wrapped').map((g) => {
      const token = g.giftToken ?? saved[g.id] ?? null
      return { ...fromApi(g), link: token ? giftLink(origin, config.app.baseURL, token) : null }
    })
    state.opened.value = (mine.opened ?? []).map((o) => ({ zone: o.zone, openedAt: Date.parse(o.openedAt) }))
    state.communities.value = mine.communities ?? []
    state.groups.value = (mine.groups ?? []).map((g) => ({ ...g, head: fromApi(g.head) }))
    state.profile.value = profileOf(me)
  }

  async function loadDemo() {
    const buys = readDemoBuys()
    const sample = readSample()
    const mine = [
      ...(sample?.frames ?? []),
      ...buys.filter((f) => !f.gift).map((f) => ({ ...f, beatAt: f.liveAt })),
    ]
    // Who settled round whom is worked out from the demo wall.
    if (mine.length) await wall.load()
    const on = wall.frames.value
    const g = demoMine(mine, on, demoRoots(on), demoCommunityList())
    const own: MeFrame[] = mine.map((f) => ({ ...f, members: g.members(f.id), inGroup: g.inGroup(f.id) })).sort(byBeat)
    state.frames.value = own
    const origin = window.location.origin
    state.gifts.value = [...(sample?.gifts ?? []), ...buys.filter((f) => f.gift === 'wrapped')]
      .map((g) => ({ ...g, link: giftLink(origin, config.app.baseURL, `demo${String(g.id).padStart(28, '0')}`) }))
    state.opened.value = sample?.opened ?? []
    state.communities.value = g.communities
    state.groups.value = g.groups
    const first = own[0]
    const saved = readDemoProfile()
    state.profile.value = !first ? null : {
      handle: saved?.handle ?? `hb${first.number ?? first.id}`,
      name: saved?.name ?? first.name,
      bio: saved?.bio ?? '',
      photoUrl: saved ? saved.photoUrl : own.find((f) => f.photoUrl)?.photoUrl ?? null,
      createdAt: first.beatAt ?? Date.now(),
      photoFrameId: saved?.photoFrameId ?? null,
      ownPhoto: saved?.ownPhoto ?? false,
    }
  }

  /** Loads the profile (again with `fresh`). What was loaded stays on show meanwhile. */
  function load(fresh = false): Promise<void> {
    if (!import.meta.client) return Promise.resolve()
    if (state.pending) return state.pending
    if (state.started && !fresh) return Promise.resolve()
    state.started = true
    if (state.seen.value === null) {
      try { state.seen.value = localStorage.getItem(SEEN) } catch { /* private mode: no dot */ }
    }
    if (state.status.value !== 'ready') state.status.value = 'loading'
    // Cleared in a .finally, never inside: a load that needs no await (the
    // demo, a browser with no key) runs to its end before this assignment.
    state.pending = (async () => {
      try {
        if (api.live) await loadLive()
        else await loadDemo()
        state.status.value = 'ready'
      } catch {
        if (state.status.value !== 'ready') state.status.value = 'error'
      }
    })().finally(() => { state.pending = null })
    return state.pending
  }

  const frames = computed(() => state.frames.value)
  const has = computed(() => ({ frames: state.frames.value.length > 0, gifts: state.gifts.value.length + state.opened.value.length > 0 }))
  /** Frames whose group is big enough to be named and has no name yet (shared/found.ts), the biggest first. */
  const toName = computed(() => (state.status.value === 'ready' ? foundable(state.frames.value, state.communities.value) : []))
  const seals = computed(() => sealsOf(state.frames.value, milestones.value))
  const newSeal = computed(() => state.status.value === 'ready' && hasNewSeal(seals.value, state.seen.value))

  /** The Seals page was seen: the dot goes until another seal comes. */
  function seeSeals() {
    const t = sealTally(seals.value)
    state.seen.value = t
    try { localStorage.setItem(SEEN, t) } catch { /* private mode */ }
  }
  // A browser with no tally yet starts it from what there is, once the milestones are known.
  watch([() => state.status.value, milestones], ([s, m]) => {
    if (import.meta.client && s === 'ready' && m && state.seen.value === null) seeSeals()
  }, { immediate: true })

  /** Saves the profile: the API checks it again (handle taken, links); errors are ApiErrors with its code. */
  async function save(f: ProfileSave): Promise<void> {
    const handle = normalizeHandle(f.handle), name = f.name.trim(), bio = f.bio.trim()
    if (api.live) {
      const pic = f.pic.kind === 'frame' ? { photoFrameId: f.pic.id } : f.pic.kind === 'own' && f.pic.key ? { photoKey: f.pic.key } : {}
      state.profile.value = profileOf(await api.me.saveProfile({ handle, name, bio, ...pic }))
      return
    }
    const now = state.profile.value
    if (!now) return
    const err = handleError(handle)
    if (err) throw new ApiError(400, { error: err })
    let photoUrl = now.photoUrl, photoFrameId = now.photoFrameId, ownPhoto = now.ownPhoto
    if (f.pic.kind === 'own') {
      photoUrl = f.pic.url
      photoFrameId = null
      ownPhoto = true
    } else if (f.pic.kind === 'frame') {
      const id = f.pic.id
      photoFrameId = id
      ownPhoto = false
      photoUrl = state.frames.value.find((x) => x.id === id)?.photoUrl ?? state.frames.value.find((x) => x.photoUrl)?.photoUrl ?? null
    }
    writeDemoProfile({ handle, name, bio, photoUrl, photoFrameId, ownPhoto })
    state.profile.value = { ...now, handle, name, bio, photoUrl, photoFrameId, ownPhoto }
  }

  /** Is a handle free? Null when the API can't tell now (the save will). */
  async function handleFree(h: string): Promise<{ ok: boolean; error?: string } | null> {
    if (!api.live) return { ok: true }
    try {
      const r = await api.profiles.handle(h)
      return { ok: r.available, error: r.error }
    } catch {
      return null
    }
  }

  /** The profile's own photo: cropped square and checked by the API's moderation (the demo takes any). */
  async function uploadPhoto(file: File): Promise<{ key: string | null; url: string }> {
    const bad = photoFileError(file)
    if (bad) throw new Error(bad)
    try {
      const url = await squarePhoto(file)
      if (!api.live) return { key: null, url }
      const res = await api.uploadPhoto(url)
      return { key: res.photoKey, url }
    } catch (err) {
      const code = err instanceof ApiError ? String(err.body.error ?? '') : ''
      throw new Error(PHOTO_ERRORS[code] ?? "Couldn't upload the photo. Try again.")
    }
  }

  /** A key from another device: this browser shows its profile from now on. False if it isn't a key. */
  async function useKey(raw: string): Promise<boolean> {
    if (!setOwnerKey(raw)) return false
    state.seen.value = null
    try { localStorage.removeItem(SEEN) } catch { /* private mode */ }
    state.status.value = 'loading'
    await load(true)
    return true
  }

  /** The demo site's sample: frames of the demo wall as if they were yours. */
  function trySample() {
    if (api.live) return
    const on = wall.frames.value
    writeSample(sampleOf(on, Date.now(), demoSampleIds(on)))
    void load(true)
  }

  /**
   * Names the group round one of the key's frames, or changes its name,
   * description or picture; errors are ApiErrors with the API's codes. The
   * wall and the profile show it from now on. `url`: the picture just chosen
   * (the demo site keeps it; the API has it by its key).
   */
  async function nameCommunity(body: CommunityRequest, url?: string | null): Promise<Named> {
    const res = api.live ? await api.me.nameCommunity(body) : nameDemo(body, url)
    wall.setCommunity({ id: res.id, head: body.frameId, photoUrl: res.ownPhoto ? res.photoUrl : null }, res.frameIds)
    const c: MyCommunity = {
      id: res.id, headFrameId: body.frameId, name: res.name, description: res.description,
      photoUrl: res.photoUrl, ownPhoto: res.ownPhoto, members: res.members,
    }
    state.communities.value = [...state.communities.value.filter((x) => x.id !== c.id), c]
    return res
  }
  function nameDemo(body: CommunityRequest, url?: string | null): Named {
    const on = wall.frames.value, head = wall.byId(body.frameId), roots = demoRoots(on)
    const members = on.filter((f) => roots.get(f.id) === body.frameId)
    if (!head || !state.frames.value.some((f) => f.id === head.id)) throw new ApiError(403, { error: 'not_your_frame' })
    if (!canFound(members.length)) throw new ApiError(409, { error: 'too_few_members', needed: COMMUNITY_THRESHOLD + 1 })
    const list = demoCommunityList(), g = readDemoGroups()
    const was = list.find((c) => c.id === head.community)
    if (list.some((c) => c.id !== was?.id && c.name.toLowerCase() === body.name.toLowerCase())) throw new ApiError(409, { error: 'community_name_taken' })
    const id = was?.id ?? 1000 + head.id
    const named = {
      id, name: body.name, description: body.description ?? '', head: { x: head.x, y: head.y },
      photo: body.photoKey === undefined ? was?.photo ?? null : body.photoKey === null ? null : url ?? null,
    }
    writeDemoGroups({ ...g, named: [...g.named.filter((c) => c.id !== id), named] })
    const frameIds = [head.id, ...members.map((f) => f.id)]
    const plate = demoCommunityInfo(on.map((f) => (frameIds.includes(f.id) ? { ...f, community: id } : f)), id)!
    return { ...plate, frameIds }
  }

  return {
    status: computed(() => state.status.value),
    profile: computed(() => state.profile.value),
    frames,
    gifts: computed(() => state.gifts.value),
    opened: computed(() => state.opened.value),
    communities: computed(() => state.communities.value),
    groups: computed(() => state.groups.value),
    toName,
    has, seals, newSeal, seeSeals,
    load, save, handleFree, uploadPhoto, useKey, trySample, nameCommunity,
  }
}

export type Me = ReturnType<typeof useMe>
