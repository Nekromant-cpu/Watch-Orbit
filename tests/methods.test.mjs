import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interests, recommend, diversify } from '../src/engine.js'
import { graphNodes, profileQueries, planQueries } from '../src/discovery.js'
import { buildGraph, project } from '../src/graph.js'
import { catalogIndex, createIndex } from '../src/index-core.js'

const film = (id, title, genres, score = 7) => ({
  id: 'tt900000' + id,
  title,
  genres,
  score,
  year: 2020,
  type: 'movie',
})
const credits = { tags: ['Heist'], directors: ['J. Lane'], cast: ['R. Fox'] }
const kite = film(1, 'Kite Day', ['Family'])
const night = { ...film(2, 'Night Run', ['Action', 'Thriller']), ...credits }
const red = { ...film(3, 'Red Line', ['Action', 'Thriller', 'Adventure']), ...credits }
const ford = film(4, 'Last Ford', ['Action', 'Thriller'])
const bridge = film(5, 'High Bridge', ['Action', 'Thriller'], 8)
const boat = film(6, 'Paper Boat', ['Family'])
const crew = film(7, 'Rescue Crew', ['Family', 'Action'])
const titles = [kite, night, red, ford, bridge, boat, crew]
const entries = { [kite.id]: { rating: 10 }, [night.id]: { rating: 10 }, [red.id]: { rating: 9 } }
const groups = interests(entries, titles)
const get = (id) => titles.find((t) => t.id === id)
const index = createIndex()
for (const t of titles) {
  index.rating([t.id, t.score, 1400].join('\t'))
  index.title([t.id, t.type, t.title, t.title, 0, t.year, '\\N', 90, t.genres.join(',')].join('\t'))
}
const catalog = catalogIndex(index.finish())

const candidates = catalog.candidates({
  profiles: profileQueries(groups, get),
  seen: Object.keys(entries),
  now: 2020,
})
const pool = [kite, night, red, ...candidates]
const ranked = recommend(pool, entries)
const names = (rows) => rows.map((x) => x.item.title)
const paper = readFileSync(new URL('../docs/methods.md', import.meta.url), 'utf8')

test('Methods example retrieves both interests before ranking the four unseen films', () => {
  assert.deepEqual(
    groups.map((g) => g.ids),
    [[night.id, red.id], [kite.id]],
  )
  assert.deepEqual(
    planQueries(groups, get, 0, 0)
      .slice(0, 4)
      .map(([type, p]) => [type, p.genre]),
    [
      ['movie', 'Action'],
      ['movie', 'Family'],
      ['series', 'Action'],
      ['series', 'Family'],
    ],
  )
  assert.deepEqual(
    candidates.map((t) => t.title),
    ['High Bridge', 'Last Ford', 'Rescue Crew', 'Paper Boat'],
  )
  assert.deepEqual(
    ranked.map((x) => x.sourceId),
    [night.id, night.id, night.id, kite.id],
  )
  assert.deepEqual(names(diversify(ranked)), ['High Bridge', 'Paper Boat', 'Last Ford', 'Rescue Crew'])
  assert.deepEqual(
    recommend(candidates).map((x) => x.score),
    [0.05, 0, 0, 0],
  )
})

test('Methods table follows the ranker when Red Line changes from 9 to 1', () => {
  const changed = recommend(pool, { ...entries, [red.id]: { rating: 1 } })
  assert.deepEqual(names(changed), ['Paper Boat', 'High Bridge', 'Last Ford', 'Rescue Crew'])
  assert.equal(changed.at(-1).sourceId, kite.id)
  const table = ranked.map(({ item, score }, i) => {
    const j = changed.findIndex((x) => x.item.id === item.id)
    return `| ${item.title} | ${score.toFixed(4)} | ${i + 1} | ${changed[j].score.toFixed(4)} | ${j + 1} |`
  })
  assert.ok(paper.includes(table.join('\n')), 'Update the worked scores and raw ranks in docs/methods.md')
})

test('Exactly 0.4 starts a new interest, just above it joins the existing one', () => {
  const seed = film(1, 'Seed', ['Action'])
  const probe = film(2, 'Probe', ['Action', 'Thriller', 'Horror', 'Mystery', 'Crime'])
  // Four unit axes and an explicitly praised genre have length 2.5.
  const count = (note) =>
    interests({ [seed.id]: { rating: 10 }, [probe.id]: { rating: 9, note } }, [seed, probe]).length
  assert.equal(count('I liked crime'), 2)
  assert.equal(count(''), 1)
})

test('Methods graph distinguishes personal clusters, catalog labels, source links and overlap', () => {
  const nodes = graphNodes(pool, entries, ranked, groups)
  const graph = buildGraph(nodes, bridge.id)
  const point = (t) => graph.byId.get(t.id)
  assert.equal(point(crew).group.name, 'Action & Thriller')
  const section = catalog.section({ known: Object.keys(entries) })
  assert.deepEqual(
    section.children.map((g) => [g.label, g.count]),
    [
      ['Action', 4],
      ['Family', 3],
    ],
  )
  assert.equal(graphNodes(section.items, entries, ranked, groups).find((t) => t.id === crew.id).cluster, 'Family')
  const edge = (a, b) => point(a).edges.find((e) => e.a === point(b) || e.b === point(b))
  assert.equal(edge(night, red).score.toFixed(4), '0.9393')
  assert.equal(edge(bridge, night).score, 1)
  assert.equal(edge(crew, bridge).score.toFixed(4), '0.5000')
  assert.equal(edge(crew, ford), undefined)
  assert.deepEqual(
    new Set(point(crew).edges.map((e) => (e.a === point(crew) ? e.b : e.a).item.title)),
    new Set(['Night Run', 'High Bridge', 'Kite Day', 'Paper Boat']),
  )
  assert.equal(graph.edges.length, 10)

  assert.equal(point(crew).item.match, 31)
  assert.equal(point(bridge).weight, point(night).weight)
  project(graph, { zoom: 1, yaw: 0, pitch: 0, dx: 0, dy: 0 }, 800, 600)
  const p = point(night)
  assert.equal(p.rank, 1)
  assert.deepEqual(
    [p.x, p.y, p.z, p.left, p.top, p.size].map((n) => n.toFixed(4)),
    ['0.3799', '0.1650', '0.3591', '550.2431', '346.7723', '6.3282'],
  )
  assert.equal(point(bridge).size.toFixed(4), '5.7600')
})
