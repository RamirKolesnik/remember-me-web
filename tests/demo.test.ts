import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDemoFrames, demoCommunities, demoCommunityInfo, demoCommunityTop, demoCount, demoRoots, demoSampleIds, demoWallCommunities } from '../app/shared/demo.ts'
import { COMMUNITY_THRESHOLD } from '../app/shared/community.ts'
import { GIFT_NAME } from '../app/shared/gifts.ts'
import { isHeartArea, WALL_SIZE, ZONES } from '../app/shared/wall.ts'

test('demoCount reads ?demo=N', () => {
  assert.equal(demoCount(''), null)
  assert.equal(demoCount('?n=12'), null)
  assert.equal(demoCount('?demo=200000'), 200000)
  assert.equal(demoCount('?bench&demo=5000.7'), 5000)
  assert.equal(demoCount('?demo=0'), null)
  assert.equal(demoCount('?demo=-3'), null)
  assert.equal(demoCount('?demo=lots'), null)
  assert.equal(demoCount('?demo=99999999'), WALL_SIZE * WALL_SIZE)
})

test('the default demo wall is the same every time', () => {
  const frames = buildDemoFrames()
  assert.ok(frames.length > 1800, 'the scattered ones, then the groups')
  assert.deepEqual(frames.map((g) => g.id), frames.map((_, i) => i + 1))
  // The first frame of the seeded wall, as it has always been.
  const f = frames[0]!
  assert.deepEqual([f.id, f.number, f.size, f.photoUrl, f.community], [1, 1, 1, null, null])
  assert.deepEqual(buildDemoFrames().map((g) => [g.x, g.y, g.name]), frames.map((g) => [g.x, g.y, g.name]))
})

test('a crowded demo wall has N frames on free cells, the same every time', () => {
  const n = 50_000
  const frames = buildDemoFrames(n)
  assert.equal(frames.length, n)
  const seen = new Set<number>()
  for (const f of frames) {
    assert.ok(f.x >= 0 && f.y >= 0 && f.x < WALL_SIZE && f.y < WALL_SIZE)
    assert.ok(!isHeartArea(f.x, f.y), `frame ${f.id} sits on the heart`)
    const c = f.y * WALL_SIZE + f.x
    assert.ok(!seen.has(c), `two frames on cell ${f.x},${f.y}`)
    seen.add(c)
  }
  assert.deepEqual(frames.map((f) => f.id), frames.map((_, i) => i + 1))
  const again = buildDemoFrames(n)
  assert.deepEqual(again.slice(0, 500).map((f) => [f.x, f.y, f.color, f.photoUrl]), frames.slice(0, 500).map((f) => [f.x, f.y, f.color, f.photoUrl]))
})

test('a crowded demo wall fills outward from the heart, with gifts and photos', () => {
  const frames = buildDemoFrames(200_000)
  const mid = (WALL_SIZE - 1) / 2
  const ring = (f: { x: number; y: number }) => Math.max(Math.abs(f.x - mid), Math.abs(f.y - mid))
  const avg = (list: typeof frames) => list.reduce((s, f) => s + ring(f), 0) / list.length
  assert.ok(avg(frames.slice(0, 1000)) < avg(frames.slice(-1000)), 'the first frames are nearer the heart')
  assert.ok(frames.every((f) => ring(f) < mid), 'it does not reach the wall\'s edge')
  const gifts = frames.filter((f) => f.gift === 'wrapped')
  assert.ok(gifts.length > 3000 && gifts.length < 7000)
  assert.ok(gifts.every((f) => f.name === GIFT_NAME && !f.photoUrl))
  const photos = frames.filter((f) => f.photoUrl)
  assert.ok(photos.length > 25_000 && photos.length < 40_000)
  // A handful of pictures shared by all, so the browser loads only a few.
  assert.ok(new Set(photos.map((f) => f.photoUrl)).size <= 8)
})

