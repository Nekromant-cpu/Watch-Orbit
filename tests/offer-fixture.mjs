// Bundled only into a disposable copy of the Chromium test extension.
// Deliberately omit one service in CH to exercise a change of region.
export { accountErrors, accountURL } from '../src/imdb.js'

// Only the extra restart test uses this empty synthetic profile. The main
// Chromium and Firefox tests use the extension's real account reader.
export async function loadAccount() {
  return { user: 'ur12345678', total: 0, ratings: [] }
}

export async function listSource(api, owner) {
  const outside = {
    id: 'tt5000000',
    title: 'Outside',
    type: 'series',
    year: 1990,
    genres: ['Comedy'],
    score: 7.8,
    runtime: 45,
    description: '',
    cast: [],
    directors: [],
  }
  const other = { ...outside, id: 'tt2000001', title: 'Other' }
  return {
    owner,
    lists: ['ls1', 'ls2'].map((id) => ({ owner, kind: 'titles', id, name: 'Duplicate', accessible: true })),
    read(id) {
      const pages = id === 'watchlist' ? [[other], [outside]] : id === 'ls2' ? [[other]] : [[outside]]
      return { id, owner, complete: true, pages }
    },
  }
}

export function offerSource() {
  const checkedAt = Date.now()
  return {
    providers: [
      { id: 'one', name: 'Netflix', regions: ['de', 'at', 'ch'] },
      { id: 'two', name: 'Disney+', regions: ['de', 'at'] },
    ],
    lookup(id, type, region) {
      const n = Number(id.slice(-2))
      return {
        id,
        type,
        region,
        complete: true,
        checkedAt,
        expiresAt: checkedAt + 60000,
        offers: [
          { kind: 'rent', provider: 'one' },
          {
            kind: 'subscription',
            provider: n % 3 === 0 ? 'one' : n % 3 === 1 ? 'two' : 'other',
            plan: 'standard',
            allSeasons: true,
          },
        ],
      }
    },
  }
}
