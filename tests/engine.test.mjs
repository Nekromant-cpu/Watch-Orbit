import test from 'node:test'
import assert from 'node:assert/strict'
import { language, setLanguage } from '../src/i18n.js'
import { noteTags, recommend, similar, taste, diversify, interests } from '../src/engine.js'

function film(id, tags = [], extra = {}) {
  return { id, title: id, type: 'movie', score: 7, tags, ...extra }
}
const ids = (list) => list.map((x) => x.item.id)

const sparse = (id, ...genres) => film(id, [], { genres })

test('English is the default even for notes written in German', () => {
  assert.equal(language, 'en')
  assert.deepEqual(noteTags('Ich mag Zeitreisen und Musik, aber keine Gewalt.'), [
    'Time travel',
    'Soundtrack',
    '− Violence',
  ])
  assert.deepEqual(noteTags('Zeitreisen und suspense, but no violence.'), [
    'Time travel',
    'Suspense',
    '− Violence',
  ])
})

test('English notes distinguish praise, negation, contractions and lists', () => {
  assert.deepEqual(noteTags('I love the dark atmosphere and soundtrack, but not the violence.'), [
    'Atmosphere',
    'Soundtrack',
    '− Violence',
  ])
  assert.deepEqual(noteTags("I didn't like the action or gore. The soundtrack wasn't bad."), [
    '− Action',
    '− Violence',
    'Soundtrack',
  ])
  assert.deepEqual(noteTags('Dark humour and great characters, but the slow pacing annoyed me.'), [
    'Dark humor',
    'Characters',
    '− Slow pacing',
  ])
  assert.deepEqual(noteTags('The music and dialogue were awful. I loved the cinematography.'), [
    '− Soundtrack',
    '− Dialogue',
    'Cinematography',
  ])
  assert.deepEqual(noteTags('I can’t get enough of sci-fi. Not a fan of horror.'), ['Science fiction', '− Horror'])
  assert.deepEqual(noteTags('Not enough dialogue. Too many plot twists and too much violence.'), [
    'Dialogue',
    '− Plot twists',
    '− Violence',
  ])
  assert.deepEqual(noteTags('I love the acting and directing, but the movie was too long.'), [
    'Acting',
    'Direction',
    '− Long runtime',
  ])
  assert.deepEqual(noteTags('I love this film.'), [])
})

test('Switching languages relabels cached features without changing the model or the original title', (context) => {
  context.after(() => setLanguage('en'))
  const items = [
    film('Moon', ['Zeitreise'], { genres: ['Family'], directors: ['Kim West'] }),
    film('Orbit', ['Time travel']),
    film('Dark', ['Violence']),
    film('Home', [], { directors: ['Kim West'] }),
    film('Other'),
  ]
  const entries = { Moon: { rating: 10, note: 'I loved the time travel but hated the violence.' } }
  const english = recommend(items, entries)
  const [group] = interests(entries, items)
  const find = (list, id) => list.find((row) => row.item.id === id).reason
  assert.equal(group.label, 'Family')
  assert.equal(find(english, 'Orbit'), 'Time travel · From your note on “Moon”')
  assert.equal(find(english, 'Dark'), 'A weaker match · Violence')
  assert.equal(find(english, 'Home'), 'Also by Kim West (“Moon”)')
  assert.equal(find(english, 'Other'), 'Something outside your usual picks')
  assert.equal(similar(items[0], [items[1]])[0].reason, 'Time travel')
  assert.ok(taste(items, entries).includes('Time travel'))
  setLanguage('de')
  const german = recommend(items, entries)
  const signature = (list) =>
    list.map(({ item, score, sourceId, interestId }) => [item.id, score, sourceId, interestId])
  assert.deepEqual(signature(german), signature(english))
  assert.deepEqual(interests(entries, items), [{ ...group, label: 'Familie' }])
  assert.equal(find(german, 'Orbit'), 'Zeitreise aus deiner Notiz zu „Moon“')
  assert.equal(find(german, 'Dark'), 'Weniger passend für dich · Gewalt')
  assert.equal(find(german, 'Home'), 'Wie „Moon“ von Kim West')
  assert.equal(find(german, 'Other'), 'Eine Entdeckung abseits deiner Favoriten')
  assert.equal(similar(items[0], [items[1]])[0].reason, 'Zeitreise')
  assert.ok(taste(items, entries).includes('Zeitreise'))
  assert.deepEqual(noteTags(entries.Moon.note), ['Zeitreise', '− Gewalt'])
  setLanguage('en')
  assert.deepEqual(recommend(items, entries), english)
})

