import test from 'node:test'
import assert from 'node:assert/strict'
import { listFilter, restoreLists } from '../src/membership.js'

const movie = { id: 'tt1000001', type: 'movie' }
const series = { id: 'tt1000002', type: 'series' }
const both = restoreLists({ watchlist: 'include', custom: 'exclude', listId: 'ls2' })

function directory() {
  return {
    owner: 'viewer',
    lists: ['ls1', 'ls2'].map((id) => ({
      id,
      owner: 'viewer',
      kind: 'titles',
      accessible: true,
      name: 'Favorites',
    })),
    read(id) {
      return {
        id,
        owner: this.owner,
        complete: true,
        pages:
          id === 'watchlist'
            ? [[movie], [movie, series, { id: 'tt1000003', type: 'episode' }]]
            : id === 'ls2'
              ? [[movie]]
              : [[]],
      }
    },
  }
}

test('Two pages, duplicate entries and unrelated account lists stay separate', () => {
  const source = directory()
  const check = () => listFilter(source, 'viewer', both)
  assert.equal(check().allows(movie.id), false)
  assert.equal(check().allows(series.id), true)
  assert.deepEqual([...check().extras.values()], [movie, series])
  source.lists[1].name = 'Renamed'
  assert.equal(check().allows(movie.id), false)
  assert.equal(listFilter(source, 'other', both), null)
  source.lists[1].accessible = false
  assert.equal(check(), null)
  source.lists[1].accessible = true
  source.lists[1].kind = 'people'
  assert.equal(check(), null)
  source.lists.pop()
  assert.equal(check(), null)
})

test('Known empty membership differs from a partial response, challenge or account change', () => {
  const source = directory()
  const exclude = restoreLists({ watchlist: 'exclude' })
  const result = () => listFilter(source, 'viewer', exclude)
  const snapshot = { owner: 'viewer', id: 'watchlist', complete: true, pages: [[]] }
  source.read = () => snapshot
  assert.ok(result().allows(movie.id))
  snapshot.pages = [[movie]]
  assert.equal(result().allows(movie.id), false)
  for (const value of [
    null,
    { error: 'challenge' },
    { ...snapshot, complete: false },
    { ...snapshot, owner: 'other' },
    { ...snapshot, pages: [null] },
    { ...snapshot, id: 'ls1' },
  ]) {
    source.read = () => value
    assert.equal(result(), null)
  }
  assert.equal(listFilter(null, '', exclude), null)
  let reads = 0
  source.read = () => {
    reads++
    throw Error('Unexpected read')
  }
  assert.ok(listFilter(source, 'viewer', restoreLists()).allows(movie.id))
  assert.equal(reads, 0)
  assert.equal(result(), null)
  assert.deepEqual(restoreLists({ custom: false, watchlist: 'unknown', listId: 123 }), restoreLists())
})
