// One poll for everything an open wall keeps fresh: GET /wall/live answers
// prices, the newest frames and the gifts unwrapped since the last answer;
// countries and the communities' top change slowly, so they are asked for
// (slow=1) about once a minute in the same request.

/** How often an open, visible wall asks. */
export const LIVE_POLL_MS = 10_000
/** How often countries and the communities' top come along. */
export const LIVE_SLOW_MS = 60_000
/** Frames in the "Just immortalized" feed. */
export const LIVE_RECENT = 12
/** Communities in the top. */
export const LIVE_TOP = 10

/**
 * The next /wall/live request: `since` is the last answer's `now` (0 at
 * first: the API then answers the last day); `slowAt` is when countries and
 * the top last came (0: never).
 */
export function liveQuery(since: number, slowAt: number, now: number): { path: string; slow: boolean } {
  const slow = !slowAt || now - slowAt >= LIVE_SLOW_MS
  const q = `since=${since}&recent=${LIVE_RECENT}${slow ? `&slow=1&top=${LIVE_TOP}` : ''}`
  return { path: `/wall/live?${q}`, slow }
}