test('asking for more than the wall holds fills every free cell', () => {
  const frames = buildDemoFrames(WALL_SIZE * WALL_SIZE)
  let free = 0
  for (let y = 0; y < WALL_SIZE; y++) for (let x = 0; x < WALL_SIZE; x++) if (!isHeartArea(x, y)) free++
  assert.equal(frames.length, free)
})

test('a crowded demo wall fills its first zone whole, cut into communities', () => {
  const frames = buildDemoFrames(200_000)
  const zone = ZONES[0]!
  const inZone = (f: { x: number; y: number }) => f.x >= zone.min && f.x <= zone.max && f.y >= zone.min && f.y <= zone.max
  const first = frames.filter(inZone)
  assert.equal(first.length, zone.capacity, 'every free cell of the first zone is taken')
  assert.ok(first.every((f) => f.community && !f.gift), 'all in a community, no gifts')
  assert.ok(frames.filter((f) => !inZone(f)).every((f) => f.community === null))
  // Each community is one piece (across sides) and big enough to be named.
  const { list } = demoCommunities()
  assert.ok(list.length >= 25, `${list.length} communities`)
  const at = new Map(first.map((f) => [f.y * WALL_SIZE + f.x, f.community!]))
  for (const c of list) {
    const start = c.head.y * WALL_SIZE + c.head.x
    assert.equal(at.get(start), c.id, `the head of ${c.name} is in it`)
    const seen = new Set([start])
    const todo = [start]
    while (todo.length) {
      const k = todo.pop()!
      for (const n of [k + 1, k - 1, k + WALL_SIZE, k - WALL_SIZE]) {
        if (!seen.has(n) && at.get(n) === c.id) { seen.add(n); todo.push(n) }
      }
    }
    const size = first.filter((f) => f.community === c.id).length
    assert.equal(seen.size, size, `${c.name} is one piece`)
    assert.ok(size > COMMUNITY_THRESHOLD + 1, `${c.name} can be named`)
  }
  const top = demoCommunityTop(frames)
  assert.equal(top.total, list.length)
  assert.equal(top.communities.reduce((s, r) => s + r.members, 0), zone.capacity)
  assert.equal(top.communities[0]!.place, 1)
  const plate = demoCommunityInfo(frames, top.communities[0]!.id)!
  assert.equal(plate.members, top.communities[0]!.members)
  assert.equal(plate.head.community, plate.id)
})

test('the default demo wall has a few communities and a group ready for its name', () => {
  const frames = buildDemoFrames()
  const top = demoCommunityTop(frames)
  assert.equal(top.total, 4)
  assert.deepEqual(top.communities.map((c) => c.name), ['Night Owls', 'Mountain People', 'Coffee Before Code', 'The Quiet Ones'])
  for (const c of demoWallCommunities(frames)) {
    const cells = new Set(frames.filter((f) => f.community === c.id).map((f) => `${f.x},${f.y}`))
    const head = frames.find((f) => f.id === c.head)!
    assert.equal(head.community, c.id)
    // One patch: from the head every member is reached cell by cell.
    const seen = new Set([`${head.x},${head.y}`]), queue = [[head.x, head.y]]
    for (const [x, y] of queue) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const k = `${x! + dx!},${y! + dy!}`
        if (!cells.has(k) || seen.has(k)) continue
        seen.add(k)
        queue.push([x! + dx!, y! + dy!])
      }
    }
    assert.equal(seen.size, cells.size, `community ${c.id}`)
  }
  // The sample profile heads the group with no name and is in a named one.
  const roots = demoRoots(frames), [head, member] = demoSampleIds(frames)
  assert.ok([...roots.values()].filter((r) => r === head).length > COMMUNITY_THRESHOLD)
  assert.equal(frames.find((f) => f.id === head)!.community, null)
  assert.ok(roots.get(member!) !== undefined && frames.find((f) => f.id === member)!.community)
})