test('Sparse IMDb ratings keep family movies and action movies in separate interests', () => {
  const kids = sparse('tt0000001', 'Animation', 'Family', 'Adventure')
  const action = sparse('tt0000002', 'Action', 'Thriller', 'Adventure')
  const entries = { [kids.id]: { rating: 10 }, [action.id]: { rating: 10 } }
  const items = [
    kids,
    action,
    sparse('Crossover', 'Family', 'Action'),
    sparse('Cartoon', 'Animation', 'Family'),
    sparse('Chase', 'Action', 'Thriller'),
    sparse('Opera', 'Music'),
  ]
  const groups = interests(entries, items)
  assert.equal(groups.length, 2)
  assert.equal(new Set(groups.map((g) => g.label)).size, 2)
  assert.deepEqual(interests(entries, [action, kids]), groups)
  const result = recommend(items, entries)
  assert.deepEqual(ids(result), ['Cartoon', 'Chase', 'Crossover', 'Opera'])
  for (const [index, favorite] of [kids, action].entries()) {
    const group = groups.find((g) => g.ids.includes(favorite.id))
    assert.equal(result[index].interestId, group.id)
    assert.equal(result[index].sourceId, favorite.id)
    assert.deepEqual([...group.genres].sort(), [...favorite.genres].sort())
    assert.ok(result[index].score > result[2].score * 2)
  }
  assert.match(result[0].reason, /Animation.*Family/)
  assert.equal(result[3].interestId, null)
})

test('A highly rated crossover gets no extra credit for mixing two unrelated interests', () => {
  const entries = { A: { rating: 10 }, B: { rating: 10 } }
  const items = [
    sparse('A', 'Family'),
    sparse('B', 'Action'),
    { ...sparse('C', 'Action', 'Family'), score: 9.9 },
    sparse('D', 'Family'),
    sparse('E', 'Action'),
  ]
  const ranked = recommend(items, entries)
  assert.deepEqual(ids(ranked), ['D', 'E', 'C'])
  assert.notEqual(ranked[0].interestId, ranked[1].interestId)
})

test('Multiple favorites reinforce their shared traits regardless of input order', () => {
  const items = [
    sparse('A', 'Crime', 'Thriller', 'Mystery'),
    sparse('B', 'Crime', 'Thriller', 'Drama'),
    sparse('C', 'Thriller'),
    sparse('D', 'Mystery'),
    sparse('E', 'Crime', 'Thriller'),
    sparse('F', 'Comedy', 'Romance'),
  ]
  const entries = { A: { rating: 9 }, B: { rating: 9 }, F: { rating: 8 } }
  const groups = interests(entries, items)
  assert.equal(groups.length, 2)
  assert.deepEqual(groups[0].ids, ['A', 'B'])
  assert.deepEqual(groups[0].genres.slice(0, 2), ['Crime', 'Thriller'])
  const result = recommend(items, entries)
  assert.deepEqual(ids(result), ['E', 'C', 'D'])
  assert.ok(result[0].score > 2 * result[1].score)
  assert.ok(result.every((row) => row.interestId === groups[0].id))
})

test('Criticism counts against a topic without forming a positive interest', () => {
  const items = [
    sparse('A', 'Action', 'Crime'),
    sparse('B', 'Romance'),
    sparse('C', 'Action'),
    sparse('D', 'Crime'),
    sparse('E', 'Romance'),
  ]
  const entries = { A: { rating: 10, note: 'No action. I liked the investigation.' }, B: { rating: 2 } }
  const [group] = interests(entries, items)
  assert.deepEqual(group.ids, ['A'])
  assert.deepEqual(group.genres, ['Crime'])
  assert.deepEqual(interests({ B: entries.B }, items), [])
  const [top, ...rest] = recommend(items, entries)
  assert.equal(top.item.id, 'D')
  assert.equal(top.interestId, group.id)
  assert.ok(rest.every((row) => row.score < 0 && !row.interestId && !row.sourceId))
  assert.deepEqual(noteTags('Cartoons and kids movies'), ['Animation', 'Family'])
})

