import { t as tr, locale, language } from './i18n.js'
const cinemeta = 'https://v3-cinemeta.strem.io'
const tmdb = () => 'https://tmdb.elfhosted.com/' + encodeURIComponent(JSON.stringify({ language: locale }))
const german = {
  Adventure: 'Abenteuer',
  Biography: 'Biografie',
  Comedy: 'Komödie',
  Crime: 'Krimi',
  Documentary: 'Dokumentarfilm',
  Family: 'Familie',
  History: 'Historie',
  Music: 'Musik',
  Romance: 'Liebesfilm',
  War: 'Kriegsfilm',
  'Sci-Fi': 'Science Fiction',
  Short: 'Kurzfilm',
  'Game-Show': 'Spielshow',
  'Talk-Show': 'Talkshow',
  'Reality-TV': 'Reality-TV',
  'Film-Noir': 'Film noir',
  News: 'Nachrichten',
  Adult: 'Erwachsene',
}
const english = Object.fromEntries(Object.entries(german).map(([k, v]) => [v, k]))
const combined = {
  'Sci-Fi & Fantasy': ['Sci-Fi', 'Fantasy'],
  'Action & Adventure': ['Action', 'Adventure'],
  'War & Politics': ['War', 'History'],
}
export const translate = (g) => (language === 'de' && g !== 'Sci-Fi' ? german[g] || g : g)
export const isId = (id) => typeof id === 'string' && /^tt\d{7,10}$/.test(id)
export function picture(id, kind) {
  return 'https://images.metahub.space/' + kind + '/medium/' + id + '/img'
}
function url(value) {
  return /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|w\d+)\/[\w-]+\.(jpg|webp|png)$/.test(value)
    ? value.replace('/original/', '/w1280/')
    : ''
}
function duration(value) {
  const [, h, m] = String(value).match(/^(\d+)h\s*(\d*)/) || []
  return h ? Number(h) * 60 + Number(m) : parseInt(value) || 0
}
const array = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [])
export function normalize(meta) {
  const links = Array.isArray(meta?.links) ? meta.links : []
  const imdb = links.find((l) => l.category === 'imdb')
  const id = meta?.imdb_id || imdb?.url?.match(/\/title\/(tt\d+)/)?.[1] || meta?.id
  if (!isId(id) || !['movie', 'series'].includes(meta.type) || !meta.name) return null
  const categories = array(meta.genre || meta.genres)
  const precise = categories.filter((g) => !combined[g]).map((g) => english[g] || g)
  const broad = categories.flatMap((g) => combined[g] || []).filter((g) => !precise.includes(g))
  return {
    id,
    type: meta.type,
    title: String(meta.name),
    year: parseInt(meta.year || meta.releaseInfo) || 0,
    score: Number(meta.imdbRating) || 0,
    runtime: duration(meta.runtime),
    genres: [...new Set([...precise, ...broad])],
    broad,
    directors: array(meta.director?.length ? meta.director : meta.writer).slice(0, 4),
    cast: array(meta.cast || links.filter((l) => l.category === 'Cast').map((l) => l.name)).slice(0, 6),
    poster: url(meta.poster),
    background: url(meta.background),
    description: String(meta.description || '').slice(0, 2200),
  }
}
async function request(path, signal, timeout = 11000) {
  const res = await fetch(path + '.json', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)].filter(Boolean)),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!res.ok) throw Error(tr('Catalog service returned HTTP {code}', { code: res.status }))
  return res.json()
}
export async function fetchTitle(id, type, signal) {
  if (!isId(id)) throw Error(tr('Invalid IMDb ID'))
  for (const source of [tmdb(), cinemeta]) {
    try {
      const data = await request(source + '/meta/' + type + '/' + id, signal)
      const item = normalize(data.meta)
      if (item?.id === id && item.type === type) return item
    } catch {
      signal?.throwIfAborted()
    }
  }
  throw Error(tr('Title not found.'))
}

export async function query(type, { search = '', genre = '', page = 0, mode = 'top', year = 0 } = {}, signal) {
  const term = encodeURIComponent(search)
  const localGenre = language === 'de' ? german[genre] || genre : genre === 'Sci-Fi' ? 'Science Fiction' : genre
  const category =
    type === 'series'
      ? {
          'Sci-Fi': 'Sci-Fi & Fantasy',
          Fantasy: 'Sci-Fi & Fantasy',
          Action: 'Action & Adventure',
          Adventure: 'Action & Adventure',
        }[genre] || localGenre
      : localGenre
  const filter = (g, n) =>
    [g ? 'genre=' + encodeURIComponent(g) : '', page ? 'skip=' + page * n : ''].filter(Boolean).join('&')
  const suffix = (s) => (s ? '/' + s : '')
  const remote = search
    ? 'tmdb.search/search=' + term
    : 'tmdb.' + (year ? 'year' : mode) + suffix(filter(year || category, 20))
  const alt = search ? 'top/search=' + term : (year ? 'year' : 'top') + suffix(filter(year || genre, 50))
  const sources = [
    [tmdb(), remote],
    [cinemeta, alt],
  ]
  if (search) {
    // A translated or regional title may be indexed by only one provider.
    const parts = await Promise.allSettled(
      sources.map(async ([source, part]) => {
        const { metas } = await request(source + '/catalog/' + type + '/' + part, signal, 8500)
        return metas.map(normalize).filter(Boolean)
      }),
    )
    signal?.throwIfAborted()
    if (parts.every((p) => p.status === 'rejected')) throw Error(tr('Search unavailable.'))
    const results = new Map()
    for (const { value } of parts) for (const t of value || []) if (!results.has(t.id)) results.set(t.id, t)
    return [...results.values()]
  }
  let reached = false
  for (const [source, part] of sources) {
    try {
      const response = await request(source + '/catalog/' + type + '/' + part, signal)
      if (!Array.isArray(response.metas)) continue
      reached = true
      const items = response.metas.map(normalize).filter(Boolean)
      if (items.length) return items
    } catch {
      signal?.throwIfAborted()
    }
  }
  if (reached) return []
  throw Error(tr('The catalog is currently unavailable.'))
}

export function unique(items) {
  return Array.from(new Map(items.map((item) => [item.id, item])).values())
}
export async function searchTitles(text, signal) {
  const id = text.match(/(?:^|\/)(tt\d{7,10})(?:$|[/?#])/i)?.[1]?.toLowerCase()
  if (id) {
    const hit = await Promise.any(['movie', 'series'].map((type) => fetchTitle(id, type, signal))).catch(() => {
      throw Error(tr('No data found for this IMDb ID.'))
    })
    return [hit]
  }
  const results = await Promise.allSettled(
    ['movie', 'series'].map((type) => query(type, { search: text }, signal)),
  )
  signal?.throwIfAborted()
  const valid = results.filter((r) => r.status === 'fulfilled')
  if (!valid.length) throw Error(tr('Search is currently unavailable.'))
  const [a = [], b = []] = valid.map((r) => [r.value].flat())
  return unique(
    Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]])
      .flat()
      .filter(Boolean),
  )
}
