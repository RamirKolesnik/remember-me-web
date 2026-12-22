import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardSeals, frameAccent, HEART_COLOR, FILTER_TAGS, hasTag, isFilterTag, tagCounts, TAG_STYLE } from '../app/shared/tags.ts'
import { HEART, NO_MILESTONES } from '../app/shared/wall.ts'

test('the filter bar has every tag but first wave', () => {
  assert.deepEqual([...FILTER_TAGS].sort(), Object.keys(TAG_STYLE).filter((k) => k !== 'first-wave').sort())
  assert.ok(!isFilterTag('first-wave'))
  assert.ok(isFilterTag('founder'))
})

test('has tag and counts', () => {
  const near = { number: 777, x: 486, y: 500, size: 1 }
  const far = { number: 4812, x: 400, y: 400, size: 1 }
  assert.ok(hasTag(near, 'founder', null))
  assert.ok(hasTag(near, 'lucky', null))
  assert.ok(!hasTag(far, 'founder', null))
  assert.ok(!hasTag(near, 'first-wave', null), 'needs milestones')
  const c = tagCounts([near, far], NO_MILESTONES)
  assert.equal(c.founder, 1)
  assert.equal(c['heart-neighbour'], 1)
  assert.equal(c['first-wave'], 2)
  assert.equal(c['last-spot'], 0)
})

test('a frame\'s accent is its zone colour, or the heart\'s red', () => {
  assert.equal(frameAccent({ x: 500, y: 460, size: 1 }), '#CF312A') // Chambers: the site's red
  assert.equal(frameAccent({ x: 300, y: 300, size: 1 }), '#3FBF7A') // Veins: green
  assert.equal(frameAccent({ x: HEART.x, y: HEART.y, size: HEART.size }), HEART_COLOR)
})

test('seals on a frame\'s card: its tags, first wave only once wave 2 is open, the heart its own', () => {
  const near = { number: 777, x: 486, y: 500, size: 1 }
  const seals = (f: typeof near, m: typeof NO_MILESTONES | null) => cardSeals(f, m).map((s) => [s.id, s.filter])
  assert.deepEqual(seals(near, null), [['founder', 'founder'], ['lucky', 'lucky'], ['heart-neighbour', 'heart-neighbour']])
  // Wave 2 still closed: every frame is first wave, so no seal says so.
  assert.deepEqual(seals(near, NO_MILESTONES).map(([id]) => id), ['founder', 'lucky', 'heart-neighbour'])
  const opened = { ...NO_MILESTONES, firstWaveLast: 5000 }
  assert.deepEqual(seals(near, opened), [['founder', 'founder'], ['first-wave', null], ['lucky', 'lucky'], ['heart-neighbour', 'heart-neighbour']])
  assert.deepEqual(seals({ number: 6012, x: 400, y: 400, size: 1 }, opened), [])
  const heart = cardSeals({ number: null, x: HEART.x, y: HEART.y, size: HEART.size }, opened)
  assert.deepEqual(heart.map((s) => [s.id, s.filter]), [['heart', null]])
  assert.equal(heart[0]!.title, 'One of one: the heart of the wall')
})