test('An equally relevant discovery outranks another sequel', () => {
  const items = ['North', 'North 2', 'South'].map((t) => sparse(t, 'Action', 'Thriller'))
  assert.deepEqual(ids(recommend(items, { North: { rating: 9 } })), ['South', 'North 2'])
})

test('New candidates, enriched metadata and edited notes invalidate stale results', () => {
  const entries = { A: { rating: 10, note: '' } }
  const favorite = sparse('A', 'Action', 'Crime')
  const initial = interests(entries, [favorite])
  const items = [favorite, sparse('B', 'Action'), sparse('C', 'Crime')]
  assert.equal(recommend(items, entries)[0].interestId, initial[0].id)
  entries.A.note = 'Not a fan of action'
  assert.deepEqual(ids(recommend(items, entries)), ['C', 'B'])
  assert.deepEqual(interests(entries, items)[0].genres, ['Crime'])
  items[0] = sparse('A', 'Action', 'Animation')
  assert.deepEqual(interests(entries, items)[0].genres, ['Animation'])
  delete entries.A
  assert.deepEqual(interests(entries, items), [])
  assert.equal(recommend(items, entries).length, 3)
})

test('Smaller interests beyond rank 60 still surface across a 24-title page', () => {
  const rows = Array.from({ length: 140 }, (_, i) => ({
    item: film('Title' + i),
    score: i < 80 ? 2 : 0.6,
    interestId: i < 80 ? 'action' : i < 110 ? 'kids' : 'crime',
  }))
  const original = structuredClone(rows)
  const mixed = diversify(rows, 24)
  assert.equal(mixed[0], rows[0])
  assert.equal(new Set(mixed.slice(0, 3).map((x) => x.interestId)).size, 3)
  for (const group of ['action', 'kids', 'crime']) {
    assert.ok(mixed.slice(0, 24).filter((x) => x.interestId === group).length >= 5)
  }
  assert.deepEqual(mixed.slice(0, 12), diversify(rows).slice(0, 12))
  assert.deepEqual(mixed, diversify(rows, 24))
  assert.deepEqual(rows, original)
  assert.deepEqual(ids(mixed).sort(), ids(rows).sort())
})

test('Diversity preserves the first result and every candidate', () => {
  const rows = ['North: Part 1', 'North: Part 2', 'South', 'West', 'East'].map((id, i) => ({
    item: film(id),
    score: 1 - i * 0.12,
  }))
  const mixed = ids(diversify(rows))
  assert.deepEqual(mixed.slice(0, 2), ['North: Part 1', 'South'])
  assert.deepEqual(mixed.sort(), ids(rows).sort())
  assert.equal(rows[1].score, 0.88)
})

test('Exclude seen, rated and hidden titles while keeping saved ones', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => film(id))
  const entries = { a: { seen: true }, b: { rating: 7 }, c: { hidden: true }, d: { saved: true } }
  assert.deepEqual(ids(recommend(items, entries)), ['d', 'e'])
  assert.deepEqual(taste(items, {}), [])
  assert.ok(recommend(items, {}).every((x) => x.sourceId === null && Number.isFinite(x.score)))
})

