import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { accountURL, ratingsPath } from '../src/imdb.js'
import { readListPage, collectLists, listSource } from '../src/imdb-lists.js'
import { restoreLists, listFilter } from '../src/membership.js'
import { listResponse, list, connection, title } from './list-fixture.mjs'

const owner = 'ur12345678'
const watch = restoreLists({ watchlist: 'include' })
const both = restoreLists({ ...watch, custom: 'exclude', listId: 'ls2' })

test('Only selected sources are read, and only the viewer directory can authorize a custom list', async () => {
  let calls = []
  const request = async (query, vars) => {
    assert.match(query, /^query Orbit/)
    assert.doesNotMatch(query, /mutation|listOwnerUserId|userId:/)
    calls.push(query.split('(')[0])
    return listResponse(owner, query, vars)
  }
  await collectLists(owner, restoreLists(), request)
  assert.equal(calls.length, 0)
  const directory = await collectLists(owner, null, request)
  assert.equal(directory.lists.length, 2)
  assert.deepEqual(calls, ['query OrbitDirectory', 'query OrbitDirectory'])
  calls = []
  const src = await collectLists(owner, watch, request)
  assert.deepEqual(calls, ['query OrbitWatchlist', 'query OrbitWatchlist'])
  assert.deepEqual(
    [...listFilter(src, owner, watch).extras.values()].map((t) => t.type),
    ['movie', 'series'],
  )
  const all = await collectLists(owner, both, request)
  const match = listFilter(all, owner, both)
  assert.equal(match.allows('tt5000000'), false)
  assert.equal(match.allows('tt5000001'), true)
  assert.equal(match.allows('tt9000000'), false)
  calls = []
  await assert.rejects(collectLists(owner, { ...both, listId: 'ls99' }, request), /unavailable/)
  assert.equal(calls.length, 2)
})

test('Deny mismatching sources, invalid pages and duplicate list IDs', async () => {
  for (const change of [
    { author: { userId: 'ur99' } },
    { listType: { id: 'PEOPLE' } },
    { listClass: { id: 'WATCH_LIST' } },
    { id: 'invalid' },
    { name: null },
  ]) {
    const row = { ...list(owner, 'ls1'), ...change }
    await assert.rejects(collectLists(owner, null, async () => ({ lists: connection([row]) })))
  }
  const row = list(owner, 'ls1')
  await assert.rejects(
    collectLists(owner, null, async () => ({ lists: connection([row, row]) })),
    /partial/,
  )
  await assert.rejects(
    collectLists(owner, both, async (q, vars) => {
      const data = listResponse(owner, q, vars)
      if (data.list) data.list.id = 'ls1'
      return data
    }),
    /partial/,
  )
})

test('An absent or incomplete Watchlist is unknown, even when excluding members', async () => {
  const read = (predefinedList) =>
    collectLists(owner, restoreLists({ watchlist: 'exclude' }), async () => ({ predefinedList }))
  const good = list(owner, 'ls3', true)
  const one = { listItem: title('tt5000000') }
  for (const items of [
    null,
    connection([], { total: 1 }),
    connection([one], { total: 2 }),
    connection([one], { next: 'again' }),
    { ...connection([one]), isPaginationDirty: true },
    connection([null]),
    connection([{ listItem: null }]),
    connection([{ listItem: { id: 'tt5000000' } }]),
    { ...connection([one]), pageInfo: null },
  ])
    await assert.rejects(read({ ...good, items }))
  await assert.rejects(read(null), /unavailable/)
  const empty = await read({ ...good, items: connection([]) })
  assert.ok(listFilter(empty, owner, restoreLists({ watchlist: 'exclude' })).allows('tt5000000'))
  const mixed = await read({
    ...good,
    items: connection([one, one, { listItem: title('tt5000001', 'tvEpisode') }]),
  })
  assert.equal(listFilter(mixed, owner, watch).extras.size, 1)
})

