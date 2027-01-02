import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGraph, project, zoomAt } from '../src/graph.js'
import { graphNodes } from '../src/discovery.js'
import { language, setLanguage } from '../src/i18n.js'

const camera = () => ({ zoom: 1, yaw: 0, pitch: 0, dx: 0, dy: 0 })
const title = (id, fields = {}) => ({ id, title: 'Movie ' + id, cluster: 'Group A', ...fields })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' should equal ' + b)

test('all movies and series remain reachable, including rated and unclassified titles', () => {
  const items = Object.freeze(
    [
      title('a', { rating: 10 }),
      title('b', { type: 'series', cluster: 'Group B' }),
      title('c', { cluster: 'Group B', match: 99 }),
      title('d', { cluster: undefined }),
    ].map(Object.freeze),
  )
  const graph = buildGraph(items, 'b')
  assert.equal(graph.points.length, items.length)
  assert.equal(graph.groups.length, 3)
  assert.equal(graph.groups[0].members[0].item, items[1])
  assert.deepEqual(new Set(graph.byId.keys()), new Set(items.map((x) => x.id)))
  assert.equal(graph.edges.length, 0)
  for (const list of [[], [items[0]], items.slice(0, 3), items]) {
    const sub = buildGraph(list, 'missing')
    project(sub, camera(), 350, 470)
    assert.ok(sub.points.every((p) => p.visible && Number.isFinite(p.size)))
  }
})

test('links use actual similarities and recommendation sources without duplicates or loops', () => {
  const graph = buildGraph([
    title('a', { tags: ['Time travel', 'Mystery'], directors: ['A'], sourceId: 'a' }),
    title('b', { tags: ['Time travel'], directors: ['A'], cluster: 'Group B' }),
    title('c', { tags: ['Time travel'] }),
    title('d', { tags: ['Music'] }),
    title('e', { sourceId: 'b' }),
  ])
  const ids = graph.edges.map((e) => [e.a.item.id, e.b.item.id].sort().join(''))
  assert.deepEqual(ids.sort(), ['ab', 'ac', 'bc', 'be'])
  const a = graph.byId.get('a')
  assert.equal(graph.byId.get('d').edges.length, 0)
  assert.ok(a.edges[0].score > a.edges[1].score)
  assert.ok(a.edges.every((e) => e.a.edges.includes(e) && e.b.edges.includes(e)))
})

test('rating overrides match when sizing a star at the same camera depth', () => {
  function size(fields) {
    const graph = buildGraph([title('a', fields)])
    project(graph, camera(), 800, 600)
    return graph.points[0].size
  }
  assert.ok(size({ rating: 9, match: 10 }) > size({ rating: 2, match: 95 }))
  assert.ok(size({ match: 85 }) > size({ match: 20 }))
  near(size({ rating: 7 }), size({ match: 70 }))
})

test('rotation reveals depth, is deterministic and scales with the viewport', () => {
  const items = Array.from({ length: 100 }, (_, i) => title(String(i), { cluster: String(i % 7) }))
  const { points } = buildGraph(items, '0')
  const again = buildGraph(items, '0')
  const graph = buildGraph(items, '0')
  project(graph, camera(), 800, 600)
  near(graph.points[0].left, 400)
  near(graph.points[0].top, 300)
  project(again, { ...camera(), yaw: Math.PI / 2 }, 800, 600)
  assert.ok(again.points.some((p, i) => Math.abs(p.left - graph.points[i].left) > 40))
  for (const [i, p] of points.entries()) {
    near(p.z, again.points[i].z)
    near(p.x, again.points[i].x)
  }
  project(again, camera(), 400, 300)
  for (const [i, p] of graph.points.entries()) {
    near(p.left, again.points[i].left * 2)
    near(p.top, again.points[i].top * 2)
  }
})

test('zoom preserves the star under the cursor, including both zoom limits', () => {
  const graph = buildGraph([title('a'), title('b')])
  const view = { ...camera(), yaw: 0.6, pitch: -0.5, dx: 0.1, dy: 0.05 }
  project(graph, view, 820, 540)
  const { left, top } = graph.points[1]
  for (const factor of [2.4, 1000, 0.00001]) {
    zoomAt(view, factor, left / 820 - 0.5, top / 540 - 0.5)
    project(graph, view, 820, 540)
    near(graph.points[1].left, left)
    near(graph.points[1].top, top)
    assert.ok(view.zoom >= 0.48 && view.zoom <= 24)
  }
})