test('Rediscovery keeps separate interests and full evidence without self references', () => {
  const items = [
    sparse('Kids', 'Family', 'Animation'),
    sparse('Chase', 'Action', 'Thriller'),
    sparse('Puppets', 'Family', 'Animation'),
    sparse('Race', 'Action', 'Thriller'),
    film('Series', ['Time travel'], { type: 'series', score: 9 }),
    film('Hidden'),
    film('Secret'),
    film('Seen'),
  ]
  const entries = {
    Kids: { rating: 10, note: 'I loved the time travel.' },
    Chase: { rating: 9 },
    Race: { rating: 6 },
    Hidden: { rating: 8, hidden: true },
    Secret: { hidden: true },
    Seen: { seen: true },
  }
  const all = recommend(items, entries, 'any')
  const rated = recommend(items, entries, 'rated')
  const fresh = recommend(items, entries)
  assert.deepEqual(ids(rated).sort(), ['Chase', 'Kids', 'Race'])
  assert.deepEqual(ids(fresh).sort(), ['Puppets', 'Series'])
  assert.deepEqual(
    all.filter((x) => !entries[x.item.id]),
    fresh,
  )
  assert.deepEqual(
    all.filter((x) => entries[x.item.id]),
    rated,
  )
  const byId = Object.fromEntries(all.map((x) => [x.item.id, x]))
  assert.equal(byId.Series.sourceId, 'Kids')
  assert.equal(byId.Puppets.interestId, byId.Kids.interestId)
  assert.notEqual(byId.Kids.interestId, byId.Chase.interestId)
  for (const { item, sourceId, reason } of rated) {
    assert.notEqual(sourceId, item.id)
    assert.ok(!reason.includes(item.title))
    if (!sourceId) assert.equal(reason, '')
  }
  assert.deepEqual(recommend(items, {}, 'rated'), [])
  assert.deepEqual(recommend(items, {}, 'any'), recommend(items))
})

test('A rated title can cite another favorite even if its own evidence is stronger', () => {
  const items = [sparse('First', 'Drama'), sparse('Second', 'Drama')]
  const rows = recommend(items, { First: { rating: 10 }, Second: { rating: 8 } }, 'rated')
  assert.deepEqual(
    rows.map((x) => x.sourceId),
    ['Second', 'First'],
  )
})

test('One rating can shift a recommendation in either direction', () => {
  const favorite = film('Earth', ['Space'])
  const items = [favorite, film('Hotel', ['Satire'], { score: 8 }), film('Mars', ['Space'])]
  const entry = { rating: 10 }
  const top = recommend(items, { Earth: entry })[0]
  assert.equal(top.item.id, 'Mars')
  assert.equal(top.sourceId, favorite.id)
  assert.match(top.reason, /Space.*Earth/)
  entry.rating = 1
  const changed = recommend(items, { Earth: entry })
  assert.deepEqual(ids(changed), ['Hotel', 'Mars'])
  assert.equal(changed[1].sourceId, null)
  assert.match(changed[1].reason, /weaker.*Space/)
})

test('Explanations credit shared directors, cast and themes', () => {
  const director = { directors: ['Kim Sommer'] }
  const cast = { cast: ['Jana West'] }
  const items = [
    film('North', ['Time travel'], { ...director, ...cast }),
    film('South', ['Puzzles']),
    film('East', ['Puzzles', 'Time travel'], cast),
    film('West', [], director),
    film('Center', [], cast),
  ]
  const result = recommend(items, { North: { rating: 9 }, South: { rating: 9 } })
  assert.deepEqual(ids(result), ['East', 'West', 'Center'])
  assert.equal(result[0].sourceId, 'North')
  assert.match(result[1].reason, /Kim Sommer/)
  assert.match(result[2].reason, /Jana West/)
  assert.deepEqual(taste(items, { North: { rating: 10 } }), ['Time travel', 'Time'])
})

test('German notes distinguish praise, negation and criticism in the same sentence', (context) => {
  setLanguage('de')
  context.after(() => setLanguage('en'))
  assert.deepEqual(
    noteTags('Ich liebe die düstere Atmosphäre und die Musik, aber Action und Gore waren nervig.'),
    ['Atmosphäre', 'Soundtrack', '− Action', '− Gewalt'],
  )
  assert.deepEqual(noteTags('Schwarzer Humor und Figuren waren stark, das langsame Tempo hat mich genervt.'), [
    'Schwarzer Humor',
    'Figuren',
    '− Langsames Tempo',
  ])
  assert.deepEqual(noteTags('Rätsel und Plot-Twists mag ich nicht. Die Kamera war nicht schlecht.'), [
    '− Rätsel',
    '− Plot-Twist',
    'Bildgewalt',
  ])
  assert.deepEqual(noteTags('Kein Fan von Gewalt. Zeitreisen und Nervenkitzel gefallen mir!'), [
    '− Gewalt',
    'Zeitreise',
    'Spannung',
  ])
  assert.deepEqual(noteTags('Der Film war mir zu lang. Zu wenig Dialoge.'), ['− Lange Laufzeit', 'Dialoge'])
  assert.deepEqual(noteTags('Weltraum und keine Gewalt. Weder Action noch Humor.'), [
    'Weltraum',
    '− Gewalt',
    '− Action',
    '− Humor',
  ])
  assert.deepEqual(noteTags('Die Figuren blieben flach, die Dialoge hölzern.'), ['− Figuren', '− Dialoge'])
  assert.deepEqual(noteTags('Heute im Kino gesehen.'), [])
  assert.deepEqual(noteTags(), [])
})