test('No incomplete snapshot on cursor loops, owner, revision, count or page changes', async () => {
  for (const change of [
    (row) => (row.id = 'ls4'),
    (row) => (row.author.userId = 'ur23'),
    (row) => (row.lastModifiedDate = 'changed'),
    (row) => (row.items.total = 4),
    (row) => (row.items.edges[0].cursor = '1'),
    (row) => (row.items.isPaginationDirty = true),
    (row) => (row.items.pageInfo.endCursor = ''),
    (row) => (row.items.pageInfo.endCursor = 'repeat'),
  ]) {
    let count = 0
    await assert.rejects(
      collectLists(owner, watch, async () => {
        const row = list(owner, 'ls3', true)
        row.items = connection([{ listItem: title('tt5000000') }], { total: 3, next: 'repeat', offset: count })
        if (++count === 2) change(row)
        if (count > 2) throw Error('Unexpected third page')
        return { predefinedList: row }
      }),
      /partial|account/,
    )
  }
})

async function injected({ account = { userId: owner }, url = accountURL, challenge = false, respond } = {}) {
  let requests = 0
  const viewer = { account }
  const result = await runInNewContext(
    '(' + readListPage.toString() + ')(owner,pattern,"query OrbitDirectory {}",{})',
    {
      owner,
      pattern: ratingsPath.source,
      location: new URL(url),
      document: {
        querySelector: () => challenge,
        getElementById: () => ({
          textContent: JSON.stringify({ props: { pageProps: { requestContext: { sidecar: viewer } } } }),
        }),
      },
      AbortSignal,
      fetch: async (target, options) => {
        requests++
        assert.equal(target, 'https://api.graphql.imdb.com/')
        assert.equal(options.credentials, 'include')
        assert.equal(options.redirect, 'error')
        assert.equal(options.cache, 'no-store')
        return respond(viewer)
      },
    },
  )
  return { requests, error: result.error, data: result.data }
}
test('Injected reader confirms the signed-in session before and after each request', async () => {
  for (const options of [
    { account: null },
    { account: { userId: owner, isLoggedIn: false } },
    { account: { userId: 'ur12' } },
    { url: 'https://www.imdb.com/user/ur12/ratings/' },
    { url: 'https://example.com/list/ratings/' },
    { challenge: true },
    {
      url: 'https://www.imdb.com/user/p.' + 'a'.repeat(26) + '/ratings/',
      account: { userId: owner, profileId: 'other' },
    },
  ]) {
    const result = await injected(options)
    assert.equal(result.requests, 0)
    assert.ok(result.error)
  }
  const changed = await injected({
    respond: (viewer) => {
      viewer.account = null
      return Response.json({ data: { lists: {} } })
    },
  })
  assert.equal(changed.error, 'session')
  assert.equal(changed.data, undefined)
  const ok = await injected({ respond: () => Response.json({ data: { lists: { total: 0 } } }) })
  assert.equal(ok.data.lists.total, 0)
})
test('No fallback on authorization errors, challenges, throttling or GraphQL errors', async () => {
  for (const [response, error] of [
    [new Response('', { status: 401 }), 'authorization'],
    [new Response('', { status: 403 }), 'blocked'],
    [new Response('', { status: 429 }), 'limit'],
    [new Response('', { headers: { 'content-type': 'text/html' } }), 'blocked'],
    [Response.json({ errors: [{}], data: { lists: {} } }), 'partial'],
  ]) {
    const result = await injected({ respond: () => response })
    assert.equal(result.error, error)
    assert.equal(result.requests, 1)
    assert.equal(result.data, undefined)
  }
})
test('Cancel an obsolete operation and never close a tab taken over by the viewer', async () => {
  for (const takeover of [false, true]) {
    const tab = { id: 5, url: accountURL, status: 'complete', active: false }
    let activate,
      removed = 0,
      active = true
    const api = {
      permissions: { contains: async () => true },
      tabs: {
        create: async () => tab,
        get: async () => tab,
        remove: async () => removed++,
        onActivated: { addListener: (fn) => (activate = fn), removeListener: () => {} },
      },
      scripting: {
        executeScript: async () => {
          if (takeover) activate({ tabId: tab.id })
          else active = false
          return [{ result: { data: {} } }]
        },
      },
    }
    const result = await listSource(api, owner, watch, () => active)
    assert.equal(result.error, 'cancelled')
    assert.equal(removed, takeover ? 0 : 1)
  }
})
