import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalize, searchTitles, query } from '../src/catalog.js'
import { justWatch, imdb, esc } from '../src/views.js'

const movie = {
  name: 'Schön & Gut',
  genre: ['Abenteuer', 'Science Fiction'],
  links: [
    { category: 'imdb', url: 'https://imdb.com/title/tt9999999' },
    { category: 'Cast', name: 'A' },
  ],
  poster: 'https://image.tmdb.org/t/p/w342/test.jpg',
  background: 'https://example.net/tracker',
  type: 'movie',
  runtime: '2h5min',
  year: '1999',
}
test('Deutsche Genres, Laufzeit, Bildherkunft, IMDb und JustWatch', () => {
  const t = normalize(movie)
  assert.equal(t.id, 'tt9999999')
  assert.deepEqual(t.genres, ['Adventure', 'Sci-Fi'])
  assert.deepEqual(t.cast, ['A'])
  assert.equal(t.runtime, 125)
  assert.equal(t.poster, movie.poster)
  assert.equal(t.background, '')
  assert.equal(imdb(t), 'https://www.imdb.com/title/tt9999999/')
  assert.equal(justWatch(t, 'at'), 'https://www.justwatch.com/at/Suche?q=Sch%C3%B6n%20%26%20Gut')
  assert.equal(esc('<img onerror="1">'), '&lt;img onerror=&quot;1&quot;&gt;')
  assert.equal(normalize({ ...movie, links: [], id: 'tt12/invalid' }), null)
})
test('Live-Suche löst IMDb-Links und vereinheitlicht doppelte Treffer', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url)
    assert.equal(options.credentials, 'omit')
    return Response.json({ meta: movie, metas: [movie, movie] })
  })
  assert.equal((await searchTitles('https://www.imdb.com/title/tt9999999/?ref=abc')).length, 1)
  assert.equal((await searchTitles('Schön & Gut')).length, 1)
  assert.ok(urls.some((url) => url.includes('/meta/movie/tt9999999.json')))
  assert.ok(urls.some((url) => url.includes('Sch%C3%B6n%20%26%20Gut')))
})
test('Katalog wechselt bei Ausfall zu Cinemeta', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('elfhosted')) throw Error('timeout')
    return Response.json({
      metas: [{ type: 'series', name: 'Serie', id: 'tt1234567', genre: ['History'], runtime: '46 min' }],
    })
  })
  const items = await query('series', { genre: 'History' })
  assert.equal(items[0].runtime, 46)
})
