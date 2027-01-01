import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { readOwnRatings, loadAccount, asRatings, accountURL, accountErrors, ratingsPath } from '../src/imdb.js'
import { language, setLanguage } from '../src/i18n.js'
import { accountText, settings, masthead, decimal, kind, meta, card, note } from '../src/views.js'

function row(id, kind = 'movie') {
  return {
    node: {
      userRating: { value: 8, date: '2025-01-01T10:00:00Z' },
      title: {
        id: 'tt' + String(id).padStart(7, '0'),
        titleType: { id: kind, isEpisode: kind === 'tvEpisode', isSeries: kind === 'tvSeries' },
        titleText: { text: 'Test ' + id },
        genres: { genres: [{ text: 'Drama' }] },
        ratingsSummary: { aggregateRating: 7.4 },
        releaseYear: { year: 2001 },
      },
    },
  }
}
async function run(response, userId = 'ur98765432', options = {}) {
  const calls = []
  const updates = []
  const result = await runInNewContext('(' + readOwnRatings.toString() + ')(pattern)', {
    pattern: ratingsPath.source,
    location: new URL(options.path || accountURL, accountURL),
    browser: { runtime: { sendMessage: async (message) => updates.push(message) } },
    document: {
      getElementById: () => ({
        textContent:
          (typeof options.page === 'function' ? options.page() : options.page) ||
          JSON.stringify({
            props: { pageProps: { requestContext: { sidecar: { account: { userId } } } } },
          }),
      }),
    },
    AbortSignal,
    fetch: async (url, options) => {
      const { query, variables } = JSON.parse(options.body)
      calls.push({ query, variables, url, credentials: options.credentials })
      return response(variables, calls.length, query)
    },
  })
  return { calls, updates, ...result }
}
const ok = (total, edges, pageInfo) => Response.json({ data: { userRatings: { total, edges, pageInfo } } })

test('Do not fetch ratings without a verified session, even on a valid profile URL', async () => {
  for (const uid of [null, '', 'ur5/other', {}, 'p.example']) {
    const result = await run(
      () => {
        throw Error('Unexpected request')
      },
      uid,
      { path: '/user/ur00000001/ratings/' },
    )
    assert.equal(result.calls.length, 0)
    assert.equal(result.error, 'account')
  }
})
const alias = 'p.' + 'a'.repeat(26)
const aliasPath = '/de/user/' + alias + '/ratings/'
const sessionPage = (account) =>
  JSON.stringify({ props: { pageProps: { requestContext: { sidecar: { account } } } } })

test('Read localized public profile routes using only the signed-in numeric account', async () => {
  const userId = 'ur98765432'
  for (const account of [{ userId }, { userId, profileId: alias }]) {
    const result = await run(() => ok(1, [row(3)]), undefined, { path: aliasPath, page: sessionPage(account) })
    assert.equal(result.user, userId)
    assert.equal(result.calls.length, 1)
    assert.equal(result.calls[0].variables.user, userId)
    assert.equal(result.rows.length, 1)
  }
  for (const account of [
    null,
    {},
    { userId: alias },
    { userId, isLoggedIn: false },
    { userId, profileId: 'p.' + 'b'.repeat(26) },
  ]) {
    const result = await run(() => ok(0, []), undefined, { path: aliasPath, page: sessionPage(account) })
    assert.ok(result.error)
    assert.equal(result.calls.length, 0)
  }
  for (const path of [
    aliasPath.replace('p.', 'p-'),
    aliasPath.replace(alias, 'p.short'),
    aliasPath + 'reviews/',
    aliasPath.replace('ratings', 'watchlist'),
  ]) {
    const result = await run(() => ok(0, []), undefined, { path })
    assert.equal(result.error, 'redirect')
    assert.equal(result.calls.length, 0)
  }
})

