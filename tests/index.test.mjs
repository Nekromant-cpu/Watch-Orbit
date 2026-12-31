import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { createIndex, catalogIndex, readGzip } from '../src/index-core.js'
import { setLanguage } from '../src/i18n.js'
import { planQueries, graphNodes } from '../src/discovery.js'

const id = (n) => 'tt' + String(n).padStart(7, '0')
function add(index, n, kind = 'movie', year = '2016', genre = 'Action,Crime', adult = 0) {
  index.rating([id(n), 8.1, n * 1000].join('\t'))
  index.title([id(n), kind, 'Film ' + n, 'Original ' + n, adult, year, '\\N', 112, genre].join('\t'))
}
test('Streamed IMDb records survive chunk boundaries, Unicode, CRLF and missing final newline', async () => {
  const rows = ['title\tdata', 'Rätsel 🍿', 'a'.repeat(100000), 'end']
  const data = gzipSync(rows.join('\r\n'))
  const seen = []
  await readGzip(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < data.length; i += 7) c.enqueue(data.slice(i, i + 7))
        c.close()
      },
    }),
    (s) => seen.push(s),
  )
  assert.deepEqual(seen, rows)
})
test('Every eligible title is reachable exactly once, including oversized, same-year and undated groups', () => {
  const index = createIndex()
  for (let n = 1; n <= 2631; n++) add(index, n)
  add(index, 2632, 'tvMiniSeries', '\\N', '\\N')
  add(index, 2633, 'tvSeries', '2003', 'Animation')
  add(index, 2634, 'tvEpisode')
  add(index, 2635, 'videoGame')
  const db = catalogIndex(index.finish())
  const seen = new Set()
  function visit(path = []) {
    const section = db.section({ path })
    assert.equal(
      section.total,
      section.children.reduce((sum, g) => sum + g.count, 0),
    )
    if (!section.leaf) {
      assert.ok(path.length < 4)
      for (const g of section.children) visit([...path, g.key])
    } else {
      assert.equal(section.total, section.items.length)
      for (const t of section.items) {
        assert.ok(!seen.has(t.id))
        seen.add(t.id)
      }
    }
  }
  visit()
  assert.equal(seen.size, 2633)
  assert.equal(db.section({ format: 'series' }).total, 2)
  assert.equal(db.section({ format: 'movie' }).total, 2631)
  assert.equal(db.find('Original 11')[0].id, id(11))
  assert.equal(db.find('https://www.imdb.com/title/tt0000012/')[0].score, 8.1)
  assert.equal(db.find('tt0002634').length, 0)
  assert.ok(db.section().children.some((g) => g.label === 'No genre'))
  setLanguage('de')
  assert.ok(db.section().children.some((g) => g.label === 'Ohne Genre'))
  setLanguage('en')
})
test('Full-catalog retrieval serves separate interests in both formats and excludes seen, adult and future entries', () => {
  const index = createIndex()
  add(index, 1)
  add(index, 2, 'tvSeries')
  add(index, 3, 'movie', 2014, 'Family,Animation')
  add(index, 4, 'tvSeries', 2021, 'Family')
  add(index, 5, 'short', 2031)
  add(index, 6, 'video', 2015, 'Action', 1)
  add(index, 7)
  const db = catalogIndex(index.finish())
  const profiles = [
    { genres: ['Crime', 'Action'], years: [2017] },
    { genres: ['Family', 'Animation'], years: [2021] },
  ]
  assert.deepEqual(
    db
      .candidates({ profiles, seen: [id(7)], now: 2026 })
      .map((t) => t.id)
      .sort(),
    [1, 2, 3, 4].map(id),
  )
})
test('The live plan covers both genres before deepening a group and graph nodes keep the whole pool', () => {
  const groups = [
    { id: 'a', label: 'Family', ids: [id(1)], genres: ['Family', 'Animation'] },
    { id: 'b', label: 'Action', ids: [id(2)], genres: ['Action', 'Crime'] },
  ]
  const seed = (n) => ({ id: n, genres: [], type: 'movie', year: 1999, score: 8 })
  const jobs = planQueries(groups, seed, 0, 1)
  assert.deepEqual(
    jobs.slice(0, 2).map(([, p]) => p.genre),
    ['Family', 'Action'],
  )
  assert.equal(new Set(jobs.map((x) => JSON.stringify(x))).size, jobs.length)
  const nodes = graphNodes(
    Array.from({ length: 300 }, (_, i) => seed(id(i + 1))),
    { [id(1)]: { rating: 9 }, [id(2)]: { rating: 8 } },
    [{ item: seed(id(3)), interestId: 'b', score: 2, sourceId: id(2) }],
    groups,
  )
  assert.equal(nodes.length, 300)
  assert.equal(nodes[0].rating, 9)
  assert.equal(nodes[2].cluster, 'Action')
  assert.equal(nodes[2].sourceId, id(2))
})
