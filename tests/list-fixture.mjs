export function title(id, type = 'movie') {
  return {
    id,
    titleText: { text: 'Sample ' + type },
    titleType: { id: type, isSeries: type === 'tvSeries', isEpisode: type === 'tvEpisode' },
    releaseYear: { year: 2013 },
    ratingsSummary: { aggregateRating: 8.1 },
    genres: { genres: [{ text: 'Drama' }] },
    runtime: { seconds: 3600 },
  }
}
export function connection(nodes, { total = nodes.length, next = null, offset = 0 } = {}) {
  return {
    total,
    isPaginationDirty: false,
    pageInfo: { hasNextPage: next !== null, endCursor: next },
    edges: nodes.map((node, i) => ({ node, cursor: String(offset + i + 1) })),
  }
}
export function list(owner, id, watch = false) {
  return {
    id,
    author: { userId: owner },
    listClass: { id: watch ? 'WATCH_LIST' : 'LIST' },
    listType: { id: 'TITLES' },
    lastModifiedDate: '2026-03-01',
    name: { originalText: 'Same name' },
  }
}
export function listResponse(owner, query, { after, id }, mode = 'ok') {
  if (query.includes('OrbitDirectory')) {
    if (mode === 'deleted') return { lists: connection([list(owner, 'ls1')]) }
    const other = list(owner, 'ls2')
    if (mode === 'renamed') other.name.originalText = 'Renamed <test>'
    return {
      lists: after
        ? connection([other], { total: 2, offset: 1 })
        : connection([list(owner, 'ls1')], { total: 2, next: 'more' }),
    }
  }
  const first = { listItem: title('tt5000000') }
  const second = { listItem: title('tt5000001', 'tvSeries') }
  if (query.includes('OrbitWatchlist')) {
    const row = list(owner, 'ls3', true)
    row.items =
      mode === 'empty'
        ? connection([])
        : after
          ? connection([second], { total: mode === 'partial' ? 3 : 2, offset: 1 })
          : connection([first], { total: 2, next: 'more' })
    return { predefinedList: row }
  }
  if (query.includes('OrbitCustomList'))
    return { list: { ...list(owner, id), items: connection([id === 'ls2' ? first : second]) } }
  throw Error('Unexpected query')
}
