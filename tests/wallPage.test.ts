import { test } from 'node:test'
import assert from 'node:assert/strict'
import { afterFinale, escapeStep, finaleLink, finaleOf, tourNumbers } from '../app/shared/wallPage.ts'
import { escapeLit, litFrames, litLabel, type Lit } from '../app/shared/lit.ts'
import { NO_MILESTONES } from '../app/shared/wall.ts'

const none = { panel: false, community: false, card: false, spot: false }

test('Esc closes the settings, the panel, then a plate, a frame card, then a free cell', () => {
  assert.equal(escapeStep({ ...none, settings: true, panel: true, community: true, card: true, spot: true }), 'settings')
  assert.equal(escapeStep({ ...none, settings: true, card: true }), 'settings')
  assert.equal(escapeStep({ ...none, panel: true, community: true, card: true, spot: true }), 'panel')
  assert.equal(escapeStep({ ...none, community: true, card: true }), 'community')
  assert.equal(escapeStep({ ...none, card: true, spot: true }), 'card')
  assert.equal(escapeStep({ ...none, spot: true }), 'spot')
  assert.equal(escapeStep(none), null)
})

test('the finale from the query', () => {
  assert.equal(finaleOf({ n: '12' }), 'select')
  assert.equal(finaleOf({ n: '12', unwrapped: '1' }), 'select')
  assert.equal(finaleOf({ n: '12', mine: '1' }), 'birth')
  assert.equal(finaleOf({ n: '12', mine: '1', unwrapped: '1' }), 'unwrap')
})

test('the payment and an opened gift lead to the finale; once it has played the address is plain', () => {
  const bought = finaleLink({ id: 9, number: 4812 })
  assert.deepEqual(bought, { path: '/', query: { n: '4812', mine: '1' } })
  assert.equal(finaleOf(bought.query), 'birth')
  const opened = finaleLink({ id: 9, number: 4812 }, true)
  assert.equal(finaleOf(opened.query), 'unwrap')
  assert.deepEqual(finaleLink({ id: 9, number: null }).query, { frame: '9', mine: '1' })
  assert.deepEqual(afterFinale(opened.query), { n: '4812' })
  assert.deepEqual(afterFinale({ n: '4812', mine: '1', profile: 'key' }), { n: '4812', profile: 'key' })
  assert.equal(afterFinale({ n: '4812' }), null)
})

test('a tour keeps whole positive numbers, at most 50', () => {
  assert.deepEqual(tourNumbers('212,777,x,0,-3,1.5,1004'), [212, 777, 1004])
  assert.equal(tourNumbers(Array.from({ length: 60 }, (_, i) => i + 1).join(',')).length, 50)
})

const off: Lit = { tag: null, country: null, community: null, mine: false }
const near = { id: 1, number: 777, x: 486, y: 500, size: 1, country: 'KZ' }
const far = { id: 2, number: 4812, x: 400, y: 400, size: 1, country: 'DE' }

test('lit frames: a tag, a country, mine, or none', () => {
  const all = [near, far]
  assert.deepEqual(litFrames(all, off, [], NO_MILESTONES), [])
  assert.deepEqual(litFrames(all, { ...off, tag: 'founder' }, [], NO_MILESTONES), [near])
  assert.deepEqual(litFrames(all, { ...off, country: 'DE' }, [], NO_MILESTONES), [far])
  assert.deepEqual(litFrames(all, { ...off, mine: true }, [far], NO_MILESTONES), [far])
})

test('the lit pill and Esc on the filter', () => {
  assert.equal(litLabel(off, 0), null)
  assert.deepEqual(litLabel({ ...off, mine: true }, 2), { glyph: 'mine', flag: null, label: 'My frames', count: 2 })
  assert.equal(litLabel({ ...off, tag: 'founder' }, 1)?.label, 'Founders')
  assert.equal(litLabel({ ...off, tag: 'founder' }, 1)?.glyph, 'founder')
  assert.equal(litLabel({ ...off, country: 'DE' }, 1)?.flag, 'DE')
  assert.deepEqual(escapeLit({ tag: 'founder', country: 'DE', community: null, mine: true }), { tag: null, country: 'DE', community: null, mine: true })
  assert.deepEqual(litFrames([near, far], { ...off, community: 7 }, [], NO_MILESTONES), [], 'a community lights its outline, not its frames')
  assert.deepEqual(litLabel({ ...off, community: 7 }, 12, 'Book club'), { glyph: 'community', flag: null, label: 'Book club', count: 12 })
  assert.deepEqual(escapeLit({ ...off, community: 7, mine: true }), { ...off, mine: true })
  assert.deepEqual(escapeLit({ ...off, country: 'DE', mine: true }), { ...off, mine: true })
  assert.deepEqual(escapeLit({ ...off, mine: true }), off)
})