test('Request only the signed-in user’s ratings with a read-only query', async () => {
  const result = await run(() => ok(2, [row(13), row(14, 'tvSeries')]))
  assert.equal(result.rows.length, 2)
  assert.equal(result.calls.length, 1)
  const { query, variables, url, credentials } = result.calls[0]
  assert.equal(url, 'https://api.graphql.imdb.com/')
  assert.equal(credentials, 'include')
  assert.equal(variables.user, 'ur98765432')
  assert.doesNotMatch(query, /mutation/)
  assert.equal(asRatings(result.rows)[1].item.type, 'series')
})
test('Collect 2,001 distinct ratings across nine pages', async () => {
  const rows = Array.from({ length: 2001 }, (_, i) => row(i))
  const result = await run(({ after, first }) => {
    const start = Number(after || 0),
      end = start + first
    return ok(rows.length, rows.slice(start, end), { endCursor: String(end), hasNextPage: end < rows.length })
  })
  assert.equal(result.rows.length, 2001)
  assert.equal(result.rows.at(-1).title.id, 'tt0002000')
  assert.equal(result.calls.length, 9)
  assert.deepEqual(
    result.updates.map((u) => u.loaded),
    [0, 250, 500, 750, 1000, 1250, 1500, 1750, 2000],
  )
})
test('Reject repeated cursors, missing or duplicate ratings and blocked responses', async () => {
  const repeated = await run(() => ok(503, [row(1)], { endCursor: 'cycle', hasNextPage: true }))
  assert.equal(repeated.error, 'partial')
  assert.ok(repeated.calls.length < 6)
  assert.equal((await run(() => ok(2, [row(1), row(1)]))).error, 'partial')
  assert.equal((await run(() => new Response(null, { status: 429 }))).error, 'limit')
  assert.equal(
    (
      await run(() => {
        throw Error('timeout')
      })
    ).error,
    'remote',
  )
  assert.equal((await run(() => ok(0, []))).rows.length, 0)
})
test('Fetch all ratings without pagination if the server does not support cursors', async () => {
  const rows = Array.from({ length: 301 }, (_, i) => row(i))
  const result = await run((v) =>
    'after' in v
      ? Response.json({ errors: [{ message: 'unknown argument after' }] })
      : ok(rows.length, rows.slice(0, v.first), { endCursor: 'next', hasNextPage: v.first < rows.length }),
  )
  assert.equal(result.rows.length, 301)
  assert.equal(result.calls.length, 3)
})
test('Exclude episodes, games and invalid ratings from movie results', () => {
  const rows = [row(1, 'tvEpisode'), row(2, 'videoGame'), row(3, 'tvMiniSeries'), row(4, 'short'), row(5)]
  rows.at(-1).node.userRating.value = 30
  assert.deepEqual(
    asRatings(rows.map((r) => r.node)).map((x) => x.item.type),
    ['series', 'movie'],
  )
})
test('Wait for the IMDb URL when Firefox reports an uninitialized tab as complete', async () => {
  let checks = 0
  const api = {
    permissions: { contains: async () => true },
    tabs: {
      create: async () => ({ id: 1 }),
      get: async () => ({ status: 'complete', url: ++checks === 1 ? undefined : accountURL }),
      remove: async () => {},
    },
    scripting: { executeScript: async () => [{ result: { user: 'ur12345678', rows: [] } }] },
  }
  assert.equal((await loadAccount(api)).user, 'ur12345678')
  assert.ok(checks >= 3)
})
test('Close the temporary tab unless the user took it over', async () => {
  const removed = []
  let active = false
  const api = {
    permissions: { contains: async () => true },
    tabs: {
      create: async (opts) => {
        assert.equal(opts.active, false)
        assert.equal(opts.url, accountURL)
        return { id: 123 }
      },
      get: async () => ({ active, status: 'complete', url: accountURL }),
      remove: async (id) => removed.push(id),
    },
    scripting: { executeScript: async () => [{ result: { user: 'ur12345678', rows: [] } }] },
  }
  assert.equal((await loadAccount(api)).ratings.length, 0)
  active = true
  await loadAccount(api)
  assert.deepEqual(removed, [123])
  api.permissions.contains = async () => false
  assert.equal((await loadAccount(api)).error, 'permission')
})

