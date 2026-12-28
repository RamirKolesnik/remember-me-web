import type {
  ApiErrorBody, ApiFrame, ApiFrameCard, ApiProfile, BuyersTop, CellsAnswer, CommunityAnswer, CommunityRequest, CommunityTop, CountryAnswer, FrameProfile, NamedCommunity,
  HandleAnswer, HoldsAnswer, LiveAnswer, MyFramesAnswer, MyProfileAnswer, MyRankAnswer, PhotoAnswer, ProfileRequest,
  ReserveAnswer, ReserveRequest, UnwrapRequest,
} from '~/shared/api'
import { OWNER_HEADER, ownerKey, readOwnerKey } from '~/shared/owner'

export class ApiError extends Error {
  status: number
  /** The error answer (see ApiErrorBody in shared/api.ts); `{}` when it had no JSON. */
  body: Partial<ApiErrorBody> & Record<string, unknown>
  constructor(status: number, body: Partial<ApiErrorBody> & Record<string, unknown>) {
    super(String(body.error ?? `HTTP ${status}`))
    this.status = status
    this.body = body
  }
}

type Headers = Record<string, string>

/**
 * Talks to remember-me-api: every endpoint the site uses, typed by the
 * contract in shared/api.ts (the same file as the API's). With no
 * NUXT_PUBLIC_API_BASE the site runs on demo data and `live` is false.
 */
export function useApi() {
  const base = String(useRuntimeConfig().public.apiBase || '').replace(/\/+$/, '')
  const live = base !== ''

  async function request<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
    const ctrl = new AbortController()
    // A sleeping free-tier server can take about a minute to wake up.
    const timer = setTimeout(() => ctrl.abort(), init?.timeoutMs ?? 90_000)
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        signal: ctrl.signal,
        // A JSON content type only with a body: the API refuses an empty JSON body.
        headers: { ...(init?.body ? { 'content-type': 'application/json' } : {}), ...(init?.headers ?? {}) },
      })
      const text = await res.text()
      const body = text ? JSON.parse(text) : {}
      if (!res.ok) throw new ApiError(res.status, body)
      return body as T
    } finally {
      clearTimeout(timer)
    }
  }

  const get = <T>(path: string, headers?: Headers) => request<T>(path, { headers })
  const post = <T>(path: string, body: unknown, headers?: Headers) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body), headers })
  const put = <T>(path: string, body: unknown, headers?: Headers) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body), headers })

  /** The owner key header (see shared/owner.ts): made on first use. */
  const owner = (): Headers => ({ [OWNER_HEADER]: ownerKey() })
  /** The owner key header only if this browser already has a key. */
  const ownerIfAny = (): Headers => {
    const k = readOwnerKey()
    return k ? { [OWNER_HEADER]: k } : {}
  }

  return {
    live,
    /** Whether this browser has an owner key yet (one is made on the first purchase or gift opened). */
    hasOwnerKey: () => readOwnerKey() !== null,
    /** A frame's 9:16 story picture. */
    storyUrl: (id: number) => `${base}/frames/${id}/story.jpg`,

    wall: {
      /** Every live frame, light (no notes): what the wall is drawn from. */
      cells: () => get<CellsAnswer>('/wall/cells'),
      holds: () => get<HoldsAnswer>('/wall/holds'),
      /** The shared poll; `path` comes from liveQuery (shared/live.ts). */
      live: (path: string) => get<LiveAnswer>(path),
    },
    frames: {
      byId: (id: number) => get<ApiFrameCard>(`/frames/${id}`),
      byNumber: (n: number) => get<ApiFrameCard>(`/frames/by-number/${n}`),
      /** The public profile the card links to; 404 `no_profile` when there is none. */
      profile: (id: number) => get<FrameProfile>(`/frames/${id}/profile`),
      report: (id: number) => post<{ ok: true }>(`/frames/${id}/reports`, {}),
    },
    /** Upload a photo (a data URL, resized by the form) for a purchase or a gift. */
    uploadPhoto: (dataUrl: string) => post<PhotoAnswer>('/photos', { dataUrl }),
    /** Hold a spot and get its checkout. */
    reserve: (body: ReserveRequest) => post<ReserveAnswer>('/reservations', body, owner()),
    gifts: {
      get: (token: string) => get<ApiFrame>(`/gifts/${token}`),
      unwrap: (token: string, body: UnwrapRequest) => post<ApiFrameCard>(`/gifts/${token}/unwrap`, body, owner()),
    },
    me: {
      frames: () => get<MyFramesAnswer>('/me/frames', ownerIfAny()),
      country: () => get<CountryAnswer>('/me/country'),
      profile: () => get<MyProfileAnswer>('/me/profile', ownerIfAny()),
      /** The owner key's own place among the buyers. */
      rank: () => get<MyRankAnswer>('/me/rank', ownerIfAny()),
      saveProfile: (body: ProfileRequest) => put<MyProfileAnswer>('/me/profile', body, owner()),
      /** Name (or rename) the community a frame of yours heads. */
      nameCommunity: (body: CommunityRequest) => put<NamedCommunity>('/me/communities', body, owner()),
    },
    profiles: {
      get: (handle: string) => get<ApiProfile>(`/profiles/${handle}`),
      /** Is this handle free (your own counts as free)? */
      handle: (handle: string) => get<HandleAnswer>(`/handles/${handle}`, ownerIfAny()),
    },
    ranks: {
      /** The buyers with the most points. */
      buyers: (limit: number) => get<BuyersTop>(`/ranks/buyers?limit=${limit}`),
    },
    /** The communities with the most members (the shared poll brings the first ten). */
    communities: (limit: number) => get<CommunityTop>(`/communities?limit=${limit}`),
    community: (id: number) => get<CommunityAnswer>(`/communities/${id}`),
    /** Communities whose name has the text in it, wherever they stand. */
    searchCommunities: (q: string, limit = 5) => get<CommunityTop>(`/communities?q=${encodeURIComponent(q)}&limit=${limit}`),
  }
}
