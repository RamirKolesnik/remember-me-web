import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buyQuery, daysOnWall, GUEST_MARKS, guestLink, guestOf, guestQuery, hashNum, hasNewSeal, keyFileText, leafRank, leafTurn, markOpen, maskedKey, meLegacyPage, meLink,
  PROFILE_MARKS, portraitOf, profileFormErrors, profileLink, profileOf, profileQuery, sealsOf, sealTally, shownPage, tourLink, type BookLeaf,
} from '../app/shared/profileBook.ts'
import { NO_MILESTONES } from '../app/shared/wall.ts'

test('?profile opens the book at the profile', () => {
  assert.equal(profileOf({}), null)
  assert.equal(profileOf({ buy: 'me' }), null)
  assert.equal(profileOf({ profile: 'medals' }), 'medals')
  assert.equal(profileOf({ profile: 'edit' }), 'edit')
  for (const v of ['', null, '1', 'nope']) assert.equal(profileOf({ profile: v }), 'overview')
  assert.deepEqual(meLink(), { path: '/', query: { profile: 'overview' } })
  assert.deepEqual(meLink('key'), { path: '/', query: { profile: 'key' } })
})

test('the tabs swap the purchase for the profile in the address and back', () => {
  const q = { buy: 'gift', at: '3,4', n: '12' }
  assert.deepEqual(profileQuery(q, 'frames'), { n: '12', profile: 'frames' })
  assert.deepEqual(buyQuery({ profile: 'key', n: '12' }, 'gift'), { n: '12', buy: 'gift' })
})

test("?who opens the book at somebody's profile", () => {
  assert.equal(guestOf({}), null)
  for (const v of ['', ' @ ', undefined, null, ['a', 'b']]) assert.equal(guestOf({ who: v }), null)
  assert.deepEqual(guestOf({ who: '@Aziza ' }), { handle: 'aziza', page: 'overview' })
  assert.deepEqual(guestOf({ who: 'hb2', page: 'frames' }), { handle: 'hb2', page: 'frames' })
  for (const p of ['key', 'gifts', 'edit', 'nope']) assert.equal(guestOf({ who: 'hb2', page: p })!.page, 'overview', 'nothing of the owner only')
  assert.deepEqual(guestLink('hb2'), { path: '/', query: { who: 'hb2' } })
})

test("somebody's profile and the book's other tabs swap in the address", () => {
  assert.deepEqual(guestQuery({ ranks: 'buyers', n: '12' }, 'hb2'), { n: '12', who: 'hb2' })
  assert.deepEqual(guestQuery({ who: 'hb2', page: 'frames' }, 'hb2', 'medals'), { who: 'hb2', page: 'medals' })
  assert.deepEqual(guestQuery({ who: 'hb2', page: 'frames' }, 'hb2'), { who: 'hb2' })
  assert.deepEqual(profileQuery({ who: 'hb2', page: 'frames' }, 'overview'), { profile: 'overview' })
  assert.deepEqual(buyQuery({ who: 'hb2', page: 'frames' }, 'me'), { buy: 'me' })
})

test("a profile's link to share: a prerendered page with the handle in the query", () => {
  assert.equal(profileLink('https://ramirkolesnik.github.io', '/remember-me-web/', 'aziza'), 'https://ramirkolesnik.github.io/remember-me-web/p/?u=aziza')
  assert.equal(profileLink('http://localhost:3000/', '/', 'a_b'), 'http://localhost:3000/p/?u=a_b')
})

test('the flight through all the frames needs two of them', () => {
  assert.equal(tourLink([]), null)
  assert.equal(tourLink([{ number: 7 }, { number: null }]), null)
  assert.deepEqual(tourLink([{ number: 212 }, { number: 777 }]), { path: '/', query: { tour: '212,777' } })
})

test('old My frames addresses land on the profile', () => {
  assert.equal(meLegacyPage(''), 'overview')
  assert.equal(meLegacyPage('#profile'), 'edit')
  assert.equal(meLegacyPage('#community-12'), 'frames')
})

test('the book turns forward from the purchase to the profile and along its bookmarks', () => {
  const me0: BookLeaf = { tab: 'buy', mode: 'me', step: 0 }
  const gift1: BookLeaf = { tab: 'buy', mode: 'gift', step: 1 }
  const over: BookLeaf = { tab: 'profile', page: 'overview' }
  const medals: BookLeaf = { tab: 'profile', page: 'medals' }
  assert.equal(leafTurn(me0, over), 1)
  assert.equal(leafTurn(gift1, over), 1)
  assert.equal(leafTurn(over, gift1), -1)
  assert.equal(leafTurn(medals, over), -1)
  assert.equal(leafTurn(over, { tab: 'profile', page: 'edit' }), 1)
  assert.equal(leafTurn(medals, medals), 0)
  // The ranks come last.
  const buyers: BookLeaf = { tab: 'ranks', page: 'buyers' }
  assert.equal(leafTurn({ tab: 'profile', page: 'edit' }, { tab: 'ranks', page: 'countries' }), 1)
  assert.equal(leafTurn({ tab: 'ranks', page: 'communities' }, buyers), 1)
  assert.equal(leafTurn(buyers, me0), -1)
  // Somebody's profile after them: opened from the ranks it turns forward, closed it turns back.
  const guest = GUEST_MARKS.map((page): BookLeaf => ({ tab: 'guest', page }))
  assert.equal(leafTurn(buyers, guest[0]!), 1)
  assert.equal(leafTurn(guest[2]!, buyers), -1)
  assert.deepEqual(guest.map(leafRank), guest.map(leafRank).sort((a, b) => a - b))
  // The purchase's own order stays: For me's steps, then the gift's.
  assert.equal(leafTurn({ tab: 'buy', mode: 'me', step: 2 }, { tab: 'buy', mode: 'gift', step: 0 }), 1)
  const ranks = PROFILE_MARKS.map((page) => leafRank({ tab: 'profile', page }))
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'the bookmarks in the order they hang')
})

