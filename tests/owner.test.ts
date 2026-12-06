import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newOwnerKey, parseOwnerKey } from '../app/shared/owner.ts'
import { giftLink, parseGifts, parseGiftToken } from '../app/shared/gifts.ts'

test('new keys are random UUID v4', () => {
  const a = newOwnerKey(), b = newOwnerKey()
  assert.notEqual(a, b)
  assert.equal(parseOwnerKey(a), a)
  assert.equal(newOwnerKey(() => new Uint8Array(16)), '00000000-0000-4000-8000-000000000000')
})

test('pasted keys are tidied up, anything else is refused', () => {
  const k = '0f8e4c2a-9b1d-4e3f-a6c7-1234567890ab'
  assert.equal(parseOwnerKey(`  ${k.toUpperCase()} `), k)
  assert.equal(parseOwnerKey(`"${k}"`), k)
  assert.equal(parseOwnerKey('0f8e4c2a-9b1d-1e3f-a6c7-1234567890ab'), null, 'not v4')
  assert.equal(parseOwnerKey('hello'), null)
  assert.equal(parseOwnerKey(null), null)
})

const tok = 'A'.repeat(32)

test('gift links are remembered by frame id, valid ones only', () => {
  assert.deepEqual(parseGifts(null), {})
  assert.deepEqual(parseGifts('[1]'), {})
  assert.deepEqual(parseGifts(JSON.stringify({ 5: tok, x: tok, 6: 'short', 7: 3 })), { 5: tok })
})

test('gift links and tokens', () => {
  assert.equal(giftLink('https://a.io', '/remember-me-web/', tok), `https://a.io/remember-me-web/gift/?t=${tok}`)
  assert.equal(giftLink('http://localhost:3000', '/', tok), `http://localhost:3000/gift/?t=${tok}`)
  assert.equal(parseGiftToken(giftLink('https://a.io', '/x/', tok)), tok)
  assert.equal(parseGiftToken(`https://a.io/remember-me-web/gift/${tok}`), tok)
  assert.equal(parseGiftToken(`https://a.io/gift/${tok}?x=1`), tok)
  assert.equal(parseGiftToken(tok), tok)
  assert.equal(parseGiftToken('https://a.io/gift/short'), null)
})
