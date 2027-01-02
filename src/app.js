import { t as tr, locale, language, setLanguage } from './i18n.js'
import { makeBackup, missingNotes } from './notes.js'
import { recommend, similar, taste, noteTags, diversify, interests } from './engine.js'
import { query, fetchTitle, searchTitles, translate, unique } from './catalog.js'
import { accountURL, accountErrors, loadAccount } from './imdb.js'
import { atlas, activateIndex, askIndex, cancelIndex, forgetIndex } from './atlas.js'
import { genres, planQueries, profileQueries, runQueue, graphNodes } from './discovery.js'
import { accepts, filterDefaults, restoreFilters, runtimes, scores } from './filters.js'
import { offerSource, listSource } from './filter-sources.js'
import { listFilter, ownedLists, restoreLists } from './membership.js'
import { included, restoreServices, servicePicker, serviceSwitch } from './subscriptions.js'
import { graphPage, sidebar, indexSettings } from './space.js'
import { mountGraph } from './graph.js'
import { allYears, matchesYear, yearBounds } from './year-range.js'
import { bindYears } from './year-controls.js'
import {
  I,
  esc,
  card,
  btn,
  link,
  helpButton,
  methodsHelp,
  kind,
  choices,
  empty,
  poster,
  masthead,
  connection,
  accountText,
  hero,
  details,
  note,
  settings,
  chips,
  meta,
} from './views.js'

const api = globalThis.browser ?? chrome
const $ = (s) => document.querySelector(s)
const main = $('#main'),
  dialog = $('#dialog')
const ratingLabels = () => ({ unrated: tr('Unrated only'), rated: tr('Rated only'), any: tr('Any') })
const offers = offerSource()
const types = () => [
  ['all', tr('All')],
  ['movie', tr('Movies')],
  ['series', tr('TV series')],
]
let groups = [],
  interest = '',
  generation = 0,
  progress,
  rawCount = 0
let graphView = {},
  graphGroup = '',
  graphFormat = 'all',
  graphMode = 'personal',
  path = [],
  section,
  sectionJob = 0,
  indexMessage = '',
  activeNodes = []
const graphYears = allYears()
const yearDisplay = { collapsed: false }
let indexPicks = new Map(),
  graphItems = new Map()
const searched = new Set()
const digits = (n) => n.toLocaleString(locale)
const pages = new Map(),
  catalog = new Map(),
  lookup = new Map()
let account = 'loading',
  accountID = '',
  entries = {},
  page = 'home',
  filters = { ...filterDefaults },
  ratingSelected = false,
  needsAccount = false,
  services = restoreServices(),
  lists = restoreLists(),
  directory = null,
  listJob = 0,
  listStatus = '',
  membership = listFilter(null, '', lists),
  slide = 0,
  limit = 24,
  region = 'de'
let waiting = true,
  feedError = false,
  loadingMore = false,
  sort = 'date',
  ratedQuery = '',
  ratedLimit = 36,
  slides = [],
  ranked = []
let selected = '',
  history = [],
  mountedGraph,
  oldAccount = '',
  pending = false,
  checkedAt = 0,
  returning = false
let view = '',
  parent = '',
  searchText = '',
  searchController,
  searchTimer,
  toastTimer,
  dialogToken = 0
let firstLoad = true,
  refreshQueued = false
const entryCount = () => Object.keys(entries).length
const fromList = (id) => membership?.extras.has(id) && !catalog.has(id) && !entries[id] && !searched.has(id)
const item = (id) =>
  catalog.get(id) || lookup.get(id) || indexPicks.get(id) || graphItems.get(id) || membership?.extras.get(id)
// Live provider results and the account query can arrive in either order.
// Prefer the finer IMDb genres without dropping localized descriptions or artwork.
function storeTitle(title) {
  const rated = entries[title.id] && lookup.get(title.id)
  catalog.set(
    title.id,
    rated
      ? {
          ...title,
          cast: rated.cast?.length ? rated.cast : title.cast,
          directors: rated.directors?.length ? rated.directors : title.directors,
          genres: rated.genres.length ? rated.genres : title.genres,
          broad: rated.genres.length ? [] : title.broad,
          runtime: rated.runtime || title.runtime,
        }
      : title,
  )
}
const titles = () =>
  unique([
    ...(page === 'home' && membership ? membership.extras.values() : []),
    ...(page === 'graph' && fromList(selected) ? [item(selected)] : []),
    ...indexPicks.values(),
    ...Object.keys(entries).map(item).filter(Boolean),
    ...[...searched].map(item).filter(Boolean),
    ...catalog.values(),
  ])
const ratedTitles = () => Object.keys(entries).map(item).filter(Boolean)
const available = (x) =>
  membership?.allows(x.item.id) &&
  accepts(x.item, filters) &&
  (!interest || x.interestId === interest) &&
  included(x.item, region, services, offers)
const accountInfo = () => accountText(account, entryCount(), progress, rawCount)
const profileKey = (id, uid = accountID) => 'note.' + uid + '.' + id
function toast(text) {
  const bar = $('#toast')
  clearTimeout(toastTimer)
  bar.textContent = text
  bar.classList.add('visible')
  toastTimer = setTimeout(() => bar.classList.remove('visible'), 3400)
}
document.addEventListener(
  'error',
  (event) => {
    const image = event.target
    if (!(image instanceof HTMLImageElement)) return
    if (image.dataset.fallback) {
      image.src = image.dataset.fallback
      delete image.dataset.fallback
    } else image.hidden = true
  },
  true,
)