test('Reject mismatched profiles, invalid sessions and account changes', async () => {
  for (const options of [
    { path: '/de/user/ur11111111/ratings/' },
    { path: 'https://www.imdb.com.example.org/list/ratings/' },
    { path: '/title/tt1234567/' },
    { page: '{broken' },
    { page: JSON.stringify({ props: { pageProps: { userId: 'ur98765432' } } }) },
  ]) {
    const result = await run(() => ok(0, []), undefined, options)
    assert.ok(result.error)
    assert.equal(result.calls.length, 0)
  }
  let userId = 'ur98765432'
  const result = await run(
    () => {
      userId = 'ur11111111'
      return ok(1, [row(1)])
    },
    undefined,
    {
      page: () =>
        JSON.stringify({ props: { pageProps: { requestContext: { sidecar: { account: { userId } } } } } }),
    },
  )
  assert.equal(result.error, 'account')
  assert.equal(result.rows, undefined)
})

test('Reject incomplete records, changing totals and missing ratings', async () => {
  const missingRating = row(2)
  missingRating.node.userRating.value = null
  const missingTitle = row(3)
  missingTitle.node.title.titleText = null
  for (const invalid of [null, { node: null }, missingRating, missingTitle]) {
    const result = await run(() => ok(2, [row(1), invalid]))
    assert.equal(result.error, 'partial')
    assert.equal(result.rows, undefined)
  }
  const result = await run(({ after }) =>
    after ? ok(3, [row(2), row(3)]) : ok(2, [row(1)], { endCursor: 'next', hasNextPage: true }),
  )
  assert.equal(result.error, 'partial')
})

test('Distinguish blocked requests, rate limits, timeouts and network errors', async () => {
  for (const [expected, response] of [
    ['authorization', () => new Response(null, { status: 401 })],
    ['authorization', () => Response.json({ errors: [{ extensions: { code: 'UNAUTHENTICATED' } }] })],
    ['blocked', () => new Response(null, { status: 403 })],
    ['blocked', () => new Response('<html>', { headers: { 'content-type': 'text/html' } })],
    ['limit', () => Response.json({ errors: [{ extensions: { code: 'RATE_LIMITED' } }] })],
    ['timeout', () => Promise.reject(new DOMException('timeout', 'TimeoutError'))],
    ['network', () => Promise.reject(new TypeError('NetworkError'))],
  ]) {
    const result = await run(response)
    assert.equal(result.error, expected)
    assert.equal(result.calls.length, 1)
  }
})

test('Support smaller pages and string cursors without importing duplicates', async () => {
  const result = await run(({ first, after }, n, query) => {
    if (first > 100) return Response.json({ errors: [{ message: 'first exceeds maximum 100' }] })
    if (!after) return ok(2, [row(1)], { endCursor: 'next', hasNextPage: true })
    if (!query.includes('$after:String!'))
      return Response.json({ errors: [{ message: 'Variable after expects String' }] })
    return ok(2, [row(2)])
  })
  assert.equal(result.calls.length, 4)
  assert.equal(result.rows.length, 2)
})

test('Fall back to the original query if runtime, cast or directors are unavailable', async () => {
  const movie = row(1)
  const credit = (id, text) => ({ category: { id }, credits: [{ name: { nameText: { text } } }] })
  movie.node.title.principalCredits = [credit('director', 'Jane'), credit('cast', 'Alex'), credit('cast', 'Alex')]
  movie.node.title.runtime = { seconds: 7470 }
  const [{ item }] = asRatings([movie.node])
  assert.deepEqual(item.cast, ['Alex'])
  assert.deepEqual(item.directors, ['Jane'])
  assert.equal(item.runtime, 125)
  const result = await run((v, n, query) =>
    query.includes('principalCredits')
      ? Response.json({ errors: [{ message: 'Field principalCredits not available' }] }, { status: 400 })
      : ok(1, [row(1)]),
  )
  assert.equal(result.calls.length, 2)
  assert.equal(result.rows.length, 1)
  assert.deepEqual(asRatings(result.rows)[0].item.genres, ['Drama'])
})

