import type { ApiFrame } from '~/composables/useWall'
import type { CommunityTop } from '~/composables/useCommunities'
import type { CountryStats } from '~/shared/countries'
import { LIVE_POLL_MS, liveQuery } from '~/shared/live'
import type { Milestones } from '~/shared/wall'
import type { ShallowRef } from 'vue'

/** What GET /wall/live answers (see remember-me-api src/routes/wall.ts). */
export interface LiveAnswer {
  /** The server's clock: the next `since`. */
  now: number
  pricing: { sold: Record<string, number>; milestones?: Milestones }
  /** The newest frames, newest first. */
  recent: ApiFrame[]
  /** Gifts unwrapped since the last answer. */
  unwrapped: ApiFrame[]
  /** Only in a slow round. */
  countries?: CountryStats
  communities?: CommunityTop
}

/** Read-only to the readers: only the poller writes. */
const ro = <T>(r: ShallowRef<T>) => r as Readonly<ShallowRef<T>>

// One poller per browser tab, shared by everything that shows live data.
// Each ref takes a new value on every answer that has it, so watchers run
// once per answer.
const state = {
  pricing: shallowRef<LiveAnswer['pricing'] | null>(null),
  recent: shallowRef<ApiFrame[] | null>(null),
  unwrapped: shallowRef<ApiFrame[]>([]),
  countries: shallowRef<CountryStats | null>(null),
  communities: shallowRef<CommunityTop | null>(null),
  started: false,
  busy: false,
  since: 0,
  slowAt: 0,
}

/**
 * Live data from the API: GET /wall/live every 10 s while the tab is visible,
 * and at once when it becomes visible again. Countries and the communities'
 * top come along once a minute. Nothing on the demo wall (no API): the refs
 * stay empty and the composables that read them work from the demo frames.
 */
export function useLive() {
  const api = useApi()

  async function poll() {
    if (!api.live || state.busy) return
    state.busy = true
    try {
      const q = liveQuery(state.since, state.slowAt, Date.now())
      const res = await api.get<LiveAnswer>(q.path)
      state.since = res.now
      state.pricing.value = res.pricing
      state.recent.value = res.recent
      if (res.unwrapped.length) state.unwrapped.value = res.unwrapped
      if (q.slow) {
        state.slowAt = Date.now()
        if (res.countries) state.countries.value = res.countries
        if (res.communities) state.communities.value = res.communities
      }
    } catch {
      // Keep what we had; the next round tries again.
    } finally {
      state.busy = false
    }
  }

  if (import.meta.client && api.live && !state.started) {
    state.started = true
    poll()
    setInterval(() => { if (document.visibilityState === 'visible') poll() }, LIVE_POLL_MS)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll() })
  }

  return {
    pricing: ro(state.pricing),
    recent: ro(state.recent),
    unwrapped: ro(state.unwrapped),
    countries: ro(state.countries),
    communities: ro(state.communities),
    /** Ask now (after a purchase failed on a stale price, say). */
    refresh: poll,
  }
}
