import { t } from './i18n.js'
import german from './de-engine.js'

// Use the same feature keys in both languages. Only presentation changes when
// the language switches, including for previously cached titles and notes.
const fold = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[-‑–]/g, ' ')
    .replace(/[’‘]/g, "'")

const genres = {
  Comedy: 'Humor',
  'Game-Show': 'Game show',
  'Talk-Show': 'Talk show',
  'Sci-Fi': 'Science fiction',
  'Science Fiction': 'Science fiction',
  Short: 'Short film',
}

// Both languages are recognised together so a user can mix them in one note.
// Match stems for inflections and put compounds before their components.
const vocabulary = [
  ['Dark humor', /(?:dark|black|schwarz\w*) (?:humou?r|comedy)/],
  ['Absurd humor', /absurd\w* humou?r/],
  ['Humor', /humou?r|comed(?:y|ies|ic)|funny|jokes?|hilarious|witty|komodi|witz|lustig|lachen|komik/],
  ['Time travel', /time (?:travel|loop|paradox)|zeitreis|zeitschleif|zeitparadox/],
  [
    'Space',
    /outer space|space\b|spaceship|universe\b|cosmos|astronaut|galax|weltraum|weltall|universum|kosmos|raumschiff/,
  ],
  ['Science fiction', /sci ?fi|science fiction/],
  ['Aliens', /alien|extraterrestrial|ausserirdisch/],
  ['Parallel worlds', /parallel (?:world|universe)|parallelwelt|parallelunivers|multivers/],
  ['Artificial intelligence', /artificial intelligence|ai\b|robot|kunstlich\w* intelligenz|ki\b/],
  ['Dystopia', /dystop/],
  ['Post-apocalyptic stories', /endzeit|apokaly|apocalyp/],
  ['Supernatural', /ubernaturlich|supernatural/],
  [
    'Cinematography',
    /cinematograph|visuals?\b|camera|gorgeous shots|bildgewalt|bildsprache|bilder\b|kamera|visuell|optik/,
  ],
  ['Atmosphere', /atmosph|mood|stimmung|duster|duester/],
  ['Soundtrack', /soundtrack|film score|score\b|music\b|filmmusik|musik\b/],
  ['Plot twists', /(?:plot ?)?twists?\b|surprising ending|wendung|uberrasch|unvorhersehbar/],
  ['Puzzles', /puzzle|riddle|mind (?:bending|games?)|mindfuck|ratsel|raetsel|knifflig|knobel/],
  ['Suspense', /suspense|tension|tense\b|thrilling|gripping|spannend|spannung|nervenkitzel|fesselnd|packend/],
  ['Dialogue', /dialog|banter|gesprach|wortwitz/],
  ['Characters', /character|protagonist|figur|charakter/],
  ['Acting', /acting|actors?\b|cast\b|performances?\b|schauspiel|darsteller|besetzung/],
  ['Direction', /direct(?:ion|or|ing)\b|regie\b|inszenierung/],
  ['Long runtime', /too long\b|overlong|long runtime|uberlang|zu lang\b|laufzeit/],
  ['Slow pacing', /slow(?:ly)? (?:burn|pac|story|plot)|too slow|dragged|langsam|langatmig|gemachlich/],
  ['Pacing', /pac(?:e|ing)\b|erzahltempo/],
  ['Violence', /violen(?:ce|t)|brutal|bloody|gore|gewalt|blutig/],
  ['Action', /action|fight scenes?|shootouts?|explosion|kampfsequenz|ballerei|schiesserei/],
  ['Adventure', /abenteuer|adventure/],
  ['Fantasy', /fantasy|fantasie/],
  [
    'Romance',
    /romanti|romance|love stor|in love\b|true love|^love$|liebes|verlieb|(?:die|der|grosse|wahre) liebe\b|^liebe$/,
  ],
  ['Friendship', /friends?\b|friendship|freundschaft|freunde\b/],
  ['Family', /family|familie|kids'? (?:film|movie)|kinderfilm|kinderserie|kinderkino/],
  ['Animation', /animat(?:ion|ed)|cartoon|zeichentrick|trickfilm/],
  ['Siblings', /sibling|brothers?\b|sisters?\b|geschwister|bruder|schwester/],
  ['Hope', /hope\b|hopeful|optimis|hoffnung/],
  ['Melancholy', /melanchol|sadness|schwermut|traurig/],
  ['Social commentary', /social (?:crit|commentary)|gesellschaft|sozialkrit/],
  ['Psychology', /psycholog|psyche/],
  ['Identity', /identitat|identity/],
  ['Memories', /memory|memories|erinnerung/],
  ['Dreams', /dream|traum\b|traume\b/],
  ['Investigations', /investigat|detective|ermitt|detektiv/],
  ['Crime', /crime\b|krimi|kriminal/],
  ['Heist', /heist|robbery|raub|uberfall/],
  ['Espionage', /spy\b|spies\b|espionage|spion|geheimdienst/],
  ['Survival', /surviv|uberleben/],
  ['Horror', /horror|jump ?scare|grusel/],
  ['War', /world war|warfare|war (?:movie|film|stor)|^war$|krieg/],
  ['History', /historisch|historical|history\b/],
  ['Satire', /satir/],
  ['Politics', /politi/],
  ['Science', /science\b(?! fiction)|scientist|wissenschaft/],
  ['Coming of age', /coming of age|erwachsenwerden/],
  ['Documentary', /doku|documentar/],
  ['Superheroes', /superheld|superhero/],
  ['Martial arts', /martial arts|kampfsport/],
  ['Haunted houses', /haunted house|spukhaus/],
  ['Road trips', /road ?trip/],
  ...(
    'Drama Thriller Mystery Magic Intrigue Nostalgia Sports School Revenge Freedom Corruption Loss Nature ' +
    'Loneliness Western Berlin Anime Trauma Philosophy Parody Teamwork Secrets Japan Childhood Morality ' +
    'Isolation Rivalry Vampires Emancipation'
  )
    .split(' ')
    .map((key) => {
      const words = [key, german[key]].filter(Boolean).map(fold)
      return [key, new RegExp('(?:' + words.join('|') + ')s?\\b')]
    }),
].map(([key, pattern]) => [key, new RegExp('\\b(?:' + pattern.source + ')')])

// Preserve existing German catalogue tags while supporting English tag names.
const tagKeys = new Map()
for (const key of [...vocabulary.map(([key]) => key), 'Time', 'Multiverse', 'Time loop']) {
  tagKeys.set(fold(key), key)
  if (german[key]) tagKeys.set(fold(german[key]), key)
}
tagKeys.set('plot twist', 'Plot twists')
const tagKey = (tag) => tagKeys.get(fold(tag)) || genres[tag] || tag

function motifs(text) {
  const found = new Map()
  for (const [key, pattern] of vocabulary) {
    const index = text.search(pattern)
    if (index >= 0) found.set(key, index)
  }
  if (found.has('Dark humor') || found.has('Absurd humor')) found.delete('Humor')
  if (found.has('Slow pacing')) found.delete('Pacing')
  return [...found.keys()].sort((a, b) => found.get(a) - found.get(b))
}

function sentiment(text) {
  const clause = text.replace(
    /\b(?:not (?:only|bad|boring|annoying|terrible|enough)|too little|can not get enough of|do not mind|did not mind|nicht (?:nur|schlecht\w*|langweilig|nervig)|zu wenig)\b/g,
    'good',
  )
  if (
    /\b(?:not|no|never|neither|without|less|avoid|hated?|dislik\w*|sick of|tired of|could do without)\b/.test(
      clause,
    ) ||
    /\b(?:too|overly|excessively) (?:much|many|long|slow|fast|loud|dark|violent|bloody|brutal|silly|cheesy|predictable|confusing)\b/.test(
      clause,
    ) ||
    /\b(?:bad|weak|flat|wooden|awful|terrible|boring|tedious|dull|excessive|annoying|annoyed|predictable|disappoint\w*|dragged|overlong|unnecessary)\b/.test(
      clause,
    ) ||
    /\b(?:nicht|nichts|kein\w*|ohne|weniger|wenig fur|weder|nie)\b/.test(clause) ||
    /\bzu (?:viel|lang|brutal|duster|blutig|traurig|schnell|albern|kitschig|heftig|laut|hektisch|dunkel|kompliziert|verwirrend)/.test(
      clause,
    ) ||
    /\b(?:hass|nerv(?!enkitzel)|genervt|schlecht|stort|storen|gestort|langweilig|langatmig|schwach|enttausch|unnotig|uberflussig|ode\b|furchtbar|ubertrieb|doof|kitschig|missfiel|missfall|vorhersehbar|miserabel|holzern|flach|platt)/.test(
      clause,
    )
  )
    return -1
  if (
    /\b(?:lov\w*|liked?|enjoy\w*|great|good|more|excellent|wonderful|beautiful|amazing|brilliant|fantastic|stunning|perfect|best)\b/.test(
      clause,
    ) ||
    /\b(?:lieb|mag\b|mocht|gefiel|gefall|toll|gut|grossartig|stark|fantastisch|mehr|super|genial|perfekt|begeistert|schon\b|klasse)/.test(
      clause,
    )
  )
    return 1
  return 0
}

function noteSignals(text) {
  const signals = new Map()
  const clauses = fold(text)
    .replace(/\b(?:can't|cannot)\b/g, 'can not')
    .replace(/n't\b/g, ' not')
    .replace(/\b(?:instead of|rather than|statt)\b/g, 'but no')
    .replace(
      /(?:,|&|\b(?:and|und)\b)\s*(?=(?:no|not|without|less|too much|kein\w*|nicht|ohne|weniger|zu viel)\b)/g,
      '.',
    )
    .split(/[.!?;:\n]|\b(?:but|however|though|although|yet|whereas|aber|doch|jedoch|sondern|dafur|obwohl)\b/)
  for (const clause of clauses) {
    // Let a trailing judgement apply to a list, e.g. "The music and dialogue were awful".
    const parts = clause
      .split(/,|&|\b(?:and|or|und|oder)\b/)
      .map((s) => s.trim())
      .filter(Boolean)
    const signs = parts.map(sentiment)
    const first = signs.find(Boolean) || 1
    let previous = 0
    parts.forEach((part, i) => {
      if (signs[i]) previous = signs[i]
      for (const key of motifs(part)) signals.set(key, previous || first)
    })
  }
  return signals
}

export function noteTags(text = '') {
  return Array.from(noteSignals(text), ([key, sign]) => (sign < 0 ? '− ' : '') + t(key))
}

// Catalogue objects are immutable. Never cache ratings or notes on them.
const vectors = new WeakMap()
function features(item) {
  if (vectors.has(item)) return vectors.get(item)
  const weights = new Map()
  const add = (key, weight) => weights.set(key, Math.max(weights.get(key) || 0, weight))
  // A combined TV category is weaker evidence than two distinct genre tags.
  for (const genre of item.genres || []) {
    const weight = item.broad?.includes(genre) ? 0.36 : genre === 'Drama' ? 0.6 : 0.85
    add(genres[genre] || genre, weight)
  }
  for (const tag of item.tags || []) add(tagKey(tag), 1.15)
  if (!item.tags?.length && item.description) {
    for (const label of motifs(fold(item.description))) add(label, 0.6)
  }
  if (item.type === 'movie' && item.runtime >= 150) add('Long runtime', 0.55)
  if (weights.has('Dark humor') || weights.has('Absurd humor')) add('Humor', 0.55)
  if (weights.has('Time loop')) add('Time travel', 0.7)
  if (weights.has('Multiverse')) add('Parallel worlds', 0.7)
  if (weights.has('Time travel')) add('Time', 0.55)
  for (const name of item.directors || []) add('#' + name, 1.55)
  for (const name of (item.cast || []).slice(0, 6)) add('@' + name, 0.85)
  const length = Math.sqrt(Array.from(weights.values()).reduce((sum, w) => sum + w * w, 0))
  const vector = { weights, length }
  vectors.set(item, vector)
  return vector
}

const person = (key) => key[0] === '@' || key[0] === '#'
function label(key) {
  if (key[0] === '@') return t('With {name}', { name: key.slice(1) })
  if (key[0] === '#') return t('Also by {name}', { name: key.slice(1) })
  return t(key)
}
const descending = (a, b) => b.score - a.score

// Make each rating a sparse set of signed observations. Never add a genre
// back as positive evidence when the user explicitly disliked that aspect.
function ratedRows(entries, titles) {
  const rows = []
  for (const item of titles) {
    const entry = entries[item.id]
    if (!entry?.rating && !entry?.note) continue
    const rating = entry.rating ? (entry.rating - 6) / (entry.rating > 6 ? 4 : 5) : 0
    const notes = entry.note ? noteSignals(entry.note) : new Map()
    const { weights } = features(item)
    const evidence = []
    for (const [key, weight] of weights) {
      const role = key[0] === '@' ? 'Acting' : key[0] === '#' ? 'Direction' : key
      const opinion = notes.get(role)
      if (opinion || rating) evidence.push({ key, value: opinion || rating * weight, explicit: !!opinion })
    }
    for (const [key, sign] of notes) {
      if (!weights.has(key) && key !== 'Acting' && key !== 'Direction') {
        evidence.push({ key, value: sign, explicit: true })
      }
    }
    rows.push({ item, rating, evidence, group: null })
  }
  return rows
}

const genreKey = (genre) => genres[genre] || genre
const genreWeight = { Drama: 0.55, Adventure: 0.65, Comedy: 0.75, Animation: 1.1, Family: 1.15 }

// Shape clusters mostly by genres: IMDb supplies these even when a title
// has no description, cast or tags. Additional detail must not drown them out.
function axes(row) {
  const dimensions = new Map()
  const labels = new Map((row.item.genres || []).map((g) => [genreKey(g), g]))
  const bands = new Map()
  let squared = 0
  for (const { key, value, explicit } of row.evidence) {
    if (value <= 0 || key === 'Long runtime') continue
    const genre = labels.get(key)
    let weight
    if (genre) {
      weight = row.item.broad?.includes(genre) ? 0.4 : genreWeight[genre] || 1
      if (explicit) weight *= 1.5
      bands.set(genre === 'Science Fiction' ? 'Sci-Fi' : genre, weight)
    } else if (explicit) weight = 1.1
    else if (!labels.size) weight = features(row.item).weights.get(key)
    else if (!person(key) && row.item.tags?.some((tag) => tagKey(tag) === key)) weight = 0.42
    else continue
    dimensions.set(key, weight)
    squared += weight * weight
  }
  return { dimensions, bands, length: Math.sqrt(squared) }
}

function partition(rows) {
  // Seed with strong, specific examples first, independent of catalogue order.
  const positive = rows
    .filter((r) => r.rating > 0)
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        (b.item.genres?.length || 0) - (a.item.genres?.length || 0) ||
        a.item.id.localeCompare(b.item.id),
    )
  const groups = []
  const index = new Map()
  for (const row of positive) {
    const { dimensions, bands, length } = axes(row)
    if (!length) continue
    // Compare against centroids sharing an axis, never all pairs of movies.
    const dots = new Map()
    for (const [key, weight] of dimensions) {
      for (const group of index.get(key) || []) {
        dots.set(group, (dots.get(group) || 0) + group.center.get(key) * weight)
      }
    }
    let chosen,
      best = 0.4
    for (const [group, dot] of dots) {
      const affinity = dot / (length * Math.sqrt(group.squared))
      if (affinity > best) {
        chosen = group
        best = affinity
      }
    }
    if (!chosen) {
      chosen = { id: 'i-' + row.item.id, ids: [], center: new Map(), squared: 0, bands: new Map(), score: 0 }
      groups.push(chosen)
    }
    row.group = chosen
    chosen.ids.push(row.item.id)
    chosen.score += row.rating
    for (const [genre, weight] of bands) {
      chosen.bands.set(genre, (chosen.bands.get(genre) || 0) + weight * row.rating)
    }
    for (const [key, weight] of dimensions) {
      const previous = chosen.center.get(key) || 0
      const updated = previous + (weight * row.rating) / length
      chosen.center.set(key, updated)
      chosen.squared += updated * updated - previous * previous
      if (!index.has(key)) index.set(key, new Set())
      index.get(key).add(chosen)
    }
  }
  return groups.sort(descending)
}

const orderedKeys = (map) => [...map.keys()].sort((a, b) => map.get(b) - map.get(a) || a.localeCompare(b))
export function interests(entries = {}, titles = []) {
  const { groups } = profile(titles, entries)
  const used = new Set()
  return groups.map(({ id, ids, bands, center }) => {
    const genres = orderedKeys(bands)
    const topics = genres.length
      ? genres.map((g) => (g === 'Sci-Fi' ? g : label(genreKey(g))))
      : orderedKeys(center).map(label)
    const base = topics.slice(0, 2).join(' & ').slice(0, 32).trimEnd()
    let name = base,
      n = 2
    while (used.has(name)) name = base + ' ' + n++
    used.add(name)
    return { id, label: name, ids: [...ids], genres }
  })
}

// The UI requests labels, ranking and profile chips separately and may load
// additional candidates. Reuse training only while every observation matches.
const profiles = new WeakMap()
function profile(titles, entries) {
  const rated = titles.filter((t) => entries[t.id]?.rating || entries[t.id]?.note)
  const previous = profiles.get(entries)
  if (
    previous?.inputs.length === rated.length &&
    rated.every((t, i) => {
      const old = previous.inputs[i]
      return t === old.item && entries[t.id].rating === old.rating && entries[t.id].note === old.note
    })
  )
    return previous
  const inputs = rated.map((item) => ({ item, rating: entries[item.id].rating, note: entries[item.id].note }))
  const rows = ratedRows(entries, rated)
  const groups = partition(rows)
  const stats = new Map()
  for (const { item, rating, group, evidence } of rows) {
    for (const { key, value, explicit } of evidence) {
      if (!stats.has(key)) stats.set(key, { sum: 0, n: 0, notes: 0, count: 0, penalty: 0, groups: new Map() })
      const stat = stats.get(key)
      if (explicit) {
        stat.notes += value
        stat.count++
      } else {
        stat.sum += value
        stat.n++
      }
      if (value < 0) continue
      // Only positive evidence forms an interest. Praise inside a low rating
      // still contributes as a note but never names that title as a favourite.
      if (!stat.groups.has(group)) stat.groups.set(group, { sum: 0, n: 0, count: 0, sources: [] })
      const local = stat.groups.get(group)
      if (explicit) local.count++
      else {
        local.sum += value
        local.n++
      }
      if (rating <= 0) continue
      const score = rating + (explicit ? 1 : 0)
      const sources = local.sources
      if (sources.length === 8 && score <= sources[7].score) continue
      sources.push({ item, score, explicit })
      sources.sort(descending)
      if (sources.length > 8) sources.pop()
    }
  }
  for (const stat of stats.values()) {
    // All negative observations matter, but positive votes in unrelated
    // clusters never accumulate into a single recommendation.
    let positive = 0,
      positiveNotes = 0,
      positiveSum = 0
    for (const local of stat.groups.values()) {
      positive += local.n
      positiveNotes += local.count
      positiveSum += local.sum
    }
    const reliability = (positive + 1.6) / (stat.n + 1.6)
    for (const [group, local] of stat.groups) {
      // A trait shared by two of two favourites is much more characteristic
      // than one seen on just two of a hundred. Never dilute explicit notes.
      const coverage = group ? Math.sqrt((local.n + local.count) / group.ids.length) : 1
      local.score =
        ((reliability * local.sum) / (local.n + 1.6)) * (0.24 + 0.76 * coverage) +
        (1.8 * local.count) / (stat.count + 1)
    }
    stat.penalty =
      (positiveSum - stat.sum) / (stat.n + 1.6) + (1.8 * (positiveNotes - stat.notes)) / (stat.count + 1)
    stat.score = stat.sum / (stat.n + 1.6) + (1.8 * stat.notes) / (stat.count + 1)
  }
  const familiar = new Set(rated.filter((t) => entries[t.id].rating).map(franchise))
  const model = { stats, groups, familiar, inputs }
  profiles.set(entries, model)
  return model
}

export function taste(titles, entries = {}) {
  return Array.from(profile(titles, entries).stats, ([key, stat]) => ({ key, score: stat.score }))
    .filter((x) => x.score > 0 && !person(x.key) && x.key !== 'Long runtime')
    .sort(descending)
    .slice(0, 8)
    .map((x) => label(x.key))
}

function reference(matches, candidateId) {
  const candidates = new Map()
  let best
  for (const { key, score, local } of matches) {
    for (const ref of local.sources) {
      if (ref.item.id === candidateId) continue
      if (!candidates.has(ref.item)) candidates.set(ref.item, { item: ref.item, score: 0, strongest: 0 })
      const candidate = candidates.get(ref.item)
      const strength = score * ref.score
      candidate.score += strength
      if (strength > candidate.strongest) {
        candidate.other = candidate.explicit ? undefined : candidate.key
        candidate.key = key
        candidate.explicit = ref.explicit
        candidate.strongest = strength
      } else if (!candidate.other && !ref.explicit) candidate.other = key
      if (!best || candidate.score > best.score) best = candidate
    }
  }
  return best
}

function reason(match, conflict, source, total) {
  if (!match && !conflict) return t('Something outside your usual picks')
  if (total <= 0) return t('A weaker match · {topic}', { topic: label(conflict.key) })
  if (
    conflict &&
    conflict.key !== match.key &&
    conflict.score >= match.score * 0.6 &&
    !person(match.key) &&
    !person(conflict.key)
  ) {
    return t('“{topic}” fits your taste, “{other}” less so', {
      topic: label(match.key),
      other: label(conflict.key),
    })
  }
  if (!source) return t('From your notes · {topic}', { topic: label(match.key) })
  const { title } = source.item
  if (source.key[0] === '#') return t('Also by {name} (“{title}”)', { name: source.key.slice(1), title })
  if (source.key[0] === '@') return t('Featuring {name} from “{title}”', { name: source.key.slice(1), title })
  const topic = label(source.key)
  if (source.explicit) return t('{topic} · From your note on “{title}”', { topic, title })
  if (source.other && !person(source.other) && source.other !== 'Time') {
    return t('{topic} and {other}, as in “{title}”', { topic, other: label(source.other), title })
  }
  return t('{topic}, as in “{title}”', { topic, title })
}

const franchise = (item) => fold(item.title.split(/:| – | - /)[0]).replace(/\s+(?:\d+|ii|iii|iv|vi{0,3})$/, '')

export function recommend(titles, entries = {}, rating = 'unrated') {
  const { stats, familiar } = profile(titles, entries)
  const result = []
  for (const item of titles) {
    const entry = entries[item.id]
    if (entry?.hidden || entry?.seen) continue
    if (rating !== 'any' && Boolean(entry?.rating) !== (rating === 'rated')) continue
    const { weights, length } = features(item)
    const scores = new Map()
    let penalty = 0,
      conflict
    for (const [key, weight] of weights) {
      const stat = stats.get(key)
      if (!stat) continue
      if (stat.penalty > 0) {
        const score = weight * stat.penalty
        penalty += score
        if (!conflict || score > conflict.score) conflict = { key, score }
      }
      for (const [group, local] of stat.groups) {
        if (!scores.has(group)) scores.set(group, { group, total: 0, matches: [] })
        const bucket = scores.get(group)
        const match = { key, score: weight * local.score, local }
        bucket.total += match.score
        bucket.matches.push(match)
        if (!bucket.best || match.score > bucket.best.score) bucket.best = match
      }
    }
    // Multiple shared features strengthen just their own group. A crossover
    // must stand on its best match rather than the sum of unrelated tastes.
    let winner,
      signal = 0
    for (const bucket of scores.values()) {
      const bands = bucket.group?.bands
      const share =
        bands?.size && item.genres?.length
          ? item.genres.filter((g) => bands.has(g === 'Science Fiction' ? 'Sci-Fi' : g)).length /
            item.genres.length
          : 1
      const score = (bucket.total + 0.65 * (bucket.total - bucket.best.score)) * (0.7 + 0.3 * share)
      if (score > signal) {
        signal = score
        winner = bucket
      }
    }
    if (signal && familiar.has(franchise(item))) signal *= 0.89
    const total = signal - penalty
    const source = total > 0 ? reference(winner.matches, item.id) : null
    const quality = (item.score || 7) - 7
    // Keep public scores a weak tie-breaker once personal evidence exists.
    const prior = stats.size ? 0.025 * Math.max(-2, Math.min(1.6, quality)) : 0.05 * quality
    const score = total / (0.7 + 0.1 * length) + prior
    result.push({
      item,
      score,
      // Cards, details and featured picks already show the viewer's own rating.
      reason: entry?.rating && !source ? '' : reason(winner?.best, conflict, source, total),
      sourceId: source?.item.id ?? null,
      interestId: total > 0 ? (winner.group?.id ?? null) : null,
    })
  }
  return result.sort(descending)
}

// Preserve the first choice, then give every represented interest a turn.
// Score the entire positive pool so minority interests below rank 60 can surface.
export function diversify(ranked, limit = 12) {
  if (ranked.length < 3 || ranked[0].score <= 0 || limit < 2) return ranked
  const pool = []
  for (const result of ranked) {
    if (result.score <= 0) break
    const t = result.item
    pool.push({
      result,
      used: false,
      series: franchise(t),
      genres: [...(t.genres || [])].sort().join('|'),
    })
  }
  const picked = []
  const counts = new Map()
  const franchises = new Set()
  let previous
  while (picked.length < limit && picked.length < pool.length) {
    let best,
      priority = -1
    for (const row of pool) {
      if (row.used) continue
      const { item, interestId, score } = row.result
      let value = score / ranked[0].score
      if (interestId) value = (0.46 + 0.54 * value) / (1 + (counts.get(interestId) || 0))
      else if (counts.size) value *= 0.1
      if (row.series && franchises.has(row.series)) value *= 0.36
      if (previous) {
        if (interestId && interestId === previous.result.interestId) value *= 0.8
        if (row.genres && row.genres === previous.genres) value *= 0.78
        if (item.cast?.some((name) => previous.result.item.cast?.includes(name))) value *= 0.82
        if (picked.length > 1 && item.type === previous.result.item.type && item.type === picked.at(-2).item.type)
          value *= 0.83
      }
      if (value > priority) {
        best = row
        priority = value
      }
    }
    const { interestId } = best.result
    if (interestId) counts.set(interestId, (counts.get(interestId) || 0) + 1)
    franchises.add(best.series)
    best.used = true
    previous = best
    picked.push(best.result)
  }
  return [...picked, ...pool.filter((r) => !r.used).map((r) => r.result), ...ranked.slice(pool.length)]
}

export function similar(target, titles) {
  const base = features(target)
  return titles
    .filter((item) => item.id !== target.id)
    .map((item) => {
      const { weights, length } = features(item)
      let dot = 0,
        best = 0,
        reason = t('Something else to explore')
      for (const [key, value] of base.weights) {
        const overlap = value * (weights.get(key) || 0)
        dot += overlap
        if (overlap > best) {
          best = overlap
          reason = label(key)
        }
      }
      // Broad TV categories such as "Action & Adventure" otherwise eclipse
      // feature-length films with more specific matches.
      const format = target.type === item.type ? 1 : 0.86
      const animation = target.genres?.includes('Animation') === item.genres?.includes('Animation') ? 1 : 0.65
      const score = Math.min(1, dot / (base.length * length || 1)) * format * animation
      return { item, score, reason }
    })
    .sort(descending)
}