test('locked bookmarks: no frames, only gifts, frames', () => {
  const none = { frames: false, gifts: false }
  const gifts = { frames: false, gifts: true }
  const frames = { frames: true, gifts: false }
  assert.deepEqual(PROFILE_MARKS.map((m) => markOpen(m, none)), [true, false, false, false, false])
  assert.deepEqual(PROFILE_MARKS.map((m) => markOpen(m, gifts)), [true, false, false, true, true])
  assert.deepEqual(PROFILE_MARKS.map((m) => markOpen(m, frames)), [true, true, true, true, true])
  assert.equal(shownPage('medals', none), 'overview')
  assert.equal(shownPage('edit', gifts), 'overview')
  assert.equal(shownPage('gifts', gifts), 'gifts')
  assert.equal(shownPage('edit', frames), 'edit')
})

const near = { id: 1, number: 777, x: 486, y: 500, size: 1 } // founder, lucky, by the heart
const early = { id: 2, number: 12, x: 400, y: 400, size: 1 } // founder
const late = { id: 3, number: 4812, x: 300, y: 300, size: 1 } // nothing

test('seals: all six, the earned ones counted with their frames', () => {
  const s = sealsOf([near, early, late], NO_MILESTONES)
  assert.deepEqual(s.map((x) => x.id), ['founder', 'lucky', 'heart-neighbour', 'first-wave', 'first-in-zone', 'last-spot'])
  assert.deepEqual(s.map((x) => x.count), [2, 1, 1, 0, 0, 0], 'wave 2 still closed: no first wave seal yet')
  assert.deepEqual(s[0]!.frames, [1, 2])
  assert.equal(s[0]!.label, 'Founder')
  assert.ok(s.every((x) => x.title.length > 0))
  const opened = sealsOf([near, early, late], { ...NO_MILESTONES, firstWaveLast: 5000 })
  assert.equal(opened[3]!.count, 3)
  assert.deepEqual(sealsOf([], null).map((x) => x.count), [0, 0, 0, 0, 0, 0])
})

test('a new seal lights the dot until it is seen', () => {
  const one = sealsOf([near], NO_MILESTONES)
  assert.equal(sealTally(one), 'founder:1,lucky:1,heart-neighbour:1')
  assert.ok(!hasNewSeal(one, null), 'no tally kept yet: nothing is new')
  assert.ok(hasNewSeal(one, ''), 'the first seals after an empty tally')
  assert.ok(!hasNewSeal(one, sealTally(one)))
  assert.ok(hasNewSeal(one, 'founder:1,lucky:1'), 'a new kind')
  assert.ok(hasNewSeal(sealsOf([near, early], NO_MILESTONES), sealTally(one)), 'one more of a kind')
  assert.ok(!hasNewSeal(sealsOf([], NO_MILESTONES), ''))
})

test('the ledger: days on the wall, numbers', () => {
  const day = 86_400_000
  assert.equal(daysOnWall(null, Date.now()), 0)
  assert.equal(daysOnWall(1000, 1000), 1, 'the first day counts')
  assert.equal(daysOnWall(0, 18 * day), 18)
  assert.equal(hashNum(4812), '#4,812')
  assert.equal(hashNum(null), '')
})

test('the portrait makes room for a long name and a long bio', () => {
  assert.equal(portraitOf({ name: 'Aziza', bio: '' }), 30)
  assert.equal(portraitOf({ name: 'Aziza', bio: 'x'.repeat(80) }), 30)
  assert.equal(portraitOf({ name: 'Aziza', bio: 'x'.repeat(160) }), 20)
  assert.equal(portraitOf({ name: 'Aleksandra Konstantinopolskaya', bio: 'x'.repeat(60) }), 20)
})

test('the profile form says what is wrong, field by field', () => {
  assert.deepEqual(profileFormErrors({ handle: 'dilnoza', name: 'Dilnoza', bio: '' }), { handle: '', name: '', bio: '' })
  const bad = profileFormErrors({ handle: 'a!', name: ' ', bio: 'see example.com' })
  assert.ok(bad.handle)
  assert.equal(bad.name, 'Add a name.')
  assert.match(bad.bio, /Links/)
  assert.match(profileFormErrors({ handle: 'admin', name: 'x', bio: '' }).handle, /reserved/)
})

test('the key shows only its ends', () => {
  assert.equal(maskedKey('7f3a9c21-1111-2222-3333-4444440c21e'), '7f3a9c21-••••-••••-0c21e')
  assert.equal(maskedKey('short'), 'short')
})

test("the key's file: the key and where to paste it", () => {
  const text = keyFileText('7f3a9c21-1111-2222-3333-44440c21e')
  assert.match(text, /^The Living Wall — your key\n\n7f3a9c21-1111-2222-3333-44440c21e\n/)
  assert.match(text, /open your profile/)
  assert.doesNotMatch(text, /My frames/)
})