test('a large homogeneous catalog produces a bounded, sparse graph', () => {
  const items = Array.from({ length: 10000 }, (_, i) =>
    title(String(i), { genres: ['Drama'], tags: ['Family'], cluster: String(i % 12) }),
  )
  const graph = buildGraph(items, '53')
  assert.equal(graph.points.length, items.length)
  assert.ok(graph.edges.length <= items.length * 3)
  assert.ok(graph.points.every((p) => p.edges.length > 0))
  project(graph, { ...camera(), yaw: 1.6, pitch: 0.2 }, 1024, 640)
  assert.ok(graph.points.every((p) => Number.isFinite(p.left + p.top + p.size)))
})

test('cluster fallbacks use English by default and switch with the language', (t) => {
  t.after(() => setLanguage('en'))
  const items = ['movie', 'series'].map((type) => ({ id: type, type, genres: [], score: 8 }))
  items.push({ id: 'romance', type: 'movie', genres: ['Romance'], score: 8 })
  const names = () => graphNodes(items, {}, [], []).map((item) => item.cluster)
  assert.equal(language, 'en')
  assert.deepEqual(names(), ['Movies', 'TV series', 'Romance'])
  assert.equal(buildGraph(items).groups[0].name, 'Other')
  setLanguage('de')
  assert.deepEqual(names(), ['Filme', 'Serien', 'Liebesfilm'])
  assert.equal(buildGraph(items).groups[0].name, 'Weitere')
})

test('Universe controls, accessibility labels and catalog details use the active locale', async (t) => {
  // The catalog module reads the extension API on import. Rendering needs no permissions.
  const previous = globalThis.browser
  globalThis.browser ??= {}
  t.after(() => {
    setLanguage('en')
    if (previous === undefined) delete globalThis.browser
  })
  const { graphPage, indexSettings, sidebar } = await import('../src/space.js')
  const { atlas } = await import('../src/atlas.js')
  const original = { ...atlas }
  t.after(() => {
    for (const key of Object.keys(atlas)) delete atlas[key]
    Object.assign(atlas, original)
  })
  const page = (total = 39842) =>
    graphPage({
      mode: 'personal',
      format: 'all',
      types: [],
      crumbs: [],
      labels: [{ label: 'Action & Drama', count: total }],
      total,
      shown: 1,
      history: true,
    })
  const selected = () => sidebar(title('a', { type: 'movie', rating: 9, genres: [] }), [])
  assert.match(page(), /<h1>Universe<\/h1>/)
  assert.match(page(), /39,842 titles · 1 shown/)
  assert.match(page(1), />1 title<\/span>/)
  assert.match(page(), /aria-label="Zoom in"/)
  assert.match(page(), /aria-label="First release year"/)
  assert.match(page(), /aria-label="Last release year"/)
  assert.match(page(), /Include unknown years/)
  assert.match(page(), /Action &amp; Drama · 39,842/)
  assert.match(selected(), /Your rating · 9\/10/)
  assert.match(indexSettings(), /Download catalog/)
  Object.assign(atlas, { ready: true, count: 39842, saved: true, version: '2025-03-16T12:00:00' })
  assert.match(indexSettings(), /39,842 titles · As of 3\/16\/2025/)
  setLanguage('de')
  assert.match(page(), /<h1>Filmkosmos<\/h1>/)
  assert.match(page(), /39\.842 Titel · 1 im Überblick/)
  assert.match(page(), /aria-label="Vergrößern"/)
  assert.match(page(), /aria-label="Erstes Erscheinungsjahr"/)
  assert.match(page(), /aria-label="Letztes Erscheinungsjahr"/)
  assert.match(page(), /Unbekannte Jahre einbeziehen/)
  assert.match(page(), /Jahre zurücksetzen/)
  assert.match(page(), /Action &amp; Drama · 39\.842/)
  assert.match(selected(), /Deine Wertung · 9\/10/)
  assert.match(indexSettings(), /39\.842 Titel · Stand 16\.3\.2025/)
  setLanguage('en')
  assert.match(page(), /aria-label="Reset view"/)
})
