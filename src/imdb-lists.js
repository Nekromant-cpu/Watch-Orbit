import { accountURL, ratingsPath } from './imdb.js'
import { isId } from './catalog.js'

// Only read the current viewer's directory. Supplying a profile ID here would
// select the public view and omit private lists.
const identity = 'id author { userId } listType { id } listClass { id }'
const directoryQuery = `query OrbitDirectory($after: ID) {
  lists(first: 50, after: $after, filter: {classTypes: [LIST], listElementType: TITLES}) {
    total pageInfo { hasNextPage endCursor }
    edges { node { ${identity} name { originalText } } }
  }
}`
const fields = `${identity} lastModifiedDate
  items(first: 100, after: $after) {
    total isPaginationDirty pageInfo { hasNextPage endCursor }
    edges { cursor node { listItem { ... on Title {
      id titleText { text } titleType { id isSeries isEpisode }
      releaseYear { year } genres { genres { text } }
      ratingsSummary { aggregateRating } runtime { seconds }
    } } } }
  }`
const watchQuery = `query OrbitWatchlist($after: ID) {
  predefinedList(classType: WATCH_LIST) { ${fields} }
}`
const customQuery = `query OrbitCustomList($id: ID!, $after: ID) {
  list(id: $id) { ${fields} }
}`

// Serialized by scripting.executeScript in a fresh background tab. Never read
// cookies or accept an account ID from a URL. Check the document on both sides
// of every request, including the final page.
export async function readListPage(owner, pattern, query, variables) {
  const path = location.pathname
  function check() {
    const route = path.match(new RegExp(pattern, 'i'))
    if (!route || location.origin !== 'https://www.imdb.com' || location.pathname !== path) return 'redirect'
    if (document.querySelector('#challenge-container, form[action*="captcha"], iframe[src*="captcha"]'))
      return 'blocked'
    const raw = document.getElementById('__NEXT_DATA__')?.textContent
    if (!raw) return 'account'
    const account = JSON.parse(raw).props?.pageProps?.requestContext?.sidecar?.account
    if (!account || account.isLoggedIn === false) return 'session'
    if (
      !/^ur\d{1,14}$/.test(owner) ||
      account.userId !== owner ||
      (route[1] && route[1] !== owner) ||
      (route[2] && account.profileId != null && route[2] !== account.profileId)
    )
      return 'account'
    return ''
  }
  try {
    if (document.readyState === 'loading')
      await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
    let error = check()
    if (error) return { error }
    const response = await fetch('https://api.graphql.imdb.com/', {
      method: 'POST',
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(16000),
      headers: {
        'content-type': 'application/json',
        'x-imdb-client-name': 'imdb-web-next',
        'x-imdb-user-country': 'DE',
        'x-imdb-user-language': 'en-US',
      },
      body: JSON.stringify({ query, variables }),
    })
    if (response.status === 401) return { error: 'authorization' }
    if (response.status === 429) return { error: 'limit' }
    if (response.status === 403 || response.headers.get('content-type')?.includes('text/html'))
      return { error: 'blocked' }
    if (!response.ok) return { error: 'remote' }
    const result = await response.json()
    error = check()
    if (error) return { error }
    if (!result?.data || result.errors?.length) return { error: 'partial' }
    return { data: result.data }
  } catch {
    return { error: 'remote' }
  }
}

const listId = (id) => typeof id === 'string' && /^ls\d{1,20}$/.test(id)
function titleItem(t) {
  const type = t?.titleType
  if (!isId(t?.id) || typeof t.titleText?.text !== 'string' || !t.titleText.text.trim() || !type?.id)
    throw Error('partial')
  if (
    type.isEpisode ||
    (!type.isSeries &&
      !['movie', 'short', 'tvMovie', 'tvShort', 'tvSpecial', 'video', 'tvSeries', 'tvMiniSeries'].includes(
        type.id,
      ))
  )
    return null
  return {
    id: t.id,
    title: t.titleText.text,
    type: type.isSeries || ['tvSeries', 'tvMiniSeries'].includes(type.id) ? 'series' : 'movie',
    year: Number(t.releaseYear?.year) || 0,
    genres: [
      ...new Set((t.genres?.genres || []).map((g) => g?.text).filter((text) => typeof text === 'string' && text)),
    ],
    runtime: Number.isFinite(t.runtime?.seconds) ? Math.max(0, Math.round(t.runtime.seconds / 60)) : 0,
    score: Number(t.ratingsSummary?.aggregateRating) || 0,
    description: '',
    cast: [],
    directors: [],
  }
}

function verifyList(list, owner, watch) {
  if (!list || !listId(list.id)) throw Error('unavailable')
  if (!list.author?.userId) throw Error('unavailable')
  if (list.author.userId !== owner) throw Error('account')
  if (list.listClass?.id !== (watch ? 'WATCH_LIST' : 'LIST') || list.listType?.id !== 'TITLES')
    throw Error('unavailable')
}

async function pages(request, collect) {
  const cursors = new Set()
  let total,
    after = null,
    count = 0
  for (;;) {
    const connection = await request(after)
    if (
      !Array.isArray(connection?.edges) ||
      !Number.isSafeInteger(connection.total) ||
      connection.total < 0 ||
      connection.isPaginationDirty
    )
      throw Error('partial')
    total ??= connection.total
    count += connection.edges.length
    const info = connection.pageInfo
    const more = count < total
    if (
      total !== connection.total ||
      count > total ||
      (!connection.edges.length && total) ||
      info?.hasNextPage !== more
    )
      throw Error('partial')
    collect(connection.edges)
    if (!info.hasNextPage) return
    after = info.endCursor
    if (!after || typeof after !== 'string' || cursors.has(after)) throw Error('partial')
    cursors.add(after)
  }
}

