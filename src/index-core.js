import { t as tr, locale } from './i18n.js'
import { translate } from './catalog.js'
import { matchesYear } from './year-range.js'

// The index lives in a worker. One bit per IMDb genre, one column per field.
// Only the current section of the graph is ever expanded to title objects.
const genres = [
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
  'Film-Noir',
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
  'Drama',
  'Reality-TV',
  'Game-Show',
  'Talk-Show',
  'News',
  'Short',
  'Adult',
]
const genreBits = new Map(genres.map((g, i) => [g, 1 << i]))
const bits = (list) => list.reduce((mask, g) => mask | (genreBits.get(g) || 0), 0)
const series = new Set(['tvSeries', 'tvMiniSeries'])
const films = new Set(['movie', 'tvMovie', 'short', 'tvShort', 'tvSpecial', 'video'])
const size = 65536
const groupOf = (mask) => (mask ? 32 - Math.clz32(mask & -mask) : 0)
const titleID = (n) => 'tt' + String(n).padStart(7, '0')
function columns() {
  return {
    id: new Uint32Array(size),
    year: new Uint16Array(size),
    runtime: new Uint16Array(size),
    mask: new Uint32Array(size),
    votes: new Uint32Array(size),
    score: new Uint8Array(size),
    type: new Uint8Array(size),
    offset: new Uint32Array(size + 1),
    text: '',
  }
}

export function createIndex() {
  const chunks = [],
    ratings = []
  let count = 0,
    totalRatings = 0
  function rating(line) {
    if (!line.startsWith('tt')) return
    const [key, score, votes] = line.split('\t')
    const n = Number(key.slice(2))
    if (!Number.isInteger(n) || !n || n >= 1e9) return
    const block = (ratings[n >>> 16] ??= { score: new Uint8Array(size), votes: new Uint32Array(size) })
    block.score[n & 65535] = Math.round(10 * Number(score))
    block.votes[n & 65535] = Number(votes)
    totalRatings++
  }
  function title(line) {
    if (!line.startsWith('tt') || line.startsWith('tvEpisode\t', line.indexOf('\t') + 1)) return
    const [key, format, primary, original, adult, start, , duration, gs] = line.split('\t')
    const tv = series.has(format)
    if ((!tv && !films.has(format)) || !gs || !primary) return
    const n = Number(key.slice(2))
    if (!Number.isInteger(n) || !n || n >= 1e9) return
    const block = ratings[n >>> 16]
    const c = (chunks[count >>> 16] ??= columns()),
      i = count & 65535
    c.id[i] = n
    c.year[i] = Number(start) || 0
    c.runtime[i] = Math.min(65535, Number(duration) || 0)
    c.type[i] = (tv ? 1 : 0) | (adult === '1' ? 2 : 0)
    c.mask[i] = bits(gs.split(','))
    c.score[i] = block?.score[n & 65535] || 0
    c.votes[i] = block?.votes[n & 65535] || 0
    c.text += primary + (original && original !== '\\N' && original !== primary ? '\t' + original : '')
    c.offset[i + 1] = c.text.length
    count++
    if (i === size - 1) c.text.charCodeAt(0)
  }
  function finish() {
    ratings.length = 0
    if (!totalRatings || !count) throw Error('IMDb returned no readable titles.')
    return { chunks, count }
  }
  return { title, rating, finish }
}

