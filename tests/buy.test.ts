import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookSteps, buyLink, buyOf, firstStep, legacyBuyQuery, numberRuns, turnDir, withoutBuy } from '../app/shared/buy.ts'

test('the book is closed without ?buy', () => {
  assert.equal(buyOf({}), null)
  assert.equal(buyOf({ n: '12', gift: '1' }), null)
})

test('?buy opens it, for me, as a gift or as the draft says', () => {
  assert.equal(buyOf({ buy: 'me' })!.mode, 'me')
  assert.equal(buyOf({ buy: 'gift' })!.mode, 'gift')
  for (const b of ['1', '', null, 'x']) assert.equal(buyOf({ buy: b })!.mode, null)
})

test('what came with the link', () => {
  assert.deepEqual(buyOf({ buy: 'me', at: '300,412', near: '10,20', join: '7', cancelled: '1' }), {
    mode: 'me', at: { x: 300, y: 412 }, near: { x: 10, y: 20 }, join: 7, cancelled: true,
  })
  assert.deepEqual(buyOf({ buy: 'gift', at: 'a,b', near: '1', join: '-3', cancelled: 'yes' }), {
    mode: 'gift', at: null, near: null, join: null, cancelled: false,
  })
})

test('links that open the book', () => {
  assert.deepEqual(buyLink(), { path: '/', query: { buy: 'me' } })
  assert.deepEqual(buyLink({ gift: true, at: { x: 3, y: 4 } }), { path: '/', query: { buy: 'gift', at: '3,4' } })
  assert.deepEqual(buyLink({ near: { x: 5, y: 6 }, join: 12 }), { path: '/', query: { buy: 'me', near: '5,6', join: '12' } })
  assert.deepEqual(buyLink({ at: null, near: null, join: null }), { path: '/', query: { buy: 'me' } })
})

test('old purchase links land in the book', () => {
  assert.deepEqual(legacyBuyQuery({}, false), { buy: 'me' })
  assert.deepEqual(legacyBuyQuery({ gift: '1', at: '3,4', near: 'x', join: '9' }, false), { buy: 'gift', at: '3,4', join: '9' })
  // Back from a cancelled payment: the draft knows whether it was a gift.
  assert.deepEqual(legacyBuyQuery({ cancelled: '1' }, true), { buy: '1', cancelled: '1' })
  assert.deepEqual(legacyBuyQuery({ gift: '1', near: '1,2' }, true), { buy: 'gift', near: '1,2' })
})

test('closing the book keeps the rest of the address', () => {
  assert.deepEqual(withoutBuy({ buy: 'gift', at: '1,2', near: '3,4', join: '5', cancelled: '1', n: '12', tour: '1,2' }), { n: '12', tour: '1,2' })
  // The profile is in the same book.
  assert.deepEqual(withoutBuy({ profile: 'medals', n: '12' }), { n: '12' })
  // So are the ranks.
  assert.deepEqual(withoutBuy({ ranks: 'buyers', n: '12' }), { n: '12' })
})

test('pages: a gift has no details', () => {
  assert.deepEqual(bookSteps('me'), ['details', 'spot', 'pay'])
  assert.deepEqual(bookSteps('gift'), ['spot', 'pay'])
})

test('back from the payment page, straight at the spot once the details are done', () => {
  assert.equal(firstStep('me', false, true), 0)
  assert.equal(firstStep('me', true, false), 0)
  assert.equal(firstStep('me', true, true), 1)
  assert.equal(firstStep('gift', true, true), 0)
})

test('which way the page turns', () => {
  assert.equal(turnDir({ mode: 'me', step: 0 }, { mode: 'me', step: 1 }), 1)
  assert.equal(turnDir({ mode: 'me', step: 2 }, { mode: 'me', step: 0 }), -1)
  assert.equal(turnDir({ mode: 'gift', step: 1 }, { mode: 'gift', step: 1 }), 0)
  // The gift's bookmark sits after For me's.
  assert.equal(turnDir({ mode: 'me', step: 2 }, { mode: 'gift', step: 0 }), 1)
  assert.equal(turnDir({ mode: 'gift', step: 0 }, { mode: 'me', step: 0 }), -1)
})

test('numbers come apart from the words, prices and thousands whole', () => {
  const runs = (s: string) => numberRuns(s).map((r) => (r.num ? `[${r.text}]` : r.text)).join('')
  assert.equal(runs('Rises to $3.99 in 1,997 spots'), 'Rises to [$3.99] in [1,997] spots')
  assert.equal(runs('Cell (453, 519) · 3 cells'), 'Cell [(453, 519)] · [3] cells')
  assert.equal(runs('Next to Anna (#1,204)'), 'Next to Anna ([#1,204])')
  assert.equal(runs('Pay $29'), 'Pay [$29]')
  assert.equal(runs('No numbers here'), 'No numbers here')
  assert.deepEqual(numberRuns(''), [])
  assert.deepEqual(numberRuns('12'), [{ text: '12', num: true }])
})
