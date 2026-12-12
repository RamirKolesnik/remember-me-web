import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIVE_SLOW_MS, liveQuery } from '../app/shared/live.ts'

const now = Date.UTC(2026, 11, 12, 12, 0, 0)

test('the first poll asks from 0 and brings the slow parts', () => {
  assert.deepEqual(liveQuery(0, 0, now), { path: '/wall/live?since=0&recent=12&slow=1&top=10', slow: true })
})

test('later polls pass the last answer back, slow parts once a minute', () => {
  const since = now - 10_000
  assert.deepEqual(liveQuery(since, now - 30_000, now), { path: `/wall/live?since=${since}&recent=12`, slow: false })
  assert.equal(liveQuery(since, now - LIVE_SLOW_MS + 1, now).slow, false)
  assert.equal(liveQuery(since, now - LIVE_SLOW_MS, now).slow, true)
})
