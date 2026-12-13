import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchCommunities } from '../app/shared/community.ts'

const list = [
  { id: 1, name: 'Night Owls', place: 1 },
  { id: 2, name: 'Café Regulars', place: 2 },
  { id: 3, name: 'Owl Lovers', place: 3 },
  { id: 4, name: 'Bowling Club', place: 4 },
]
const ids = (q: string, limit?: number) => searchCommunities(list, q, limit).map((c) => c.id)

test('community search: start of the name, then a word, then anywhere; by place', () => {
  assert.deepEqual(ids(''), [])
  assert.deepEqual(ids('   '), [])
  assert.deepEqual(ids('owl'), [3, 1, 4])
  assert.deepEqual(ids('night owls'), [1])
  assert.deepEqual(ids('cafe'), [2], 'accents do not matter')
  assert.deepEqual(ids('  CLUB '), [4])
  assert.deepEqual(ids('owl', 2), [3, 1])
  assert.deepEqual(ids('xyz'), [])
})