function tabSession(path = '/de/user/ur98765432/ratings/?ref_=test') {
  const removed = []
  const listeners = new Set()
  const event = () => {
    let active
    return {
      addListener: (listener) => {
        listeners.add(listener)
        active = listener
      },
      removeListener: (listener) => {
        listeners.delete(listener)
        active = null
      },
      emit: (...args) => active?.(...args),
    }
  }
  const tab = { id: 123, active: false, status: 'complete', url: new URL(path, accountURL).href }
  const api = {
    permissions: { contains: async () => true },
    runtime: { onMessage: event() },
    tabs: {
      onActivated: event(),
      create: async () => tab,
      get: async () => tab,
      remove: async (id) => removed.push(id),
    },
    scripting: { executeScript: async () => [{ result: { user: 'ur98765432', rows: [] } }] },
  }
  return { tab, api, listeners, removed }
}

test('Close localized IMDb tabs and keep unrelated or user-controlled tabs open', async () => {
  for (const path of [
    aliasPath,
    '/user/' + alias + '/ratings?ref_=test',
    '/de/user/ur98765432/ratings?ref_=test',
    '/fr-FR/list/ratings/',
    '/pt_BR/user/ur98765432/ratings/',
  ]) {
    const session = tabSession(path)
    const result = await run(() => ok(0, []), undefined, { path })
    assert.equal(result.user, 'ur98765432')
    assert.equal((await loadAccount(session.api)).total, 0)
    assert.deepEqual(session.removed, [123])
  }
  const login = tabSession('/de/registration/signin/')
  assert.equal((await loadAccount(login.api)).error, 'login')
  assert.deepEqual(login.removed, [123])
  const other = tabSession('/de/title/tt1234567/')
  assert.equal((await loadAccount(other.api)).error, 'redirect')
  assert.deepEqual(other.removed, [])
  const active = tabSession()
  active.api.scripting.executeScript = async () => {
    active.api.tabs.onActivated.emit({ tabId: 123 })
    active.api.tabs.onActivated.emit({ tabId: 321 })
    return [{ result: { error: 'network' } }]
  }
  assert.equal((await loadAccount(active.api)).error, 'network')
  assert.deepEqual(active.removed, [])
  assert.equal(active.listeners.size, 0)
})