async function loadPage(type, params) {
  params = Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v)
      .sort(([a], [b]) => a.localeCompare(b)),
  )
  const requestedLocale = locale
  const key = JSON.stringify([requestedLocale, type, params])
  if (!pages.has(key)) {
    pages.set(
      key,
      query(type, params)
        .then((results) => {
          if (requestedLocale === locale) for (const t of results) if (!catalog.has(t.id)) storeTitle(t)
          return results
        })
        .catch((err) => {
          pages.delete(key)
          throw err
        }),
    )
  }
  return pages.get(key)
}
function requests(params) {
  const { format } = filters
  return (format === 'all' ? ['movie', 'series'] : [format]).map((type) => loadPage(type, params))
}
async function loadInitial() {
  const requestedLocale = locale
  waiting = true
  render()
  // Live trending shows and popular films, with a second shelf from a rotating year.
  const day = Math.floor(Date.now() / 86400000)
  const year = new Date().getFullYear() - 2 - (day % 25)
  await Promise.allSettled([
    loadPage('movie', {}),
    loadPage('series', { mode: 'trending' }),
    loadPage('movie', { year }),
    loadPage('series', { year }),
    ...(filters.rating !== 'rated' && (filters.genre || filters.year)
      ? requests({ genre: filters.genre, year: filters.year })
      : []),
  ])
  if (requestedLocale !== locale) return
  feedError = catalog.size === 0
  waiting = false
  render()
}
function updateProgress(info) {
  progress = info
  if (account !== 'loading') return
  const label = $('.account')
  if (label) label.innerHTML = connection(account, entryCount(), progress)
  for (const el of document.querySelectorAll('[data-status]')) el.textContent = accountInfo()
}
async function discover(includeLive = true) {
  const token = includeLive ? ++generation : generation
  const active = () => generation === token
  const current = interests(entries, ratedTitles())
  if (!current.length) {
    indexPicks.clear()
    return
  }
  const jobs = includeLive
    ? planQueries(current, item).map(
        ([type, p]) =>
          () =>
            loadPage(type, p),
      )
    : []
  if (atlas.ready)
    jobs.unshift(async () => {
      const result = await askIndex('candidates', {
        profiles: profileQueries(current, item),
        seen: Object.keys(entries),
        now: new Date().getFullYear(),
      })
      if (!active() || !atlas.ready) return
      indexPicks = new Map(result.map((t) => [t.id, t]))
    })
  await runQueue(jobs, active)
  if (active() && page !== 'rated') render()
}
function clearPersonal() {
  generation++
  listJob++
  listStatus = ''
  if (accountID && ['note', 'details', 'search', 'filter'].includes(view)) close()
  rawCount = 0
  ratedQuery = ''
  ratedLimit = 36
  graphView = {}
  Object.assign(graphYears, allYears())
  sectionJob++
  section = null
  graphItems.clear()
  if (graphMode === 'all' && atlas.ready) queueMicrotask(() => openSection([]))
  for (const id of Object.keys(entries)) if (!searched.has(id)) lookup.delete(id)
  indexPicks.clear()
  entries = {}
  accountID = ''
  directory = null
  lists = restoreLists()
  membership = listFilter(null, '', lists)
  interest = ''
  history = []
  graphGroup = ''
  selected = ''
}
const usesLists = () => lists.watchlist !== 'any' || lists.custom !== 'any'
const listOnly = () => lists.watchlist === 'include' || lists.custom === 'include'
function accountChanged(error) {
  if (error !== 'account' && error !== 'session') return false
  account = error
  clearPersonal()
  render()
  return true
}
async function refreshLists(manual = false) {
  const job = ++listJob
  if (!usesLists()) {
    membership = listFilter(null, accountID, lists)
    listStatus = ''
    return
  }
  membership = null
  if (!manual && ['blocked', 'authorization', 'limit'].includes(listStatus)) return
  const owner = accountID
  const active = () => job === listJob && accountID === owner
  listStatus = 'loading'
  if (page === 'home') render()
  const result = await listSource(api, owner, lists, active)
  if (!active() || accountChanged(result.error)) return
  if (result.lists) directory = { owner, lists: result.lists }
  else if (lists.custom !== 'any') directory = null
  membership = listFilter(result, owner, lists)
  listStatus = membership ? '' : result.error || 'unavailable'
  if (page === 'home' || page === 'graph') render()
  if (view === 'details' && !item(dialog.dataset.id)) close()
}
async function refreshAccount() {
  if (pending || view === 'note') return
  pending = true
  checkedAt = Date.now()
  listJob++
  directory = null
  if (view === 'filter') close()
  if (usesLists()) {
    membership = null
    if (!['blocked', 'authorization', 'limit'].includes(listStatus)) listStatus = 'loading'
    if (page === 'home') render()
  }
  try {
    const result = await loadAccount(api, updateProgress)
    if (result.error) {
      account = result.error
      clearPersonal()
      return
    }
    const key = 'discover.' + result.user
    const saved = accountID !== result.user ? await api.storage.local.get(key).catch(() => ({})) : null
    const notes = await api.storage.sync.get(null).catch(() => {
      toast(tr('Could not load your notes.'))
      return {}
    })
    if (accountID && accountID !== result.user) clearPersonal()
    rawCount = result.total
    const previous = entries
    const next = {}
    for (const r of result.ratings) {
      const t = r.item
      lookup.set(t.id, t)
      next[r.item.id] = {
        rating: r.rating,
        updated: r.updated,
        note: notes[profileKey(r.item.id, result.user)] || '',
      }
    }
    const changed =
      Object.keys(next).length !== entryCount() ||
      Object.keys(next).some(
        (id) => previous[id]?.rating !== next[id].rating || previous[id]?.note !== next[id].note,
      )
    entries = next
    for (const id of Object.keys(entries)) if (catalog.has(id)) storeTitle(catalog.get(id))
    account = 'ok'
    accountID = result.user
    if (saved) {
      lists = restoreLists(saved[key])
      interest = typeof saved[key]?.interest === 'string' ? saved[key].interest : ''
    }
    refreshLists()
    if (!firstLoad && changed) toast(tr('Your IMDb ratings are up to date.'))
    if (changed) {
      slide = 0
      indexPicks.clear()
      discover()
      if (graphMode === 'all' && atlas.ready) openSection(path)
    }
  } catch {
    account = 'remote'
    clearPersonal()
  } finally {
    pending = false
    firstLoad = false
    render()
    if (view === 'details' && item(dialog.dataset.id)) showDetails(dialog.dataset.id, false)
    if (view === 'settings') showSettings()
    if (refreshQueued) {
      refreshQueued = false
      refreshIfNeeded()
    }
  }
}
function refreshIfNeeded() {
  if (account === 'authorization' || account === 'blocked') {
    returning = false
    return
  }
  if (document.hidden || view === 'note' || (account === 'limit' && Date.now() - checkedAt < 900000)) return
  if (pending) {
    if (returning) refreshQueued = true
    return
  }
  if (returning || account === 'limit') {
    returning = false
    refreshAccount()
  }
}
document.addEventListener('visibilitychange', refreshIfNeeded)
window.addEventListener('focus', refreshIfNeeded)
api.tabs.getCurrent().then((tab) => {
  if (!tab) return
  // Only an actual visit to IMDb can make a normal tab switch refresh ratings.
  // Background reads never mark themselves as visits.
  const visited = (other) => {
    if (other?.active && other.windowId === tab.windowId && other.url?.startsWith('https://www.imdb.com/'))
      returning = true
  }
  api.tabs.onActivated.addListener(({ tabId, windowId }) => {
    if (tabId === tab.id) return refreshIfNeeded()
    if (windowId === tab.windowId && !returning)
      api.tabs
        .query({ windowId, active: true, url: 'https://www.imdb.com/*' })
        .then(([active]) => {
          if (active?.id === tabId) visited(active)
        })
        .catch(() => {})
  })
  api.tabs.onUpdated.addListener((id, change, other) => {
    if (change.url && id !== tab.id) visited(other)
  })
})