const bitCount = (n) => {
  n -= (n >>> 1) & 0x55555555
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333)
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}
const digits = (n) => n.toLocaleString(locale)
const leafSize = 1200
const decades = (y) => (y ? Math.floor(y / 10) * 10 : 0)
function keep(list, id, score, limit) {
  const before = (other) => score > other.score || (score === other.score && id < other.id)
  if (list.length >= limit && !before(list.at(-1))) return
  let i = list.length
  while (i && before(list[i - 1])) i--
  list.splice(i, 0, { id, score })
  if (list.length > limit) list.pop()
}
export function catalogIndex({ chunks, count }) {
  const name = (n) => {
    const c = chunks[n >>> 16],
      i = n & 65535
    return c.text.slice(c.offset[i], c.offset[i + 1])
  }
  function item(n) {
    const c = chunks[n >>> 16],
      i = n & 65535
    return {
      id: titleID(c.id[i]),
      title: name(n).split('\t', 1)[0],
      type: c.type[i] & 1 ? 'series' : 'movie',
      year: c.year[i],
      runtime: c.runtime[i],
      score: c.score[i] / 10,
      genres: genres.filter((g, j) => c.mask[i] & (1 << j)),
      directors: [],
      cast: [],
      broad: [],
      description: '',
      poster: '',
      background: '',
    }
  }
  function find(text) {
    const term = text.trim().toLowerCase()
    const id = term.match(/(?:^|\/)tt(\d{7,10})(?:$|[/?#])/i)?.[1]
    if (!term) return []
    const hits = []
    for (let n = 0; n < count; n++) {
      const c = chunks[n >>> 16],
        i = n & 65535
      if (id) {
        if (c.id[i] === Number(id)) return [item(n)]
        continue
      }
      const str = name(n).toLowerCase()
      if (!str.includes(term)) continue
      const names = str.split('\t')
      const score =
        (names.includes(term) ? 30 : names.some((x) => x.startsWith(term)) ? 9 : 0) + Math.log1p(c.votes[i])
      keep(hits, n, score, 45)
    }
    return hits.map((x) => item(x.id))
  }

  // Each title belongs to one child only. The last fallback divides large
  // same-year (and undated) bins into consecutive, reachable ranges.
  let bounds, overview
  function section({ path = [], format = 'all', known = [], revision } = {}) {
    overview = null
    let min = Infinity,
      max = 0
    const favorite = new Set(known.map((x) => Number(x.slice(2))))
    const groups = new Map()
    const group = (key, label) => {
      if (!groups.has(key)) groups.set(key, { key, label, rows: [], best: [], years: new Map() })
      return groups.get(key)
    }
    const [genre, decade, year, range] = path
    let total = 0
    for (let n = 0; n < count; n++) {
      const c = chunks[n >>> 16],
        i = n & 65535
      const y = c.year[i]
      if (!bounds && y) {
        min = Math.min(min, y)
        max = Math.max(max, y)
      }
      if (format !== 'all' && (c.type[i] & 1) !== Number(format === 'series')) continue
      const g = groupOf(c.mask[i])
      if (genre != null && genre !== g) continue
      const d = decades(y)
      if ((decade != null && decade !== d) || (year != null && year !== y)) continue
      const r = Math.floor(total++ / leafSize)
      if (range != null && range !== r) continue
      const bucket =
        genre == null
          ? group(g, g ? translate(genres[g - 1]) : tr('No genre'))
          : decade == null
            ? group(d, d ? tr('{year}s', { year: d }) : tr('Unknown year'))
            : year == null
              ? group(y, y ? String(y) : tr('Unknown year'))
              : group(r, digits(r * leafSize + 1) + ' – ' + digits((r + 1) * leafSize))
      if (bucket.rows.length <= leafSize) bucket.rows.push(n)
      bucket.count = (bucket.count || 0) + 1
      const priority = Math.log1p(c.votes[i]) + (favorite.has(c.id[i]) ? 25 : 0) + c.score[i] / 100
      keep(bucket.best, n, priority, 36)
      // The top 36 of any union of years must be in the per-year top 36.
      if (!bucket.years.has(y)) bucket.years.set(y, { count: 0, best: [] })
      const bin = bucket.years.get(y)
      bin.count++
      keep(bin.best, n, priority, 36)
    }
    if (range != null) total = groups.get(range)?.count || 0
    const leaf = total <= leafSize
    const result = [],
      children = []
    const ordered = Array.from(groups.values()).sort((a, b) =>
      year != null ? a.key - b.key : genre == null ? b.count - a.count : b.key - a.key,
    )
    for (const g of ordered) {
      if (year != null) g.label = digits(g.key * leafSize + 1) + ' – ' + digits(g.key * leafSize + g.count)
      children.push({ key: g.key, label: g.label, count: g.count })
      const rows = leaf ? g.rows : g.best.map((x) => x.id)
      for (const row of rows) {
        const t = item(row)
        t.cluster =
          leaf && year != null
            ? translate(t.genres[1]) || (t.type === 'movie' ? tr('Movies') : tr('TV series'))
            : g.label
        result.push(t)
      }
    }
    bounds ??= { min: max ? min : null, max: max || null }
    if (!leaf) overview = { revision, ordered }
    return { total, leaf, children, items: result, bounds, revision }
  }

  // Keep the hierarchy and all original positions. Only return representatives
  // missing from the unfiltered sample. Leaves already contain every row.
  function filterSection({ revision, range }) {
    if (!overview || revision !== overview.revision) return null
    const extras = [],
      counts = []
    let total = 0
    for (const group of overview.ordered) {
      let count = 0
      const best = []
      for (const [year, bin] of group.years) {
        if (!matchesYear(year, range)) continue
        count += bin.count
        for (const { id, score } of bin.best) keep(best, id, score, 36)
      }
      const original = new Set(group.best.map((row) => row.id))
      for (const row of best) {
        if (!original.has(row.id)) extras.push({ ...item(row.id), cluster: group.label })
      }
      counts.push(count)
      total += count
    }
    return { total, counts, extras }
  }

  // Cheap first pass over the public catalogue. Independent top lists for
  // each taste and format, with a Bayesian prior for low vote counts.
  function candidates({ profiles, seen, now }) {
    const known = new Set(seen.map((id) => Number(id.slice(2))))
    const plans = profiles
      .map(({ genres, years }) => {
        const mask = bits(genres.slice(0, 4))
        return { mask, length: bitCount(mask), years, lists: [[], []] }
      })
      .filter((x) => x.length)
    if (!plans.length) return []
    const k = Math.max(9, Math.min(40, Math.floor(160 / plans.length)))
    for (let n = 0; n < count; n++) {
      const c = chunks[n >>> 16],
        i = n & 65535
      const mask = c.mask[i],
        votes = c.votes[i],
        year = c.year[i]
      if (!mask || votes < 80 || !year || year > now || c.type[i] & 2 || known.has(c.id[i])) continue
      const quality = (votes * (c.score[i] / 10 - 6.5)) / (votes + 1400)
      const length = bitCount(mask)
      for (const p of plans) {
        const overlap = bitCount(mask & p.mask)
        if (!overlap) continue
        let closeness = 0
        for (const y of p.years) closeness = Math.max(closeness, 1 / (1 + Math.abs(year - y) / 8))
        const relevance = (2 * overlap) / (length + p.length)
        keep(
          p.lists[c.type[i] & 1],
          n,
          3 * relevance + quality * 0.52 + closeness * 0.32 + Math.min(Math.log1p(votes), 12) * 0.024,
          k,
        )
      }
    }
    return Array.from(new Set(plans.flatMap((x) => x.lists.flat().map((v) => v.id))), item)
  }
  return { section, filterSection, find, candidates }
}

export async function readGzip(stream, visit) {
  let carry = ''
  const text = stream.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream())
  const reader = text.getReader()
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    const chunk = carry + value
    let p = 0,
      q
    while ((q = chunk.indexOf('\n', p)) !== -1) {
      visit(chunk.slice(p, chunk.charCodeAt(q - 1) === 13 ? q - 1 : q))
      p = q + 1
    }
    carry = chunk.slice(p)
  }
  if (carry) visit(carry)
}