test('A note changes only the mentioned features and can override an overall rating', () => {
  const items = [
    film('Base', ['Action', 'Space']),
    film('A', ['Action']),
    film('B', ['Space']),
    film('C', ['Dialogue']),
    film('D'),
  ]
  const entries = { Base: { rating: 10, note: 'Great dialogue but too much action!' } }
  const result = recommend(items, entries)
  assert.deepEqual(ids(result), ['C', 'B', 'D', 'A'])
  assert.match(result[0].reason, /Dialogue.*note/)
  assert.deepEqual(taste(items, entries), ['Dialogue', 'Space'])
  entries.Base.rating = 2
  const revised = recommend(items, entries)
  assert.equal(revised[0].item.id, 'C')
  assert.equal(revised[0].sourceId, null)
  assert.deepEqual(taste(items, entries), ['Dialogue'])
})

test('Genres, curated tags and descriptions match across formats', () => {
  const items = [
    film('A', [], { genres: ['Sci-Fi', 'Adventure'] }),
    film('B', [], { genres: ['Science Fiction'], description: 'A new time travel adventure.', type: 'series' }),
    film('C', ['Adventure']),
    film('D', ['Family']),
  ]
  const result = recommend(items, { A: { rating: 9, note: 'I loved the time loop.' } })
  assert.deepEqual(ids(result), ['B', 'C', 'D'])
  assert.match(result[0].reason, /Time travel/)
  assert.equal(result[0].sourceId, 'A')
})

test('Broad TV categories do not overshadow precise genre matches', () => {
  const exact = ['Sci-Fi', 'Adventure']
  const broad = ['Sci-Fi', 'Fantasy', 'Action', 'Adventure']
  const movies = [
    film('Favorite', [], { genres: exact }),
    film('Match', [], { genres: exact, score: 7.7 }),
    film('Show', [], { type: 'series', genres: broad, broad, score: 9.8 }),
  ]
  assert.deepEqual(ids(recommend(movies, { Favorite: { rating: 9 } })), ['Match', 'Show'])
  assert.deepEqual(ids(similar(movies[0], movies)), ['Match', 'Show'])
})

test('Similarity is symmetric and bounded and excludes the reference title', () => {
  const a = film('A', ['Family', 'Romance'])
  const b = film('B', ['Family'])
  const c = film('C')
  const d = film('D', a.tags)
  const result = similar(a, [a, b, c, d])
  assert.deepEqual(ids(result), ['D', 'B', 'C'])
  assert.equal(result[0].score, 1)
  assert.equal(result[1].score, similar(b, [a])[0].score)
  assert.equal(result[1].reason, 'Family')
  assert.equal(result[2].score, 0)
  assert.equal(similar(c, [film('E')])[0].score, 0)
})

test('Thousands of ratings affect the profile while it shows at most eight themes', () => {
  const rated = Array.from({ length: 4000 }, (_, i) =>
    film('film' + i, [i % 2 ? 'Action' : 'Satire', 'Theme ' + (i % 11)]),
  )
  const entries = Object.fromEntries(rated.map((x, i) => [x.id, { rating: i % 2 ? 5 : 10 }]))
  const items = [...rated, film('A', ['Action']), film('B', ['Satire']), film('C')]
  const result = recommend(items, entries)
  assert.deepEqual(ids(result), ['B', 'C', 'A'])
  assert.equal(entries[result[0].sourceId].rating, 10)
  const favorites = taste(items, entries)
  assert.equal(favorites.length, 8)
  assert.equal(favorites[0], 'Satire')
  assert.ok(!favorites.includes('Action'))
})
