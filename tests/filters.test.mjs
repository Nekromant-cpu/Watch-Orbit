import test from 'node:test'
import assert from 'node:assert/strict'
import { accepts, filterDefaults, restoreFilters } from '../src/filters.js'

const saved = { version: 1, format: 'movie', rating: 'rated', genre: 'Crime', score: 8, mins: 120, year: 2005 }

test('Only known, valid fields are restored from local storage', () => {
  for (const value of [
    undefined,
    null,
    [],
    {},
    'bad',
    { ...saved, version: 2 },
    { version: 1, format: 'other', rating: true, genre: 'Mystery!', score: 10, mins: '30', year: 10000 },
  ])
    assert.deepEqual(restoreFilters(value), filterDefaults)
  const { version, ...expected } = saved
  assert.deepEqual(restoreFilters({ ...saved, titles: [], user: 'ignored' }), expected)
  assert.deepEqual(restoreFilters({ ...saved, year: '2005' }), { ...expected, year: 0 })
})

test('Type, public score, runtime, year and genre all restrict rediscovery', () => {
  const title = { type: 'movie', genres: ['Drama', 'Crime'], score: 8, year: 2005, runtime: 120 }
  const filters = restoreFilters(saved)
  assert.ok(accepts(title, filters))
  for (const difference of [
    { type: 'series' },
    { genres: ['Drama'] },
    { score: 7.9 },
    { year: 0 },
    { runtime: 0 },
    { runtime: 121 },
  ]) {
    assert.equal(accepts({ ...title, ...difference }, filters), false)
    assert.ok(accepts({ ...title, ...difference }, filterDefaults))
  }
})