test('A missing session is distinct from a rejected request or a sign-in redirect', async () => {
  for (const account of [null, { isLoggedIn: false, userId: 'ur98765432' }]) {
    const page = JSON.stringify({ props: { pageProps: { requestContext: { sidecar: { account } } } } })
    const result = await run(() => ok(0, []), undefined, { page })
    assert.equal(result.error, 'session')
    assert.equal(result.calls.length, 0)
  }
  for (const status of ['authorization', 'session', 'redirect', 'account']) {
    assert.match(masthead('home', status, 0), /connection-label">Check</)
    assert.doesNotMatch(settings('de', status, 0), /Sign in to IMDb/)
  }
})

test('Reuse only a ratings tab in the current window and context without closing it', async () => {
  const { api, tab, removed } = tabSession(aliasPath)
  const current = { windowId: 7, cookieStoreId: 'default' }
  const existing = { ...tab, ...current }
  let created = 0
  api.tabs.getCurrent = async () => current
  api.tabs.create = async () => {
    created++
    return tab
  }
  api.tabs.query = async ({ windowId, url }) => {
    assert.equal(windowId, 7)
    assert.equal(url, 'https://www.imdb.com/*ratings*')
    return [
      { ...existing, id: 21, cookieStoreId: 'other' },
      { ...existing, id: 22, discarded: true },
      { ...existing, id: 23, url: 'https://www.imdb.com/title/tt0816692/ratings/' },
      { ...existing, id: 24 },
      existing,
    ]
  }
  api.scripting.executeScript = async ({ target, args }) => {
    if (target.tabId === 24) throw Error('Frame with ID 0 is showing error page')
    assert.equal(target.tabId, existing.id)
    if (!args) return [{ result: true }]
    assert.deepEqual(args, [ratingsPath.source, true])
    return [{ result: { user: 'ur123', rows: [] } }]
  }
  assert.equal((await loadAccount(api)).total, 0)
  assert.equal(created, 0)
  assert.deepEqual(removed, [])
})

test('Recheck an existing tab against the current session before sending a ratings query', async () => {
  for (const [fresh, error] of [
    [null, 'session'],
    [{ userId: 'ur999' }, 'account'],
    [{ userId: 'ur123' }, undefined],
  ]) {
    const calls = []
    const result = await runInNewContext('(' + readOwnRatings.toString() + ')(pattern, true)', {
      pattern: ratingsPath.source,
      location: new URL(aliasPath, accountURL),
      document: { getElementById: () => ({ textContent: sessionPage({ userId: 'ur123' }) }) },
      DOMParser: class {
        parseFromString(text) {
          return { getElementById: () => ({ textContent: text }) }
        }
      },
      URL,
      AbortSignal,
      fetch: async (url, opts) => {
        calls.push(url)
        if (url === '/list/ratings/') {
          assert.equal(opts.mode, 'same-origin')
          assert.equal(opts.cache, 'no-store')
          return { ok: true, url: accountURL, text: async () => sessionPage(fresh) }
        }
        return ok(0, [])
      },
    })
    assert.equal(result.error, error)
    assert.equal(calls.length, error ? 1 : 2)
    assert.equal(calls[0], '/list/ratings/')
  }
})

test('Allow a delayed handoff to a verified ratings page without opening another tab', async () => {
  const { api, tab, removed } = tabSession('/list/ratings/')
  let attempts = 0
  api.scripting.executeScript = async ({ target }) => {
    assert.equal(target.tabId, tab.id)
    if (++attempts === 1) {
      tab.url = new URL('/user/ur98765432/ratings/', accountURL).href
      return [{ result: { error: 'session' } }]
    }
    return [{ result: { user: 'ur98765432', rows: [row(1).node] } }]
  }
  assert.equal((await loadAccount(api)).total, 1)
  assert.equal(attempts, 2)
  assert.deepEqual(removed, [tab.id])
})

test('Never reissue a rejected request or recheck a tab the user took over', async () => {
  for (const error of ['authorization', 'blocked', 'limit', 'account', 'session']) {
    const { api, removed, listeners } = tabSession()
    let attempts = 0
    api.scripting.executeScript = async () => {
      attempts++
      if (error === 'session') api.tabs.onActivated.emit({ tabId: 123 })
      return [{ result: { error } }]
    }
    assert.equal((await loadAccount(api)).error, error)
    assert.equal(attempts, 1)
    assert.equal(listeners.size, 0)
    assert.deepEqual(removed, error === 'session' ? [] : [123])
  }
})

test('Accept progress only from the main frame of the temporary tab and include episodes in the total', async () => {
  const { api, tab, listeners } = tabSession()
  const progress = []
  api.scripting.executeScript = async () => {
    const message = { type: 'orbit.imdb.progress', loaded: 1, total: 2 }
    api.runtime.onMessage.emit(message, { tab: { id: 321 }, frameId: 0 })
    api.runtime.onMessage.emit(message, { tab, frameId: 2 })
    api.runtime.onMessage.emit({ ...message, loaded: 3 }, { tab, frameId: 0 })
    api.runtime.onMessage.emit(message, { tab, frameId: 0 })
    return [{ result: { user: 'ur98765432', rows: [row(1).node, row(2, 'tvEpisode').node] } }]
  }
  const result = await loadAccount(api, (update) => progress.push(update))
  assert.equal(result.total, 2)
  assert.equal(result.ratings.length, 1)
  assert.deepEqual(
    progress.map((u) => u.phase),
    ['opening', 'checking', 'ratings', 'ratings'],
  )
  assert.equal(progress[2].loaded, 1)
  assert.equal(progress[3].loaded, 2)
  assert.equal(listeners.size, 0)
})

test('Report closed tabs immediately and remove listeners', async () => {
  const { api, listeners, removed } = tabSession()
  api.tabs.get = async () => {
    throw Error('tab closed')
  }
  assert.equal((await loadAccount(api)).error, 'closed')
  assert.equal(listeners.size, 0)
  assert.deepEqual(removed, [])
})

test('Do not query IMDb when it displays a verification page', async () => {
  const result = await runInNewContext('(' + readOwnRatings.toString() + ')(pattern)', {
    pattern: ratingsPath.source,
    location: new URL(accountURL),
    document: {
      getElementById: () => null,
      querySelector: (selector) => (selector.includes('#challenge-container') ? {} : null),
    },
  })
  assert.equal(result.error, 'blocked')
})

test('Settings, navigation and IMDb status messages follow the selected language without reloading', () => {
  assert.equal(language, 'en')
  const originalErrors = { ...accountErrors }
  const preferences = () => settings('at', 'login', 0)
  const header = () => masthead('home', 'ok', 1234)
  const progress = () => accountText('loading', 0, { phase: 'ratings', loaded: 250, total: 1200 })
  assert.match(
    preferences(),
    /<label for="language">Language<\/label><select id="language"><option value="en" selected>English<\/option>/,
  )
  assert.ok(preferences().indexOf('id="language"') < preferences().indexOf('id="region"'))
  assert.match(preferences(), /value="at" selected>Austria/)
  assert.match(preferences(), /Sign in to IMDb/)
  assert.match(header(), /Discover.*Ratings.*Universe.*1,234 titles/)
  assert.match(progress(), /250 of 1,200 IMDb ratings/)
  assert.equal(kind({ type: 'movie' }), 'Movie')
  assert.equal(kind({ type: 'series' }), 'Series')
  assert.equal(decimal(7.5), '7.5')
  const series = { type: 'series', runtime: 45, genres: [] }
  assert.match(meta(series), /45 min\/episode/)
  try {
    setLanguage('de')
    assert.match(preferences(), /<label for="language">Sprache<\/label>/)
    assert.match(preferences(), /value="de" selected>Deutsch/)
    assert.match(preferences(), /value="at" selected>Österreich/)
    assert.match(preferences(), /Melde dich bei IMDb/)
    assert.match(header(), /Entdecken.*Bewertungen.*Filmkosmos.*1\.234 Titel/)
    assert.match(progress(), /250 von 1\.200 IMDb-Bewertungen/)
    assert.equal(kind({ type: 'movie' }), 'Film')
    assert.equal(kind(series), 'Serie')
    assert.equal(decimal(7.5), '7,5')
    assert.match(meta(series), /45 Min\.\/Folge/)
    for (const [code, message] of Object.entries(originalErrors)) {
      assert.notEqual(accountErrors[code], message)
      assert.equal(accountText(code), accountErrors[code])
    }
  } finally {
    setLanguage('en')
  }
  assert.deepEqual({ ...accountErrors }, originalErrors)
  assert.match(preferences(), /Sign in to IMDb/)
})

test('Localized labels escape titles, notes and attribute values exactly once', () => {
  const title = { id: 'tt1234567', type: 'movie', title: 'A & "B" <script>' }
  const entry = { rating: 8, note: '</textarea><script>' }
  for (const lang of ['en', 'de']) {
    try {
      setLanguage(lang)
      const html = card(title, {}) + note(title, entry)
      assert.match(html, /A &amp; &quot;B&quot; &lt;script&gt;/)
      assert.match(html, /&lt;\/textarea&gt;&lt;script&gt;/)
      assert.doesNotMatch(html, /<script\b/i)
      assert.doesNotMatch(html, /&amp;amp;|\{title\}|\{rating\}/)
    } finally {
      setLanguage('en')
    }
  }
})
