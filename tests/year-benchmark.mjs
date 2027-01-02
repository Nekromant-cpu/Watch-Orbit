// Run separately from the unit suite. No network or browser data is used.
import { createIndex, catalogIndex } from '../src/index-core.js'
import assert from 'node:assert/strict'

const source = createIndex()
const genres = [
  'Action',
  'Comedy',
  'Family',
  'Thriller',
  'Adventure',
  'Drama',
  'Mystery',
  'Western',
  'Crime',
  'Horror',
  'Fantasy',
  'Animation',
]
const count = 1_000_000
for (let n = 1; n <= count; n++) {
  const id = 'tt' + (n + 1000000)
  const year = n % 101 ? 1900 + (Math.floor(n / genres.length) % 125) : '\\N'
  source.rating([id, 7, n % 5000].join('\t'))
  source.title([id, 'movie', 'Film ' + n, '\\N', 0, year, '\\N', 90, genres[n % genres.length]].join('\t'))
}
const index = catalogIndex(source.finish())
const start = performance.now()
const root = index.section({ revision: 1 })
assert.equal(root.total, count)
const sectionMs = performance.now() - start
const times = []
for (let i = 0; i < 200; i++) {
  const from = 1900 + ((i * 7) % 116)
  const range = { from, to: from + 9, unknown: false }
  const before = performance.now()
  const result = index.filterSection({ revision: 1, range })
  times.push(performance.now() - before)
  assert.ok(result.total > 70000 && result.total < 90000)
}
times.sort((a, b) => a - b)
console.log(
  'Rows',
  count,
  'initial section (ms)',
  sectionMs.toFixed(1),
  '200 ten-year queries, median / p95 (ms)',
  times[99].toFixed(2),
  times[189].toFixed(2),
)
