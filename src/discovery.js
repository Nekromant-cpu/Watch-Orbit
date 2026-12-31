import { translate } from './catalog.js'
import { t as tr } from './i18n.js'

export const genres = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller',
  'War',
  'Western',
]

// Cover each taste before asking for the next genre in a large taste group.
// Deduplicate identical provider calls and rotate the lesser-known pages.
export function planQueries(groups, get, round = 0, day = Math.floor(Date.now() / 86400000)) {
  const plans = groups.map((group) => {
    const seed = group.ids.map(get).filter(Boolean)
    const preferred = seed.filter((t) => t.type === 'series').length > seed.length / 2 ? 'series' : 'movie'
    const opposite = preferred === 'movie' ? 'series' : 'movie'
    const [genre, next] = group.genres.filter((g) => genres.includes(g))
    const year = seed.find((t) => t.year)?.year
    const deeper = 1 + ((day + group.ids[0].length + round) % 7)
    return [
      genre && [preferred, { genre, page: round }],
      genre && [opposite, { genre, page: round }],
      next && [preferred, { genre: next, page: round }],
      genre && [preferred, { genre, page: deeper }],
      year && [preferred, { year, page: round }],
    ]
  })
  const requests = new Map()
  for (let i = 0; i < 5; i++)
    for (const plan of plans) {
      const pair = plan[i]
      if (pair) requests.set(JSON.stringify(pair), pair)
    }
  return [...requests.values()].slice(0, Math.max(14, Math.min(36, groups.length * 2)))
}

export function profileQueries(groups, get) {
  return groups.map((g) => ({
    genres: g.genres,
    years: [...new Set(g.ids.map((id) => get(id)?.year).filter(Boolean))].slice(0, 5),
  }))
}

export async function runQueue(jobs, valid, concurrency = 4) {
  const next = jobs.values()
  async function run() {
    while (valid()) {
      const job = next.next().value
      if (!job) return
      try {
        await job()
      } catch {
        /* One unreachable shelf must not hide the rest. */
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, run))
}

const specific = [
  'Animation',
  'Horror',
  'Sci-Fi',
  'Fantasy',
  'Family',
  'Western',
  'War',
  'Musical',
  'Sport',
  'Mystery',
  'Crime',
  'Action',
  'Adventure',
  'Thriller',
  'Romance',
  'History',
  'Biography',
  'Music',
  'Documentary',
  'Comedy',
]
export function graphNodes(titles, entries, ranked, groups) {
  const labels = new Map(groups.map((g) => [g.id, g.label]))
  const favorites = new Map(groups.flatMap((g) => g.ids.map((id) => [id, g.label])))
  const scores = new Map(ranked.map((x) => [x.item.id, x]))
  const personal = Object.keys(entries).length > 0
  const best = Math.max(0.01, ranked[0]?.score || 0)
  return titles.map((t) => {
    const x = scores.get(t.id)
    const rating = entries[t.id]?.rating
    const cluster =
      t.cluster ||
      favorites.get(t.id) ||
      labels.get(x?.interestId) ||
      translate(specific.find((g) => t.genres.includes(g)) || t.genres[0]) ||
      (t.type === 'movie' ? tr('Movies') : tr('TV series'))
    const match =
      personal && x ? Math.min(100, Math.round((100 * Math.max(0, x.score)) / best)) : Math.round(t.score * 8)
    return { ...t, rating, match, cluster, sourceId: x?.sourceId }
  })
}
