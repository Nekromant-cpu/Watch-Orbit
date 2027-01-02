import test from 'node:test'
import assert from 'node:assert/strict'
import { allYears, matchesYear, yearBounds } from '../src/year-range.js'
import { catalogIndex, createIndex } from '../src/index-core.js'
import { buildGraph, withRepresentatives, project } from '../src/graph.js'

const range = (from, to, unknown = false) => ({ from, to, unknown, hide: false })
const id = (n) => 'tt' + String(n).padStart(7, '0')

test('Inclusive dates, single years, gaps and missing dates have the same rules in both modes', () => {
  const values = [0, undefined, 1990, 1991, 1999, 2001]
  assert.deepEqual(yearBounds(values.map((year) => ({ year }))), { min: 1990, max: 2001 })
  assert.deepEqual(yearBounds([{ year: 0 }, {}]), { min: null, max: null })
  const years = (interval) => values.filter((y) => matchesYear(y, interval))
  assert.deepEqual(years(allYears()), values)
  assert.deepEqual(years(range(1990, 1999)), [1990, 1991, 1999])
  assert.deepEqual(years(range(1999, 1999, true)), [0, undefined, 1999])
  assert.deepEqual(years(range(2000, 2000)), [])
})

function sample() {
  const index = createIndex()
  for (let i = 1; i <= 2500; i++) {
    // All newer titles outrank every 1990 title. Equal priorities must retain index order.
    const year = i <= 1250 ? 2010 : i <= 2498 ? 1990 : '\\N'
    index.rating([id(i), 7, i <= 1250 ? 500 : 100].join('\t'))
    index.title(
      [
        id(i),
        i === 2500 ? 'tvSeries' : 'movie',
        'Film ' + i,
        '\\N',
        0,
        year,
        '\\N',
        90,
        i === 2500 ? 'Family' : 'Action',
      ].join('\t'),
    )
  }
  return catalogIndex(index.finish())
}

test('Overview counts cover unsampled titles, tied representatives, unknown years and empty children', () => {
  const index = sample()
  const root = index.section({ revision: 1 })
  assert.deepEqual(root.bounds, { min: 1990, max: 2010 })
  assert.equal(root.items.length, 37)
  const filter = (r) => index.filterSection({ revision: 1, range: r })
  const early = filter(range(1990, 1990))
  assert.deepEqual(early.counts, [1248, 0])
  assert.equal(early.total, 1248)
  assert.deepEqual(
    early.extras.map((t) => t.id),
    Array.from({ length: 36 }, (_, i) => id(1251 + i)),
  )
  assert.deepEqual(filter(range(1991, 2009)), { counts: [0, 0], total: 0, extras: [] })
  assert.deepEqual(filter(range(1990, 2010)).counts, [2498, 0])
  assert.deepEqual(filter(range(1990, 1990, true)).counts, [1249, 1])
  assert.deepEqual(filter(allYears()), { counts: [2499, 1], total: 2500, extras: [] })
  const action = index.section({ revision: 2, path: [root.children[0].key] })
  assert.equal(filter(allYears()), null)
  assert.deepEqual(
    action.children.map((c) => c.key),
    [2010, 1990, 0],
  )
  assert.deepEqual(index.filterSection({ revision: 2, range: range(1990, 1999) }).counts, [0, 1248, 0])
  const movies = index.section({ revision: 3, format: 'movie', known: [id(2200)] })
  assert.equal(movies.items[0].id, id(2200))
  const picks = index.filterSection({ revision: 3, range: range(1990, 1990) })
  assert.equal(picks.extras.length, 35)
  assert.ok(picks.extras.every((t) => t.id !== id(2200)))
  const series = index.section({ revision: 4, format: 'series' })
  assert.deepEqual(series.bounds, root.bounds)
  assert.equal(series.leaf, true)
  assert.equal(series.items[0].year, 0)
  assert.equal(index.filterSection({ revision: 3, range: allYears() }), null)
})

test('Changing the overview sample preserves every shared position and restores the original graph', () => {
  const index = sample()
  const base = buildGraph(index.section({ revision: 1 }).items)
  const { extras } = index.filterSection({ revision: 1, range: range(1990, 1990) })
  const first = withRepresentatives(base, extras)
  const next = withRepresentatives(base, extras.slice(1))
  const view = { zoom: 1.5, yaw: 0.2, pitch: -0.1, dx: 0.04, dy: 0 }
  const coords = (p) => [p.left, p.top, p.size]
  for (const graph of [base, first, next]) project(graph, view, 320, 460)
  for (const p of base.points) assert.deepEqual(coords(p), coords(first.byId.get(p.item.id)))
  for (const p of next.points) assert.deepEqual(coords(p), coords(first.byId.get(p.item.id)))
  assert.equal(withRepresentatives(base, []), base)
  assert.equal(base.points.length, 37)
})