export async function collectLists(owner, selection, request) {
  const lists = new Map(),
    snapshots = new Map()
  const directory = !selection || selection.custom !== 'any'
  if (directory) {
    await pages(
      async (after) => (await request(directoryQuery, { after })).lists,
      (edges) => {
        for (const { node } of edges) {
          verifyList(node, owner, false)
          const name = node.name?.originalText
          if (typeof name !== 'string' || !name.trim() || lists.has(node.id)) throw Error('partial')
          lists.set(node.id, { id: node.id, name, owner, kind: 'titles', accessible: true })
        }
      },
    )
  }
  if (selection?.custom && selection.custom !== 'any' && !lists.has(selection.listId)) throw Error('unavailable')
  async function load(id) {
    const watch = id === 'watchlist'
    const items = new Map(),
      seen = new Set()
    let version
    await pages(
      async (after) => {
        const row = watch
          ? (await request(watchQuery, { after })).predefinedList
          : (await request(customQuery, { after, id })).list
        verifyList(row, owner, watch)
        const revision = row.id + ':' + row.lastModifiedDate
        version ??= revision
        if ((!watch && row.id !== id) || revision !== version) throw Error('partial')
        return row.items
      },
      (edges) => {
        for (const { cursor, node } of edges) {
          // IMDb can contain duplicate titles. A repeated edge is a broken page.
          if (typeof cursor !== 'string' || !cursor || seen.has(cursor)) throw Error('partial')
          seen.add(cursor)
          const title = titleItem(node?.listItem)
          if (title) items.set(title.id, title)
        }
      },
    )
    snapshots.set(id, { id, owner, complete: true, pages: [[...items.values()]] })
  }
  if (selection && selection.watchlist !== 'any') await load('watchlist')
  if (selection && selection.custom !== 'any') await load(selection.listId)
  return { owner, lists: directory ? [...lists.values()] : null, read: (id) => snapshots.get(id) }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
function isRatings(url) {
  return url?.startsWith('https://www.imdb.com/') && ratingsPath.test(new URL(url).pathname)
}
function signedOut(url) {
  return (
    url?.startsWith('https://www.imdb.com/') &&
    /^\/(?:[a-z]{2}(?:[-_][a-z]{2,4})?\/)?(?:registration|ap\/signin|signin|sign-in)(?:\/|$)/i.test(
      new URL(url).pathname,
    )
  )
}

// Own this tab only until the user activates or navigates it. A new tab gives
// each operation a fresh sign-in check without disturbing an existing IMDb tab.
export async function listSource(api, owner, selection = null, active = () => true) {
  if (!/^ur\d{1,14}$/.test(owner)) return { error: 'account' }
  let id,
    taken = false
  const activate = (event) => {
    if (event.tabId === id) taken = true
  }
  try {
    if (!(await api.permissions.contains({ origins: ['https://www.imdb.com/*'] }))) return { error: 'permission' }
    if (!active()) return { error: 'cancelled' }
    const tab = await api.tabs.create({ url: accountURL, active: false })
    id = tab.id
    if (!Number.isInteger(id) || tab.active) return { error: 'closed' }
    api.tabs.onActivated.addListener(activate)
    const start = Date.now()
    while (true) {
      const current = await api.tabs.get(id)
      if (!active() || taken || current.active) throw Error('cancelled')
      if (!current.pendingUrl && current.status === 'complete' && signedOut(current.url)) throw Error('session')
      if (
        !current.pendingUrl &&
        isRatings(current.url) &&
        (current.status === 'complete' || Date.now() - start > 1500)
      )
        break
      if (Date.now() - start > 20000) throw Error('timeout')
      await delay(150)
    }
    const request = async (query, variables) => {
      if (!active() || taken) throw Error('cancelled')
      let timer
      try {
        const [frame] = await Promise.race([
          api.scripting.executeScript({
            target: { tabId: id },
            func: readListPage,
            args: [owner, ratingsPath.source, query, variables],
            injectImmediately: true,
          }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error('timeout')), 25000)
          }),
        ])
        if (!active() || taken) throw Error('cancelled')
        if (!frame?.result?.data) throw Error(frame?.result?.error || 'remote')
        return frame.result.data
      } finally {
        clearTimeout(timer)
      }
    }
    return await collectLists(owner, selection, request)
  } catch (e) {
    return {
      error: [
        'account',
        'session',
        'authorization',
        'limit',
        'blocked',
        'partial',
        'unavailable',
        'timeout',
        'cancelled',
      ].includes(e.message)
        ? e.message
        : 'remote',
    }
  } finally {
    api.tabs.onActivated.removeListener(activate)
    if (Number.isInteger(id) && !taken) {
      const tab = await api.tabs.get(id).catch(() => null)
      if (
        tab &&
        !tab.active &&
        (isRatings(tab.url) || signedOut(tab.url)) &&
        (!tab.pendingUrl || isRatings(tab.pendingUrl))
      )
        await api.tabs.remove(id).catch(() => {})
    }
  }
}
