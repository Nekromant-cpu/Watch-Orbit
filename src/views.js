import { picture, translate } from './catalog.js'
import { t as tr, language, locale } from './i18n.js'
import { accountErrors, accountURL } from './imdb.js'
import {
  Compass,
  Star,
  Orbit,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Info,
  Sparkles,
  ArrowUpRight,
  ArrowLeft,
  X,
  Globe,
  Film,
  Tv,
  MonitorPlay,
  RotateCcw,
  Move,
  Minus,
  Plus,
  Shuffle,
  Pencil,
  ArrowRight,
} from 'lucide'

const icons = {
  Compass,
  Star,
  Orbit,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Info,
  Sparkles,
  ArrowUpRight,
  ArrowLeft,
  X,
  Globe,
  Film,
  Tv,
  MonitorPlay,
  RotateCcw,
  Move,
  Minus,
  Plus,
  Shuffle,
  Pencil,
  ArrowRight,
}
export const esc = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[c],
  )
export const I = (name, size = 20, fill = false) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="' +
  (fill ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name]
    .map(
      ([tag, attr]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attr)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('') +
  '</svg>'
export const kind = (t) => (t.type === 'movie' ? tr('Movie') : tr('Series'))
export const decimal = (n) =>
  Number(n).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
function duration(t) {
  if (!t.runtime) return ''
  if (t.type === 'series') return tr('{minutes} min/episode', { minutes: t.runtime })
  const hours = Math.floor(t.runtime / 60)
  const minutes = t.runtime % 60
  return [hours && tr('{hours}h', { hours }), minutes && tr('{minutes}m', { minutes })].filter(Boolean).join(' ')
}
export const btn = (action, icon, label, cls = 'icon', size = 20) =>
  '<button data-act="' +
  action +
  '" class="' +
  cls +
  '" title="' +
  esc(label) +
  '" aria-label="' +
  esc(label) +
  '">' +
  I(icon, size) +
  '</button>'
export const link = (href, text, cls = '') =>
  '<a class="' +
  cls +
  '" href="' +
  esc(href) +
  '" target="_blank" rel="noopener noreferrer">' +
  text +
  I('ArrowUpRight', 16) +
  '</a>'
export const imdb = (t) => 'https://www.imdb.com/title/' + t.id + '/'
export const justWatch = (t, region) =>
  'https://www.justwatch.com/' + region + '/Suche?q=' + encodeURIComponent(t.title)

const helpTitle = (graph) => (graph ? tr('How to read the Universe') : tr('Why these picks?'))
export const helpButton = (graph) => btn('methods', 'Info', helpTitle(graph), 'icon')

export function methodsHelp(graph) {
  const paper = 'https://github.com/Nekromant-cpu/Watch-Orbit/blob/main/docs/methods.md'
  const paragraphs = graph
    ? [
        tr(
          'A line can connect titles that share a genre, theme, actor or director. It can also point to the favorite behind a recommendation.',
        ),
        tr(
          'Star size reflects your rating. For unrated titles it reflects the match or the public score. Depth and zoom also affect size, and nearby stars may be unrelated.',
        ),
      ]
    : [
        tr(
          'Your IMDb favorites can reveal separate interests, like family films and action thrillers. Each title scores on its best match. Low ratings and critical notes can move it down.',
        ),
        tr('Discover mixes interests to give each a turn. Without ratings, public scores guide the order.'),
      ]
  return (
    '<div class="body"><h2 id="modal-heading">' +
    helpTitle(graph) +
    '</h2>' +
    paragraphs.map((text) => '<p>' + esc(text) + '</p>').join('') +
    link(
      paper + (graph ? '#universe' : '#recommendations'),
      graph ? tr('See the map example on GitHub') : tr('See the ranking example on GitHub'),
      'text-btn',
    ) +
    '</div>'
  )
}

export const chips = (values) => values.map((v) => '<span class="chip">' + esc(v) + '</span>').join('')
export function connection(status, count, progress) {
  const label =
    status === 'ok'
      ? count === 1
        ? tr('1 title')
        : tr('{count} titles', { count: count.toLocaleString(locale) })
      : status === 'loading'
        ? progress?.total
          ? progress.loaded.toLocaleString(locale) + ' / ' + progress.total.toLocaleString(locale)
          : tr('Loading…')
        : status === 'login'
          ? tr('Sign in')
          : tr('Check')
  return (
    '<span class="signal ' +
    (status === 'ok' ? 'green' : status === 'loading' ? 'loading' : '') +
    '"></span>IMDb <span class="connection-label">' +
    esc(label) +
    '</span>' +
    I('ChevronDown', 16)
  )
}
export function accountText(status, count, progress, total) {
  if (status === 'ok') {
    const loaded = count.toLocaleString(locale)
    if (total > count)
      return tr('Connected · Movies and series account for {count} of your {total} IMDb ratings.', {
        count: loaded,
        total: total.toLocaleString(locale),
      })
    return count === 1
      ? tr('Connected · 1 rated title.')
      : tr('Connected · You have rated {count} movies and series.', { count: loaded })
  }
  if (status !== 'loading') return accountErrors[status] || tr('Could not connect to IMDb.')
  if (progress?.phase === 'ratings')
    return progress.total != null
      ? tr('Loaded {loaded} of {total} IMDb ratings…', {
          loaded: progress.loaded.toLocaleString(locale),
          total: progress.total.toLocaleString(locale),
        })
      : tr('Loading your ratings…')
  if (progress?.phase === 'checking') return tr('Watch Orbit is checking your IMDb sign-in…')
  return tr('Watch Orbit is opening your IMDb ratings in a background tab…')
}
export function masthead(page, status, count, progress) {
  const search = esc(tr('Search movies and series'))
  return (
    '<div class="top wrap"><button data-act="nav:home" class="brand" aria-label="' +
    esc(tr('Watch Orbit home')) +
    '"><img src="orbit.svg" alt="" width="43" height="43"><span>Watch <b>Orbit</b></span></button><nav aria-label="' +
    esc(tr('Main navigation')) +
    '">' +
    [
      ['home', 'Compass', tr('Discover')],
      ['rated', 'Star', tr('Ratings')],
      ['graph', 'Orbit', tr('Universe')],
    ]
      .map(
        ([key, icon, title]) =>
          '<button data-act="nav:' +
          key +
          '" ' +
          (page === key ? 'aria-current="page"' : '') +
          '>' +
          I(icon, 18) +
          esc(title) +
          '</button>',
      )
      .join('') +
    '</nav><div class="utilities"><button class="searchbar" data-act="search" aria-label="' +
    search +
    '">' +
    I('Search', 19) +
    '<span>' +
    search +
    '</span><kbd>/</kbd></button>' +
    '<button data-act="settings" class="account" title="' +
    esc(tr('IMDb and settings')) +
    '" aria-live="polite">' +
    connection(status, count, progress) +
    '</button></div></div>'
  )
}
export function poster(t, lazy = true) {
  return (
    '<span class="fallback">' +
    I(t.type === 'series' ? 'Tv' : 'Film', 27) +
    esc(t.title) +
    '</span>' +
    '<img ' +
    (lazy ? 'loading="lazy" ' : '') +
    (t.poster ? 'data-fallback="' + picture(t.id, 'poster') + '" ' : '') +
    'src="' +
    (t.poster || picture(t.id, 'poster')) +
    '" draggable="false" alt="">'
  )
}
export function meta(t) {
  return (
    '<div class="meta">' +
    [
      t.score
        ? '<span class="score" title="' +
          esc(tr('Catalog rating')) +
          '">' +
          I('Star', 17, true) +
          decimal(t.score) +
          '</span>'
        : '',
      t.year && esc(t.year),
      esc(duration(t)),
      t.genres
        .slice(0, 2)
        .map((g) => esc(translate(g)))
        .join(', '),
    ]
      .filter(Boolean)
      .map((s) => '<span>' + s + '</span>')
      .join('') +
    '</div>'
  )
}
export function card(t, entries, extra = '') {
  const e = entries[t.id]
  return (
    '<article class="card"><button class="opener" data-act="details:' +
    t.id +
    '" aria-label="' +
    esc(tr('Details for {title}', { title: t.title })) +
    '"><span class="poster">' +
    poster(t) +
    (e ? '<span class="rated">' + I('Star', 14, true) + e.rating + '/10</span>' : '') +
    '</span><strong title="' +
    esc(t.title) +
    '">' +
    esc(t.title) +
    '</strong><span class="cardmeta">' +
    kind(t) +
    (t.year ? ' · ' + esc(t.year) : '') +
    (t.score ? '<span>' + I('Star', 13, true) + decimal(t.score) + '</span>' : '') +
    '</span>' +
    (extra ? '<span class="why">' + esc(extra) + '</span>' : '') +
    '</button>' +
    btn(
      e ? 'note:' + t.id : 'focus:' + t.id,
      e ? 'Pencil' : 'Orbit',
      e ? tr('Note for {title}', { title: t.title }) : tr('Explore {title} in the Universe', { title: t.title }),
      'pin icon',
      18,
    ) +
    '</article>'
  )
}

const focusPositions = {
  tt15239678: '50% 25%',
  tt1856101: '50% 20%',
  tt2543164: '50% 29%',
  tt3659388: '50% 15%',
  tt10048342: '50% 26%',
  tt0482571: '50% 31%',
  tt11280740: '50% 25%',
}
function backdrop(t) {
  return (
    '<img class="backdrop" ' +
    (t.background ? 'data-fallback="' + picture(t.id, 'background') + '" ' : '') +
    'src="' +
    (t.background || picture(t.id, 'background')) +
    '" style="object-position:' +
    (focusPositions[t.id] || '50% 36%') +
    '" alt="" fetchpriority="high">'
  )
}
function summary(t) {
  const text = t.description.trim()
  if (text.length < 173) return text
  const end = text.slice(0, 170).search(/[?!.](?=\s[^.]*$)/)
  return end > 66 ? text.slice(0, end + 1) : text.slice(0, 160).replace(/[\s,–:]+\S*$/, '') + '…'
}
export function hero(list, index, personal, entries = {}) {
  if (!list.length) return ''
  const { item: t, reason } = list[index]
  return (
    '<section class="hero" aria-label="' +
    esc(tr('In focus')) +
    '">' +
    backdrop(t) +
    '<div class="hero-inner wrap"><div class="hero-copy"><div class="eyebrow">' +
    I('Sparkles', 18) +
    esc(
      entries[t.id]
        ? tr('Your IMDb rating · {rating}/10', { rating: entries[t.id].rating })
        : personal
          ? tr('Your top pick')
          : tr('In focus'),
    ) +
    '</div>' +
    '<h1 class="' +
    (t.title.length > 28 ? 'smalltitle' : t.title.length > 17 ? 'midtitle' : '') +
    '">' +
    esc(t.title) +
    '</h1>' +
    meta(t) +
    '<p class="synopsis">' +
    esc(summary(t)) +
    '</p>' +
    (personal && reason ? '<p class="hero-reason">' + I('Sparkles', 15) + esc(reason) + '</p>' : '') +
    '<div class="actions"><button class="btn primary" data-act="details:' +
    t.id +
    '">' +
    I('Info', 19) +
    esc(tr('More info')) +
    '</button>' +
    '<button class="btn glass" data-act="focus:' +
    t.id +
    '">' +
    I('Orbit', 20) +
    esc(tr('View in Universe')) +
    '</button>' +
    '</div></div>' +
    (list.length > 1
      ? '<div class="hero-controls">' +
        btn('hero:prev', 'ChevronLeft', tr('Previous pick'), 'icon glass') +
        '<div class="dots">' +
        list
          .map(
            ({ item }, i) =>
              '<button data-act="hero:' +
              i +
              '" class="' +
              (i === index ? 'active' : '') +
              '" aria-label="' +
              esc(tr('Pick {number} · {title}', { number: i + 1, title: item.title })) +
              '"></button>',
          )
          .join('') +
        '</div>' +
        btn('hero:next', 'ChevronRight', tr('Next pick'), 'icon glass') +
        '</div>'
      : '') +
    '</div></section>'
  )
}
export function choices(action, items, current, label) {
  return (
    '<div class="choice" role="group" aria-label="' +
    esc(label) +
    '">' +
    items
      .map(
        ([id, text]) =>
          '<button data-act="' +
          action +
          ':' +
          id +
          '" aria-pressed="' +
          (id === current) +
          '">' +
          esc(text) +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
export function empty(icon, title, subtitle, button, action) {
  return (
    '<section class="empty">' +
    I(icon, 38) +
    '<h2>' +
    esc(title) +
    '</h2><p>' +
    esc(subtitle) +
    '</p>' +
    (button ? '<button class="btn primary" data-act="' + action + '">' + esc(button) + '</button>' : '') +
    '</section>'
  )
}
export function details(t, e, region, reason, others, entries) {
  return (
    '<div class="detail-cover">' +
    backdrop(t) +
    '<div class="detail-title"><span class="eyebrow">' +
    kind(t) +
    '</span><h2 id="modal-heading">' +
    esc(t.title) +
    '</h2>' +
    meta(t) +
    '</div></div>' +
    '<div class="body details"><div class="actions">' +
    link(
      imdb(t),
      I('Star', 18, !!e) +
        esc(e ? tr('Your IMDb rating · {rating}/10', { rating: e.rating }) : tr('Rate on IMDb')),
      'btn primary',
    ) +
    (e
      ? '<button class="btn glass" data-act="note:' + t.id + '">' + I('Pencil', 18) + esc(tr('Note')) + '</button>'
      : '') +
    btn('focus:' + t.id, 'Orbit', tr('Open in Universe'), 'round glass') +
    '</div>' +
    (reason ? '<div class="reason">' + I('Sparkles', 17) + '<span>' + esc(reason) + '</span></div>' : '') +
    (e?.note ? '<p class="notebox"><b>' + esc(tr('Your note')) + '</b>' + esc(e.note) + '</p>' : '') +
    '<p class="description">' +
    esc(t.description || tr('No synopsis available.')) +
    '</p>' +
    '<dl>' +
    [
      [t.type === 'series' ? tr('Created by') : tr('Directed by'), t.directors.join(', ')],
      [tr('Cast'), t.cast.join(', ')],
      [tr('Genres'), t.genres.map(translate).join(', ')],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>')
      .join('') +
    '</dl>' +
    '<div class="external">' +
    link(justWatch(t, region), I('MonitorPlay', 18) + esc(tr('Where to watch · JustWatch'))) +
    '</div>' +
    (others.length
      ? '<h3>' +
        esc(tr('Similar titles')) +
        '</h3><div class="mini-grid">' +
        others.map(({ item }) => card(item, entries)).join('') +
        '</div>'
      : '') +
    '</div>'
  )
}
export function note(t, e) {
  return (
    '<div class="body note"><div class="eyebrow">' +
    I('Star', 17, true) +
    esc(tr('Your IMDb rating · {rating}/10', { rating: e.rating })) +
    '</div><div class="note-head"><span class="poster">' +
    poster(t, false) +
    '</span><div><h2 id="modal-heading">' +
    esc(t.title) +
    '</h2><p>' +
    kind(t) +
    (t.year ? ' · ' + esc(t.year) : '') +
    '</p></div></div>' +
    '<label for="note">' +
    esc(tr('What did you like or dislike?')) +
    '</label><textarea rows="4" id="note" maxlength="850" placeholder="' +
    esc(tr('I liked the dark atmosphere, but the violence was too much…')) +
    '">' +
    esc(e.note) +
    '</textarea>' +
    '<div class="chips" id="note-tags"></div><p class="hint">' +
    esc(
      tr(
        'Watch Orbit uses themes in your note to personalize your picks. The extension saves the note in your browser.',
      ),
    ) +
    '</p>' +
    '<div class="dialog-actions">' +
    (e.note
      ? '<button class="text-btn danger" data-act="clear:' + t.id + '">' + esc(tr('Delete note')) + '</button>'
      : '<button class="text-btn" data-act="close">' + esc(tr('Cancel')) + '</button>') +
    '<button class="btn primary" data-act="submit:' +
    t.id +
    '">' +
    esc(tr('Save')) +
    '</button></div></div>'
  )
}
function setting(id, label, current, options) {
  return (
    '<div class="setting-row"><label for="' +
    id +
    '">' +
    esc(label) +
    '</label><select id="' +
    id +
    '">' +
    Object.entries(options)
      .map(
        ([code, name]) =>
          '<option value="' + code + '"' + (current === code ? ' selected' : '') + '>' + esc(name) + '</option>',
      )
      .join('') +
    '</select></div>'
  )
}

export function settings(region, status, count, progress, total, indexOptions = '', version = '') {
  return (
    '<div class="body settings"><h2 id="modal-heading">' +
    esc(tr('IMDb and settings')) +
    '</h2>' +
    '<h3>' +
    esc(tr('Your IMDb account')) +
    '</h3><p data-status>' +
    esc(accountText(status, count, progress, total)) +
    '</p>' +
    (status !== 'ok' && status !== 'loading' && status !== 'limit'
      ? '<button class="btn primary" data-act="checkIMDb">' + esc(tr('Check connection')) + '</button> '
      : '') +
    link(accountURL, esc(status === 'ok' ? tr('My IMDb ratings') : tr('Open IMDb')), 'btn glass') +
    setting('language', tr('Language'), language, { en: 'English', de: 'Deutsch' }) +
    setting('region', tr('JustWatch region'), region, {
      de: tr('Germany'),
      at: tr('Austria'),
      ch: tr('Switzerland'),
    }) +
    (status === 'ok'
      ? '<details class="notes-transfer"><summary>' +
        tr('Move personal notes') +
        '</summary><p>' +
        tr(
          'Keep this file private. It contains readable notes and title IDs. Restore only adds missing notes for this account.',
        ) +
        '</p><div class="actions"><button class="text-btn" data-act="backupNotes">' +
        tr('Save notes') +
        '</button>' +
        '<button class="text-btn" data-act="restoreNotes">' +
        tr('Restore notes') +
        '</button></div><input hidden type="file" id="notes-file" accept=".json,application/json"></details>'
      : '') +
    indexOptions +
    '<h3>' +
    esc(tr('How Watch Orbit uses your data')) +
    '</h3><p>' +
    esc(
      tr(
        'List filters use your signed-in IMDb session. Watch Orbit keeps list contents in memory and saves the selected list ID and filter choices locally for your account.',
      ),
    ) +
    '</p><p>' +
    esc(
      tr(
        'When you open Watch Orbit or rate a title, the extension reads your ratings in a temporary IMDb tab. This unofficial connection may change. Watch Orbit keeps your ratings in memory only for this session.',
      ),
    ) +
    '</p>' +
    '<p>' +
    esc(
      tr(
        'Watch Orbit saves notes separately for each IMDb account. Browser sync can copy them to other devices using the same browser.',
      ),
    ) +
    '</p>' +
    '<p>' +
    esc(
      tr(
        'Watch Orbit sends searches, genres and title requests to the TMDB add-on by ElfHosted or to Cinemeta. Images load from TMDB and MetaHub. These services do not receive your ratings or notes.',
      ),
    ) +
    '</p>' +
    '<p class="hint">Information courtesy of IMDb (https://www.imdb.com). Used with permission. This product uses the TMDB API but is not endorsed or certified by TMDB. ' +
    link('LICENSES.txt', esc(tr('Licenses'))) +
    ' · Watch Orbit ' +
    esc(version) +
    '</p></div>'
  )
}