function noPicks(blocked, unknownOffers, reset) {
  const message = (title, hint) =>
    empty('SlidersHorizontal', title, hint, reset ? tr('Clear filters') : '', 'reset')
  if (!membership) {
    if (listStatus === 'loading')
      return message(tr('Checking IMDb lists…'), tr('Waiting for all pages before showing titles.'))
    return empty(
      'SlidersHorizontal',
      tr('List unavailable'),
      listMessage(listStatus),
      tr('Try again'),
      'retryLists',
    )
  }
  if (blocked)
    return message(
      tr('Your ratings are unavailable'),
      tr('Check your IMDb connection or choose Any under Your IMDb rating.'),
    )
  if (services.enabled && !services.providers.length)
    return message(tr('No verified matches'), tr('Choose a service in Filters.'))
  if (unknownOffers)
    return message(tr('No verified matches'), tr('Check your region or turn off the subscription filter.'))
  if (listOnly())
    return message(tr('No matches'), tr('Change your filters or add movies and series to your IMDb lists.'))
  return message(
    tr('No matches'),
    filters.rating === 'rated'
      ? tr('Change your filters or rate more titles on IMDb.')
      : tr('Load more titles or change your filters.'),
  )
}

function render() {
  mountedGraph?.destroy()
  mountedGraph = null
  $('#header').innerHTML = masthead(page, account, entryCount(), progress)
  document.body.dataset.page = page
  const personal = entryCount() > 0
  groups = interests(entries, ratedTitles())
  if (interest && !groups.some((g) => g.id === interest)) interest = ''
  // The index shortlists unseen titles. The full verified set is already in titles().
  const missingRatings = account !== 'ok' && filters.rating !== 'any'
  const blocked = (missingRatings && ratingSelected) || (account !== 'ok' && needsAccount) || !membership
  ranked =
    page === 'home' && blocked ? [] : recommend(titles(), entries, page === 'home' ? filters.rating : 'unrated')
  if (page === 'rated') return renderRated()
  if (page === 'graph') return renderGraph()
  if ((waiting && !ranked.length && !blocked) || account === 'loading') {
    main.innerHTML = '<div class="state">' + empty('Orbit', tr('Loading movies and series …'), '') + '</div>'
    return
  }
  if (feedError && !catalog.size && !ranked.length && !blocked && !personal) {
    main.innerHTML =
      '<div class="state">' +
      empty(
        'Globe',
        tr('The catalog is unavailable'),
        tr('Watch Orbit needs an internet connection.'),
        tr('Try again'),
        'retry',
      ) +
      '</div>'
    return
  }
  let unknownOffers = false
  const eligible = ranked.filter((x) => {
    const result = available(x)
    if (result === null) unknownOffers = true
    return result
  })
  const shelf = personal ? diversify(eligible, Math.min(limit + 1, 120)) : eligible
  const shelfItems = shelf.filter((x) => x.item.description && (x.item.background || x.item.poster))
  const preferred = personal
    ? shelfItems.filter((x) => x.score > 0)
    : shelfItems.filter((x) => x.item.type === 'movie' && x.item.title.length <= 25)
  slides = (preferred.length ? preferred : shelfItems).slice(0, 5)
  if (slide >= slides.length) slide = 0
  const current = slides[slide]?.item.id
  const grid = shelf.filter((x) => x.item.id !== current)
  const active =
    Object.keys(filterDefaults).filter((key) => filters[key] !== filterDefaults[key]).length +
    Number(lists.watchlist !== 'any') +
    Number(lists.custom !== 'any')
  const ratedOnly = filters.rating === 'rated'
  const canReset = active || interest || blocked || services.providers.length || services.enabled
  const canLoad =
    !blocked &&
    (!services.enabled || (offers && services.providers.length)) &&
    ((!ratedOnly && !listOnly()) || grid.length > limit)
  main.innerHTML =
    hero(slides, slide, personal, entries) +
    '<section class="wrap discovery ' +
    (!slides.length ? 'no-hero' : '') +
    '">' +
    '<div class="section-title"><div class="with-help"><h2>' +
    (ratedOnly ? tr('Rated by you') : personal ? tr('Recommended for you') : tr('Popular now')) +
    '</h2>' +
    helpButton(false) +
    '</div>' +
    choices('type', types(), filters.format, tr('Title type')) +
    '<div class="filters">' +
    btn('random', 'Shuffle', tr('Surprise me'), 'icon outline', 18) +
    '<button class="btn outline" data-act="filter">' +
    I('SlidersHorizontal', 17) +
    tr('Filters') +
    (active ? ' (' + active + ')' : '') +
    '</button></div></div>' +
    interestBar() +
    serviceSwitch(region, services, offers) +
    (unknownOffers && services.providers.length
      ? '<p class="seeds" role="status">' + tr('Titles with unverified subscription offers are hidden.') + '</p>'
      : '') +
    (missingRatings && !blocked
      ? '<p class="seeds" role="status">' +
        tr('Showing the public catalog. IMDb rating status is unknown.') +
        '</p>'
      : '') +
    (canReset
      ? '<div class="chips active-filter">' +
        chips(
          [
            filters.format !== 'all' && types().find(([key]) => key === filters.format)[1],
            interest && groups.find((g) => g.id === interest).label,
            missingRatings && blocked && !ratedOnly && tr('Unrated only'),
            lists.watchlist !== 'any' && watchlistLabels()[lists.watchlist],
            lists.custom !== 'any' &&
              [
                customLabels()[lists.custom],
                ownedLists(directory, accountID).find((l) => l.id === lists.listId)?.name,
              ]
                .filter(Boolean)
                .join(' · '),
            filters.rating === 'any' ? tr('Rated and unrated') : ratedOnly && tr('Rated only'),
            translate(filters.genre),
            filters.year,
            filters.score && tr('{n}+ stars', { n: filters.score }),
            filters.mins && tr('Up to {n} min', { n: filters.mins }),
          ].filter(Boolean),
        ) +
        btn('reset', 'X', tr('Clear filters'), 'icon', 16) +
        '</div>'
      : '') +
    (grid.length
      ? '<div class="grid">' +
        grid
          .slice(0, limit)
          .map((x) => card(x.item, entries, personal ? x.reason : ''))
          .join('') +
        '</div>'
      : current
        ? ''
        : noPicks(blocked, unknownOffers, canReset)) +
    (canLoad
      ? '<div class="more"><button class="btn outline" data-act="more" ' +
        (loadingMore ? 'disabled' : '') +
        '>' +
        (loadingMore ? tr('Loading …') : tr('Discover more') + ' ' + I('ChevronDown', 16)) +
        '</button></div>'
      : '') +
    (!personal && account !== 'loading'
      ? '<div class="connect"><div><h3>' +
        tr('Personal recommendations') +
        '</h3><p>' +
        esc(account === 'ok' ? tr('Rate your first movie or series on IMDb.') : accountErrors[account]) +
        '</p></div>' +
        link(accountURL, tr('Go to IMDb'), 'btn glass') +
        '</div>'
      : '') +
    '</section>'
}
function interestBar() {
  if (!groups.length) return ''
  const active = groups.find((g) => g.id === interest)
  const seeds = active?.ids
    .slice(0, 3)
    .map((id) => item(id)?.title)
    .filter(Boolean)
  const chips = groups
    .map(
      (g) =>
        '<button data-act="interest:' +
        esc(g.id) +
        '" aria-pressed="' +
        (interest === g.id) +
        '" title="' +
        esc(
          g.ids
            .slice(0, 5)
            .map((id) => item(id)?.title)
            .join(' · '),
        ) +
        '">' +
        esc(g.label) +
        '</button>',
    )
    .join('')
  return (
    '<div class="interests" role="group" aria-label="' +
    tr('Your interests') +
    '"><button data-act="interest:" aria-pressed="' +
    !interest +
    '">' +
    I('Sparkles', 14) +
    tr('All interests') +
    '</button>' +
    chips +
    '</div>' +
    (seeds?.length
      ? '<p class="seeds">' +
        esc(
          seeds.length === 1
            ? tr('Because you liked {title}', { title: seeds[0] })
            : tr('Because you liked {titles}', { titles: new Intl.ListFormat(locale).format(seeds) }),
        ) +
        '</p>'
      : '')
  )
}
function renderRated() {
  if (!entryCount()) {
    main.innerHTML =
      '<div class="state">' +
      empty(
        'Star',
        account === 'loading'
          ? tr('Connecting to IMDb …')
          : account === 'ok'
            ? tr('Your IMDb ratings')
            : tr('IMDb connection'),
        account === 'ok' ? accountInfo() + ' ' + tr('Rate a title on IMDb to see it here.') : accountInfo(),
        account === 'loading' ? '' : tr('Open IMDb'),
        'openIMDb',
      ) +
      (account !== 'ok' && account !== 'loading' && account !== 'limit'
        ? '<button class="text-btn" data-act="checkIMDb">' + tr('Check connection again') + '</button>'
        : '') +
      '</div>'
    const info = main.querySelector('.empty p')
    if (info && account === 'loading') info.setAttribute('data-status', '')
    return
  }
  main.innerHTML =
    '<section class="wrap library"><h1>' +
    tr('Your ratings') +
    '</h1><p>' +
    esc(accountInfo()) +
    ' ' +
    tr('Add a note to refine your recommendations.') +
    '</p>' +
    '<div class="chips">' +
    chips(taste(ratedTitles(), entries)) +
    '</div><div class="library-tools"><label class="input">' +
    I('Search', 19) +
    '<input id="rated-search" aria-label="' +
    tr('Search ratings') +
    '" placeholder="' +
    tr('Search titles or notes') +
    '" value="' +
    esc(ratedQuery) +
    '"></label>' +
    '<select id="sort" aria-label="' +
    tr('Sort by') +
    '">' +
    [
      ['date', tr('Recently rated')],
      ['best', tr('Highest rated')],
      ['notes', tr('With notes')],
    ]
      .map(([key, v]) => '<option value="' + key + '" ' + (sort === key ? 'selected' : '') + '>' + v + '</option>')
      .join('') +
    '</select></div><div id="rated-results"></div></section>'
  showRatings()
}
function showRatings() {
  const all = Object.keys(entries)
    .map(item)
    .filter(
      (t) =>
        t &&
        (sort !== 'notes' || entries[t.id].note) &&
        (t.title + ' ' + entries[t.id].note).toLowerCase().includes(ratedQuery.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'best'
        ? entries[b.id].rating - entries[a.id].rating
        : entries[b.id].updated - entries[a.id].updated,
    )
  $('#rated-results').innerHTML = all.length
    ? '<div class="grid">' +
      all
        .slice(0, ratedLimit)
        .map((t) => card(t, entries, entries[t.id].note))
        .join('') +
      '</div>' +
      (all.length > ratedLimit
        ? '<div class="more"><button class="btn outline" data-act="ratedMore">' +
          tr('Show more') +
          '</button></div>'
        : '')
    : empty('Search', tr('No matches'), tr('Try another search or filter.'))
}

let branches = []
function updateIndexProgress({ bytes, total, saving }) {
  indexMessage = saving
    ? tr('Saving index …')
    : Math.round(bytes / 1e6) + (total ? tr(' of ') + Math.round(total / 1e6) : '') + tr(' MB downloaded')
  for (const label of document.querySelectorAll('[data-progress]')) label.textContent = indexMessage
}
function refreshIndexUI() {
  if (page === 'graph') render()
  if (view === 'settings') showSettings()
  if (atlas.loading && indexMessage)
    for (const label of document.querySelectorAll('[data-progress]')) label.textContent = indexMessage
}
async function loadIndex(options = {}) {
  if (atlas.loading) return
  indexMessage = ''
  const job = activateIndex(options, updateIndexProgress)
  refreshIndexUI()
  await job
  if (atlas.ready && !atlas.error && !atlas.loading) {
    discover(false)
    if (graphMode === 'all') await openSection([])
    if (!options.automatic)
      toast(tr('{n} titles available for recommendations, search and Universe', { n: digits(atlas.count) }))
  }
  refreshIndexUI()
}
async function openSection(next) {
  const job = ++sectionJob
  if (!atlas.ready) return
  try {
    const result = await askIndex('section', {
      revision: job,
      path: next.map((x) => x.key),
      format: graphFormat,
      known: Object.keys(entries),
    })
    if (job !== sectionJob || graphMode !== 'all') return
    path = next
    section = result
    graphView = {}
    history = []
    graphItems = new Map(result.items.map((t) => [t.id, t]))
  } catch {
    if (job !== sectionJob) return
    toast(tr('This group could not be loaded.'))
  }
  if (page === 'graph') render()
}
function enterGroup(label) {
  const child = branches.find((x) => x.label === label)
  if (!child) return
  if (graphMode === 'all') return openSection([...path, child])
  graphGroup = label
  history = []
  graphView = {}
  render()
}
function setScope(mode, format = graphFormat) {
  graphMode = mode
  graphFormat = format
  graphGroup = ''
  path = []
  graphView = {}
  history = []
  sectionJob++
  section = null
  render()
  if (graphMode === 'all' && atlas.ready) return openSection([])
}
function renderGraph() {
  const all = graphMode === 'all'
  let counts, bounds
  if (all) {
    bounds = section?.bounds
    const list = (section?.items || []).map((t) => ({ ...item(t.id), year: t.year, cluster: t.cluster }))
    const candidates = entryCount() ? recommend(unique([...ratedTitles(), ...list]), entries) : []
    activeNodes = graphNodes(list, entries, candidates, groups)
    branches = section && !section.leaf ? section.children : []
    if (branches.length) counts = new Map(branches.map((g) => [g.label, g.count]))
  } else {
    const pool = titles()
    bounds = yearBounds(pool)
    const list = pool.filter((t) => graphFormat === 'all' || graphFormat === t.type)
    const nodes = graphNodes(list, entries, ranked, groups)
    const names = new Map()
    for (const n of nodes) names.set(n.cluster, (names.get(n.cluster) || 0) + 1)
    if (!names.has(graphGroup)) graphGroup = ''
    activeNodes = graphGroup ? nodes.filter((t) => t.cluster === graphGroup) : nodes
    branches =
      graphGroup || names.size < 2
        ? []
        : [...names].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
  }
  const total = all ? (section?.total ?? atlas.count) : activeNodes.length
  const crumbs = all ? path.map((x) => x.label) : graphGroup ? [graphGroup] : []
  main.innerHTML = graphPage({
    mode: graphMode,
    format: graphFormat,
    types: types(),
    crumbs,
    total,
    labels: branches,
    shown: activeNodes.length,
    history: history.length,
    ready: !!bounds,
  })
  if (indexMessage && atlas.loading && main.querySelector('[data-progress]'))
    main.querySelector('[data-progress]').textContent = indexMessage
  if (!activeNodes.length) {
    if (bounds) bindYears(main, bounds, graphYears, yearDisplay, () => {})
    return
  }
  const current =
    activeNodes.find((t) => t.id === selected) ||
    activeNodes.reduce((a, b) => ((b.rating * 10 || b.match) > (a.rating * 10 || a.match) ? b : a))
  selected = current.id
  const nodes = activeNodes
  mountedGraph = mountGraph(main, {
    nodes: activeNodes,
    focusId: selected,
    view: graphView,
    groupCounts: counts,
    onSelect(id) {
      if (selected !== id && selected) history.push(selected)
      selected = id
      drawSelection()
      if (!$('.graph-head [data-act="graphBack"]'))
        $('.graph-head .actions').insertAdjacentHTML(
          'afterbegin',
          btn('graphBack', 'ArrowLeft', tr('Previous title'), 'icon outline'),
        )
    },
    onOpen: (id) => showDetails(id),
    onGroup: branches.length ? enterGroup : null,
  })
  setupYearFilter(nodes, bounds, all ? section : null)
}

function setupYearFilter(nodes, bounds, catalogSection) {
  const graph = mountedGraph
  const overview = catalogSection && !catalogSection.leaf
  const scope = $('.graph-tools .scope')
  const options = $('#branch')?.options
  const baseItems = overview && new Map(catalogSection.items.map((t) => [t.id, t]))
  let pending = false
  let extras = []

  function display(result) {
    const additions = result?.extras || []
    if (extras.length !== additions.length || additions.some((t, i) => t.id !== extras[i].id)) {
      graphItems = new Map(baseItems)
      extras = []
      if (additions.length) {
        for (const t of additions) graphItems.set(t.id, t)
        const list = additions.map((t) => ({ ...item(t.id), year: t.year, cluster: t.cluster }))
        const candidates = entryCount() ? recommend(unique([...ratedTitles(), ...nodes, ...list]), entries) : []
        extras = graphNodes(list, entries, candidates, groups)
      }
    }
    activeNodes = nodes.filter((t) => matchesYear(t.year, graphYears)).concat(extras)
    const counts = new Map()
    if (overview) {
      branches.forEach((g, i) => counts.set(g.label, result?.counts[i] ?? g.count))
    } else {
      for (const n of activeNodes) counts.set(n.cluster, (counts.get(n.cluster) || 0) + 1)
    }
    branches.forEach(({ label }, i) => {
      const count = counts.get(label) || 0
      options[i + 1].textContent = label + ' · ' + digits(count)
      options[i + 1].disabled = !count
    })
    const total = result?.total ?? (overview ? catalogSection.total : activeNodes.length)
    const dimmed = graphYears.hide ? 0 : nodes.length + extras.length - activeNodes.length
    scope.dataset.total = total
    scope.dataset.shown = activeNodes.length
    scope.textContent =
      (total === 1 ? tr('1 match') : tr('{count} matches', { count: digits(total) })) +
      (total > activeNodes.length ? ' · ' + tr('{count} on the map', { count: digits(activeNodes.length) }) : '') +
      (dimmed ? ' · ' + tr('{count} dimmed', { count: digits(dimmed) }) : '')
    selected = graph.filterYears(graphYears, counts, extras)
    drawSelection()
  }
  // Only one worker lookup at a time. Discard replies for an old slider
  // position, a different branch or a graph that has since been unmounted.
  async function update() {
    if (!overview || (graphYears.from == null && graphYears.unknown)) return display()
    if (pending) return
    pending = true
    const range = { ...graphYears }
    const revision = catalogSection.revision
    try {
      const result = await askIndex('filterSection', { revision, range })
      if (graph !== mountedGraph || revision !== sectionJob || !result) return
      pending = false
      if (range.from !== graphYears.from || range.to !== graphYears.to || range.unknown !== graphYears.unknown)
        return update()
      display(result)
    } catch {
      pending = false
      if (graph === mountedGraph && revision === sectionJob) toast(tr('This group could not be loaded.'))
    }
  }
  bindYears(main, bounds, graphYears, yearDisplay, update)
  update()
}
function drawSelection() {
  const node = activeNodes.find((n) => n.id === selected)
  const aside = $('.graph aside')
  if (!aside) return
  if (!node) {
    aside.textContent = tr('No titles match these years. Adjust the range or reset the years.')
    return
  }
  const related = similar(node, activeNodes).slice(0, 4)
  const reason = entryCount() ? ranked.find((x) => x.item.id === selected)?.reason : ''
  aside.innerHTML = sidebar(node, related, reason)
}
function focusTitle(id, back = false) {
  const t = item(id)
  if (!t) return
  if (page === 'graph' && !matchesYear(t.year, graphYears))
    return toast(tr('This title is outside the selected years.'))
  if (page !== 'graph' || !activeNodes.some((n) => n.id === id)) {
    if (!catalog.has(id) && !entries[id] && !fromList(id)) {
      lookup.set(id, { ...t, cluster: undefined })
      searched.add(id)
    }
    graphFormat = 'all'
    graphMode = 'personal'
    graphGroup = ''
    history = []
    sectionJob++
  } else if (selected && selected !== id && !back) history.push(selected)
  selected = id
  graphView = {}
  navigate('graph')
}

function navigate(key) {
  close()
  page = key
  render()
  window.scrollTo(0, 0)
}

function modal(name, body, wide = false) {
  if (view === 'search' && name !== 'search') {
    searchController?.abort()
    clearTimeout(searchTimer)
  }
  dialogToken++
  view = name
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML = btn('close', 'X', tr('Close'), 'icon close') + body
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function close() {
  view = ''
  parent = ''
  dialogToken++
  searchController?.abort()
  clearTimeout(searchTimer)
  dialog.close()
}
function showSettings() {
  modal(
    'settings',
    settings(
      region,
      account,
      entryCount(),
      progress,
      rawCount,
      indexSettings(),
      api.runtime.getManifest().version,
    ),
  )
}
async function backupNotes() {
  const owner = accountID
  const backup = await makeBackup(owner, await api.storage.sync.get(null))
  if (owner !== accountID) return
  if (!Object.keys(backup.notes).length) return toast(tr('No notes to save.'))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  a.download = 'Watch-Orbit-notes.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
async function restoreNotes(file) {
  if (!file || !accountID) return
  const owner = accountID
  try {
    if (file.size > 1024 * 1024) throw Error('Size limit exceeded')
    const records = await missingNotes(owner, await api.storage.sync.get(null), JSON.parse(await file.text()))
    if (accountID !== owner) return
    if (!Object.keys(records).length) return toast(tr('No missing notes.'))
    await api.storage.sync.set(records)
    toast(tr('Missing notes restored.'))
  } catch {
    toast(tr('Check the notes file, account and available sync storage.'))
  }
}
async function showDetails(id, expand = true) {
  const t = item(id)
  if (!t) return
  dialog.dataset.id = id
  const reason = entryCount() ? ranked.find((x) => x.item.id === id)?.reason : ''
  const draw = (title) =>
    modal(
      'details',
      details(
        title,
        entries[id],
        region,
        reason,
        similar(title, page === 'graph' ? activeNodes : titles())
          .filter((x) => !entries[x.item.id])
          .slice(0, 4),
        entries,
      ),
      true,
    )
  draw(t)
  if (expand && !t.description) {
    const token = dialogToken
    const source = fromList(id) ? membership : null
    try {
      const data = await fetchTitle(id, t.type)
      if (source) {
        if (source !== membership) return
        source.extras.set(id, data)
      } else storeTitle(data)
      if (dialogToken === token) draw(data)
    } catch {
      /* The rating and IMDb links work without additional metadata. */
    }
  }
}
function showNote(id) {
  if (!entries[id] || account !== 'ok') return toast(tr('Connect to IMDb to edit notes.'))
  parent = view
  oldAccount = accountID
  modal('note', note(item(id), entries[id]))
  $('#note').focus()
  notePreview()
}
function notePreview() {
  $('#note-tags').innerHTML = chips(noteTags($('#note').value))
}
async function saveNote(id, value) {
  if (!entries[id] || accountID !== oldAccount || account !== 'ok') return
  const key = profileKey(id)
  try {
    if (value) await api.storage.sync.set({ [key]: value })
    else await api.storage.sync.remove(key)
  } catch {
    let warning = $('#note-error')
    if (!warning) {
      warning = document.createElement('p')
      warning.id = 'note-error'
      $('.note').append(warning)
    }
    warning.textContent = tr('Note not saved. Check your browser sync storage.')
    return
  }
  entries[id].note = value
  if (atlas.ready) discover(false)
  const reopen = parent === 'details'
  close()
  render()
  if (reopen) showDetails(id, false)
  toast(value ? tr('Note saved · Recommendations updated') : tr('Note deleted'))
}
function search() {
  searchText = ''
  modal(
    'search',
    '<div class="body search"><h2 id="modal-heading">' +
      tr('Search movies and series') +
      '</h2><label class="input">' +
      I('Search', 19) +
      '<input autocomplete="off" type="search" id="search" placeholder="' +
      tr('Title, IMDb link or tt number') +
      '" aria-label="' +
      tr('Title, IMDb link or tt number') +
      '"></label><div id="results" aria-live="polite"></div></div>',
    true,
  )
  $('#search').focus()
  searchResults()
}
function searchList(results) {
  return results
    .map(
      (t) =>
        '<button class="result" data-act="' +
        (page === 'graph' ? 'focus:' : 'details:') +
        t.id +
        '"><span class="poster">' +
        poster(t) +
        '</span><span><b>' +
        esc(t.title) +
        '</b><small>' +
        [kind(t), t.year, ...t.genres.slice(0, 2).map(translate)].filter(Boolean).map(esc).join(' · ') +
        '</small></span>' +
        (entries[t.id] ? '<em>' + I('Star', 14, true) + entries[t.id].rating + '/10</em>' : '') +
        I('ChevronRight', 18) +
        '</button>',
    )
    .join('')
}
function searchResults() {
  clearTimeout(searchTimer)
  searchController?.abort()
  const query = searchText.trim(),
    out = $('#results')
  if (!query) {
    out.innerHTML =
      '<h3>' +
      (page === 'graph' ? tr('Choose a center') : tr('Explore')) +
      '</h3>' +
      searchList(ranked.slice(0, 6).map((x) => x.item))
    return
  }
  const matches = titles().filter((t) => t.title.toLowerCase().includes(query.toLowerCase()) || t.id === query)
  out.innerHTML = searchList(matches.slice(0, 5)) + '<p class="hint">' + tr('Searching …') + '</p>'
  searchController = new AbortController()
  const { signal } = searchController
  searchTimer = setTimeout(async () => {
    try {
      const indexed = atlas.ready ? askIndex('find', query).catch(() => []) : Promise.resolve([])
      const [remote, extra] = await Promise.all([searchTitles(query, signal).catch(() => null), indexed])
      if (signal.aborted) return
      if (!remote && !extra.length) throw Error(tr('Search is currently unavailable.'))
      const all = unique([...extra, ...(remote || []), ...matches])
      all.sort(
        (a, b) =>
          Number(b.title.toLowerCase() === query.toLowerCase()) -
          Number(a.title.toLowerCase() === query.toLowerCase()),
      )
      for (const t of all) if (!entries[t.id]) lookup.set(t.id, t)
      out.innerHTML = all.length ? searchList(all) : '<p>' + tr('No titles found.') + '</p>'
    } catch (error) {
      if (!signal.aborted) out.innerHTML = searchList(matches) + '<p>' + esc(error.message) + '</p>'
    }
    if (!signal.aborted)
      out.innerHTML +=
        '<div class="external">' +
        link('https://www.imdb.com/find/?s=tt&q=' + encodeURIComponent(query), tr('Search on IMDb')) +
        '</div>'
  }, 380)
}
const watchlistLabels = () => ({ any: tr('Any'), include: tr('On Watchlist'), exclude: tr('Not on Watchlist') })
const customLabels = () => ({ any: tr('Any'), include: tr('On this list'), exclude: tr('Not on this list') })
function listMessage(error) {
  if (error === 'partial') return tr('IMDb returned incomplete list data. No titles were assumed to be missing.')
  if (error === 'blocked' || error === 'authorization')
    return tr('IMDb denied list access. Check your sign-in on IMDb before trying again.')
  if (error === 'limit') return tr('IMDb is limiting list requests. Try again later.')
  if (error === 'unavailable') return tr('Choose an accessible list or clear the list filter.')
  return tr('Could not verify your IMDb lists. Try again later.')
}

const picker = (id, label, pairs, values = filters) =>
  '<label class="setting-row">' +
  label +
  '<select name="' +
  id +
  '">' +
  pairs
    .map(
      ([key, text]) =>
        '<option value="' +
        esc(key) +
        '" ' +
        (values[id] === key ? 'selected' : '') +
        '>' +
        esc(text) +
        '</option>',
    )
    .join('') +
  '</select></label>'
function customControls(error) {
  const owned = ownedLists(directory, accountID)
  const options = owned.map((list, i) => [
    list.id,
    owned.some((other) => other !== list && other.name === list.name)
      ? list.name + ' (' + (i + 1) + ')'
      : list.name,
  ])
  if (lists.listId && !owned.some((list) => list.id === lists.listId))
    options.push([lists.listId, tr('List unavailable')])
  const load = directory
    ? ''
    : '<div class="setting-row"><span>' +
      tr('Custom IMDb list') +
      '</span><button type="button" class="btn outline" data-act="loadLists">' +
      tr('Load my lists') +
      '</button></div>'
  const hint = error ? listMessage(error) : directory && !owned.length ? tr('No custom title lists found.') : ''
  return (
    load +
    (hint ? '<p class="hint" role="status">' + esc(hint) + '</p>' : '') +
    (options.length
      ? picker('listId', tr('Custom IMDb list'), [['', tr('Choose a list')], ...options], lists) +
        picker('custom', tr('List membership'), Object.entries(customLabels()), lists)
      : '')
  )
}
async function loadDirectory() {
  const owner = accountID
  const token = dialogToken
  const active = () => token === dialogToken && view === 'filter' && owner === accountID
  if (!owner || !active()) return
  const panel = $('#custom-lists')
  const button = panel.querySelector('button')
  button.disabled = true
  button.textContent = tr('Loading …')
  const result = await listSource(api, owner, null, active)
  if (!active() || accountChanged(result.error)) return
  directory = result.error ? null : { owner, lists: result.lists }
  panel.innerHTML = customControls(result.error)
  panel.querySelector('select,button')?.focus()
}
function showFilters() {
  modal(
    'filter',
    '<div class="body"><h2 id="modal-heading">' +
      tr('Filter recommendations') +
      '</h2><form id="filters">' +
      picker('rating', tr('Your IMDb rating'), Object.entries(ratingLabels())) +
      (account === 'ok'
        ? picker('watchlist', tr('IMDb Watchlist'), Object.entries(watchlistLabels()), lists) +
          '<div id="custom-lists">' +
          customControls() +
          '</div>' +
          '<p class="hint">' +
          tr('Watch Orbit reads selected lists from your signed-in IMDb account when you apply filters.') +
          '</p>'
        : '<p class="hint">' + tr('Connect to IMDb to filter by your Watchlist or your own lists.') + '</p>') +
      picker('genre', 'Genre', [
        ['', tr('All genres')],
        ...genres.map((g) => [g, translate(g)]).sort((a, b) => a[1].localeCompare(b[1], locale)),
      ]) +
      picker('year', tr('Release year'), [
        [0, tr('All years')],
        ...Array.from({ length: new Date().getFullYear() - 1887 }, (_, i) => {
          const year = new Date().getFullYear() - i
          return [year, year]
        }),
      ]) +
      picker('mins', tr('Runtime per movie or episode'), [
        [0, tr('Any')],
        ...runtimes.map((n) => [n, tr('Up to {n} min', { n })]),
      ]) +
      picker('score', tr('Catalog rating'), [
        [0, tr('Any')],
        ...scores.map((n) => [n, tr('At least {n} / 10', { n })]),
      ]) +
      servicePicker(region, services, offers) +
      '</form><div class="dialog-actions"><button class="text-btn" data-act="reset">' +
      tr('Reset') +
      '</button><button class="btn primary" data-act="apply">' +
      tr('Apply') +
      '</button></div></div>',
  )
}
let loadNumber = 0
async function expand(reset = false) {
  if (
    filters.rating === 'rated' ||
    listOnly() ||
    !membership ||
    (!reset && ranked.filter(available).length > limit + Number(slides.length > 0))
  ) {
    if (!reset) limit += 24
    render()
    return
  }
  if (reset) loadNumber = 0
  else loadNumber++
  const params = { genre: filters.genre, year: filters.year, page: loadNumber }
  loadingMore = true
  render()
  const jobs = requests(params)
  if (!filters.genre && !filters.year && groups.length) {
    const active = interest ? groups.filter((g) => g.id === interest) : groups
    jobs.push(
      runQueue(
        planQueries(active, item, loadNumber)
          .filter(([type]) => filters.format === 'all' || type === filters.format)
          .map(
            ([type, p]) =>
              () =>
                loadPage(type, p),
          ),
        () => true,
      ),
    )
  }
  const results = await Promise.allSettled(jobs)
  if (results.every((r) => r.status === 'rejected')) toast(tr('Could not load more titles.'))
  else if (results.every((r) => !r.value?.length)) toast(tr('No more results.'))
  loadingMore = false
  limit += reset ? 0 : 24
  if (page === 'home') render()
}
function saveFilters(personal = false) {
  if (personal) needsAccount = Boolean(interest || lists.watchlist !== 'any' || lists.custom !== 'any')
  const saved = { discovery: { version: 1, ...filters, services, needsAccount } }
  if (!ratingSelected) delete saved.discovery.rating
  if (accountID && personal) {
    const key = 'discover.' + accountID
    if (needsAccount || lists.listId) saved[key] = { interest, ...lists }
    else api.storage.local.remove(key).catch(() => toast(tr('Could not save your filters.')))
  }
  api.storage.local.set(saved).catch(() => toast(tr('Could not save your filters.')))
}
function resetFilter() {
  listJob++
  listStatus = ''
  filters = { ...filterDefaults }
  ratingSelected = false
  needsAccount = false
  services = restoreServices()
  interest = ''
  lists = restoreLists()
  membership = listFilter(directory, accountID, lists)
  const keys = ['discovery']
  if (accountID) keys.push('discover.' + accountID)
  api.storage.local.remove(keys).catch(() => toast(tr('Could not save your filters.')))
  limit = 24
  loadNumber = 0
  slide = 0
  close()
  render()
}
async function act(action) {
  const [op, key] = action.split(':')
  switch (op) {
    case 'backupNotes':
      return backupNotes()
    case 'restoreNotes':
      return document.getElementById('notes-file').click()
    case 'nav':
      if (key === 'graph' && !selected && slides[slide]) return focusTitle(slides[slide].item.id)
      return navigate(key)
    case 'details':
      if (view === 'search' && !fromList(key)) searched.add(key)
      return showDetails(key)
    case 'mode':
      return setScope(key)
    case 'graphType':
      return setScope(graphMode, key)
    case 'crumb':
      if (graphMode === 'all') return openSection(path.slice(0, Number(key)))
      return setScope('personal')
    case 'loadIndex':
      return loadIndex()
    case 'updateIndex':
      return loadIndex({ update: true })
    case 'cancelIndex': {
      const restore = atlas.ready && atlas.saved
      sectionJob++
      cancelIndex()
      indexPicks.clear()
      graphItems.clear()
      section = null
      refreshIndexUI()
      if (restore) return loadIndex({ automatic: true })
      return
    }
    case 'forgetIndex':
      sectionJob++
      await forgetIndex()
      indexPicks.clear()
      graphItems.clear()
      section = null
      graphMode = 'personal'
      render()
      showSettings()
      toast(tr('Full catalog removed'))
      return
    case 'focus':
      return focusTitle(key)
    case 'graphBack':
      return focusTitle(history.pop(), true)
    case 'note':
      return showNote(key)
    case 'submit':
      return saveNote(key, $('#note').value.trim())
    case 'clear':
      return saveNote(key, '')
    case 'hero':
      slide =
        key === 'next'
          ? (slide + 1) % slides.length
          : key === 'prev'
            ? (slide + slides.length - 1) % slides.length
            : Number(key)
      render()
      return
    case 'search':
      return search()
    case 'settings':
      return showSettings()
    case 'methods':
      return modal('methods', methodsHelp(page === 'graph'))
    case 'close':
      close()
      return
    case 'filter':
      return showFilters()
    case 'loadLists':
      return loadDirectory()
    case 'retryLists':
      return refreshLists(true)
    case 'reset':
      return resetFilter()
    case 'apply': {
      const form = new FormData($('#filters'))
      if (accountID && form.has('watchlist')) {
        const values = restoreLists(Object.fromEntries(form))
        if (values.custom !== 'any' && !values.listId) {
          const field = $('#filters [name=listId]')
          field.required = true
          field.reportValidity()
          return
        }
        lists = values
      }
      ratingSelected = true
      services = restoreServices({ enabled: services.enabled, providers: form.getAll('provider') })
      filters = {
        format: filters.format,
        rating: form.get('rating'),
        genre: form.get('genre'),
        score: Number(form.get('score')),
        mins: Number(form.get('mins')),
        year: Number(form.get('year')),
      }
      saveFilters(true)
      slide = 0
      limit = 24
      close()
      loadNumber = 0
      const applied = filters
      await refreshLists(true)
      if (membership && filters === applied) return expand(true)
      return
    }
    case 'interest':
      interest = key
      saveFilters(true)
      slide = 0
      limit = 24
      loadNumber = 0
      render()
      if (interest && !ranked.some(available)) return expand(true)
      return
    case 'checkIMDb':
      if (pending) return
      progress = null
      account = 'loading'
      render()
      if (view === 'settings') showSettings()
      return refreshAccount()
    case 'type':
      filters.format = key
      saveFilters()
      slide = 0
      limit = 24
      loadNumber = 0
      render()
      if (filters.genre || filters.year) await expand(true)
      return
    case 'more':
      return expand()
    case 'ratedMore':
      ratedLimit += 36
      showRatings()
      return
    case 'retry':
      return loadInitial()
    case 'openIMDb':
      returning = true
      return api.tabs.create({ url: accountURL })
    case 'random': {
      const options = ranked.filter(available).slice(0, 50)
      if (options.length) showDetails(options[Math.floor(Math.random() * options.length)].item.id)
      else toast(tr('No matches for your filters yet.'))
    }
  }
}
document.addEventListener('click', (e) => {
  if (e.target.closest('a[href^="https://www.imdb.com/"]')) returning = true
  const b = e.target.closest('[data-act]')
  if (b) act(b.dataset.act).catch(() => toast(tr('Unable to complete this action.')))
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !dialog.open && !e.target.matches('input,textarea,select')) {
    e.preventDefault()
    search()
  }
  if (e.key === 'Enter' && e.target.id === 'search') $('#results .result')?.click()
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    searchText = e.target.value
    searchResults()
  }
  if (e.target.id === 'note') notePreview()
  if (e.target.id === 'rated-search') {
    ratedQuery = e.target.value
    ratedLimit = 36
    showRatings()
  }
})
document.addEventListener('change', async (e) => {
  if (e.target.id === 'subscriptions') {
    services.enabled = e.target.checked
    saveFilters()
    limit = 24
    slide = 0
    render()
    $('#subscriptions')?.focus({ preventScroll: true })
    return
  }
  if (e.target.id === 'notes-file') {
    const file = e.target.files[0]
    e.target.value = ''
    return restoreNotes(file)
  }
  if (e.target.id === 'branch' && e.target.value !== '') return enterGroup(branches[Number(e.target.value)].label)
  if (e.target.id === 'language' && e.target.value !== language) {
    try {
      await api.storage.sync.set({ language: e.target.value })
      applyLanguage(e.target.value)
    } catch {
      toast(tr('Could not save your language.'))
    }
    return
  }
  if (e.target.id === 'region') {
    region = e.target.value
    if (page === 'home') render()
    try {
      await api.storage.sync.set({ region })
    } catch {
      toast(tr('Could not save your region.'))
    }
  }
  if (e.target.id === 'sort') {
    sort = e.target.value
    ratedLimit = 36
    showRatings()
  }
})
function applyLanguage(next) {
  if (next === language) return
  setLanguage(next)
  document.title = tr('Watch Orbit · Discover movies and series')
  generation++
  pages.clear()
  catalog.clear()
  graphGroup = ''
  graphView = {}
  if (view === 'settings') showSettings()
  if (graphMode === 'all' && atlas.ready) openSection([])
  loadInitial()
  discover()
}
api.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return
  if (changes.language && view !== 'note') applyLanguage(changes.language.newValue || 'en')
  if (changes.region) {
    region = changes.region.newValue || 'de'
    if (page === 'home') render()
    if (view === 'filter') showFilters()
  }
  let dirty = false
  for (const [key, change] of Object.entries(changes)) {
    const id = key.split('.').at(-1)
    if (entries[id] && key === profileKey(id)) {
      entries[id].note = change.newValue || ''
      dirty = true
    }
  }
  if (dirty && view !== 'note') {
    render()
    if (atlas.ready) discover(false)
  }
})
async function start() {
  const [prefs, local] = await Promise.all([
    api.storage.sync.get(['language', 'region']).catch(() => ({})),
    api.storage.local.get(['discovery', 'useAtlas']).catch(() => ({})),
  ])
  filters = restoreFilters(local.discovery)
  ratingSelected = local.discovery?.version === 1 && filters.rating === local.discovery.rating
  needsAccount = local.discovery?.version === 1 && local.discovery.needsAccount === true
  if (local.discovery?.version === 1) services = restoreServices(local.discovery.services)
  if (['de', 'ch', 'at'].includes(prefs.region)) region = prefs.region
  setLanguage(prefs.language)
  document.title = tr('Watch Orbit · Discover movies and series')
  loadInitial()
  refreshAccount()
  if (local.useAtlas) loadIndex({ automatic: true })
}
start()
