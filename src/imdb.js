import { isId } from './catalog.js'
import { t as tr } from './i18n.js'

export const accountURL = 'https://www.imdb.com/list/ratings/'
// Capture the legacy account ID and the public profile alias separately.
// The serialized reader receives the same pattern as the background tab check.
export const ratingsPath =
  /^\/(?:[a-z]{2}(?:[-_][a-z]{2,4})?\/)?(?:list|user\/(?:(ur\d{1,14})|(p\.[a-z0-9]{24,32})))\/ratings\/?$/i

// Serialized by scripting.executeScript. Keep the whole reader self-contained.
// The profile in a URL can veto a request, never authorize one.
export async function readOwnRatings(pathPattern, recheckSession) {
  if (!pathPattern) return { error: 'redirect' }
  const ratings = new RegExp(pathPattern, 'i')
  const page = location.pathname.match(ratings)
  if (location.origin !== 'https://www.imdb.com' || !page) return { error: 'redirect' }
  const [path, legacyId, profileId] = page
  if (!document.getElementById('__NEXT_DATA__') && document.readyState === 'loading') {
    await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
  }
  const challenge = (doc) =>
    !doc.getElementById('__NEXT_DATA__') &&
    doc.querySelector?.('#challenge-container, form[action*="captcha"], iframe[src*="captcha"]')
  if (challenge(document)) return { error: 'blocked' }
  function currentAccount(doc = document) {
    try {
      const data = JSON.parse(doc.getElementById('__NEXT_DATA__')?.textContent || '{}')
      return data?.props?.pageProps?.requestContext?.sidecar?.account
    } catch {
      return undefined
    }
  }
  function verifiedUser(account) {
    const user = account?.userId
    if (account?.isLoggedIn === false || typeof user !== 'string' || !/^ur\d{1,14}$/.test(user)) return null
    if (legacyId && legacyId !== user) return null
    if (profileId && account.profileId != null && profileId !== account.profileId) return null
    return user
  }
  const account = currentAccount()
  if (account === null || account?.isLoggedIn === false) return { error: 'session' }
  const user = verifiedUser(account)
  if (!user) return { error: 'account' }

  // An existing tab can outlive a sign-out or an account switch. Verify the
  // current session without navigating the user's tab or using its URL as an ID.
  async function checkSession() {
    const response = await fetch('/list/ratings/', {
      mode: 'same-origin',
      credentials: 'same-origin',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(16000),
    })
    if (response.status === 401) throw Error('session')
    if (response.status === 429) throw Error('limit')
    if (response.status === 403) throw Error('blocked')
    if (!response.ok) throw Error('remote')
    const target = new URL(response.url)
    if (target.origin !== location.origin || !ratings.test(target.pathname)) throw Error('session')
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
    if (challenge(doc)) throw Error('blocked')
    const fresh = currentAccount(doc)
    if (fresh === null || fresh?.isLoggedIn === false) throw Error('session')
    if (verifiedUser(fresh) !== user) throw Error('account')
  }

  // Only counters travel in these optional status updates. Ratings are returned
  // together after the last page passes the completeness checks.
  function progress(loaded, total) {
    const runtime = (globalThis.browser ?? globalThis.chrome)?.runtime
    runtime?.sendMessage?.({ type: 'orbit.imdb.progress', loaded, total })?.catch(() => {})
  }
  progress(0, null)
  let cursorType = 'ID'
  let withPageInfo = true
  let withCredits = true
  let pageSize = 250

  async function request(first, after) {
    if (location.pathname !== path || verifiedUser(currentAccount()) !== user) throw Error('account')
    const query =
      'query OrbitRatings($user:ID!, $first:Int!' +
      (after ? ', $after:' + cursorType + '!' : '') +
      ') { userRatings(userId:$user, first:$first' +
      (after ? ', after:$after' : '') +
      ') { total ' +
      (withPageInfo ? 'pageInfo {hasNextPage endCursor}' : '') +
      ' edges { node { userRating {value date} title {id titleText {text} titleType {id isSeries isEpisode} ' +
      'releaseYear {year} genres {genres {text}} ratingsSummary {aggregateRating} ' +
      (withCredits ? 'runtime {seconds} principalCredits {category {id} credits {name {nameText {text}}}}' : '') +
      ' } } } } }'
    const res = await fetch('https://api.graphql.imdb.com/', {
      method: 'POST',
      credentials: 'include',
      redirect: 'error',
      signal: AbortSignal.timeout(16000),
      headers: {
        'content-type': 'application/json',
        'x-imdb-client-name': 'imdb-web-next',
        'x-imdb-user-country': 'DE',
        'x-imdb-user-language': 'en-US',
      },
      body: JSON.stringify({ query, variables: { user, first, ...(after ? { after } : {}) } }),
    })
    if (res.status === 401) throw Error('authorization')
    if (res.status === 429) throw Error('limit')
    if (res.status === 403 || res.headers?.get('content-type')?.includes('text/html')) throw Error('blocked')
    if (!res.ok && res.status !== 400) throw Error('remote')
    const result = await res.json()
    const list = result?.data?.userRatings
    if (result?.errors?.length) {
      const messages = result.errors.map((e) => [e.extensions?.code, e.message].join(' ')).join('\n')
      if (/unauthenticated|authentication|not logged in/i.test(messages)) throw Error('authorization')
      if (/forbidden|unauthorized|access denied/i.test(messages)) throw Error('blocked')
      if (/rate.?limit|too many requests/i.test(messages)) throw Error('limit')
      // Some schemas use a String cursor, some an ID. If unsupported, let the
      // caller make exactly one attempt without pagination for the full count.
      if (after && cursorType === 'ID' && /after.*String/i.test(messages)) {
        cursorType = 'String'
        return request(first, after)
      }
      if (withPageInfo && /after|pageInfo|endCursor|hasNextPage/i.test(messages)) {
        withPageInfo = false
        return after ? null : request(first)
      }
      if (pageSize === 250 && first === pageSize && /first.*(?:max|limit|less|100)/i.test(messages)) {
        pageSize = 100
        return request(pageSize, after)
      }
      // A server-side limitation on extra metadata must not break ratings.
      if (withCredits && (!list || /principalCredits|runtime/.test(messages))) {
        withCredits = false
        return request(first, after)
      }
      if (
        !list ||
        !result.errors.every((err) =>
          err.path?.some((key) =>
            ['principalCredits', 'runtime', 'genres', 'releaseYear', 'ratingsSummary'].includes(key),
          ),
        )
      )
        throw Error('remote')
    }
    if (!res.ok || !Array.isArray(list?.edges) || !Number.isSafeInteger(list.total) || list.total < 0)
      throw Error('remote')
    return list
  }

  try {
    if (recheckSession) await checkSession()
    let list = await request(pageSize)
    const total = list.total
    const seen = new Set()
    const rows = new Map()
    let fallback = false
    for (;;) {
      if (list.total !== total || (!list.edges.length && total)) throw Error('partial')
      for (const edge of list.edges) {
        const node = edge?.node
        const id = node?.title?.id
        const value = node?.userRating?.value
        if (
          typeof id !== 'string' ||
          !/^tt\d{7,10}$/.test(id) ||
          rows.has(id) ||
          !Number.isInteger(value) ||
          value < 1 ||
          value > 10 ||
          typeof node.title.titleType?.id !== 'string' ||
          !node.title.titleType.id ||
          typeof node.title.titleText?.text !== 'string' ||
          !node.title.titleText.text.trim()
        )
          throw Error('partial')
        rows.set(id, node)
      }
      if (rows.size > total || (rows.size === total && list.pageInfo?.hasNextPage)) throw Error('partial')
      if (rows.size === total) {
        if (location.pathname !== path || verifiedUser(currentAccount()) !== user) throw Error('account')
        return { user, rows: Array.from(rows.values()) }
      }
      if (fallback) throw Error('partial')
      progress(rows.size, total)
      const cursor = list.pageInfo?.endCursor
      if (
        withPageInfo &&
        list.pageInfo?.hasNextPage &&
        typeof cursor === 'string' &&
        cursor &&
        !seen.has(cursor)
      ) {
        seen.add(cursor)
        list = await request(pageSize, cursor)
        if (list) continue
      }
      fallback = true
      withPageInfo = false
      rows.clear()
      list = await request(total)
    }
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return { error: 'timeout' }
    if (e.name === 'TypeError') return { error: 'network' }
    return {
      error: ['authorization', 'blocked', 'limit', 'partial', 'account', 'session'].includes(e.message)
        ? e.message
        : 'remote',
    }
  }
}

export const accountErrors = {
  get login() {
    return tr('Sign in to IMDb in this browser profile and try again.')
  },
  get session() {
    return tr(
      'IMDb showed no signed-in account in the background tab. Open IMDb here and check which account is active.',
    )
  },
  get redirect() {
    return tr('The background tab did not reach your ratings page. Open IMDb here and check where it takes you.')
  },
  get authorization() {
    return tr(
      'Watch Orbit found your IMDb account, but IMDb rejected the ratings request. Automatic checks are paused in this tab. Try again later.',
    )
  },
  get account() {
    return tr(
      'Watch Orbit could not verify your account. Check that you can see your own IMDb ratings in this browser.',
    )
  },
  get remote() {
    return tr('IMDb could not load your ratings. Try again later.')
  },
  get partial() {
    return tr('IMDb returned an incomplete list or duplicate ratings. Please try again.')
  },
  get limit() {
    return tr('IMDb is limiting requests. Watch Orbit will try again later.')
  },
  get permission() {
    return tr('Allow Watch Orbit to access www.imdb.com in your browser’s extension settings.')
  },
  get timeout() {
    return tr('IMDb took too long to respond. Check your connection and try again.')
  },
  get closed() {
    return tr('The IMDb tab was closed. Leave it open in the background until your ratings have loaded.')
  },
  get blocked() {
    return tr('IMDb blocked the request. Open IMDb to check whether you need to verify your account.')
  },
  get network() {
    return tr('Watch Orbit could not reach IMDb. Check your connection and any content blockers.')
  },
}

function credits(title, categories, limit) {
  const names = new Set()
  for (const group of Array.isArray(title.principalCredits) ? title.principalCredits : []) {
    if (!categories.includes(group?.category?.id) || !Array.isArray(group.credits)) continue
    for (const credit of group.credits) {
      const name = credit?.name?.nameText?.text
      if (typeof name === 'string' && name.trim()) names.add(name.trim())
    }
  }
  return [...names].slice(0, limit)
}

export function asRatings(rows) {
  const ratings = []
  for (const { title: t, userRating: r } of rows) {
    if (!isId(t?.id) || !t.titleText?.text || !Number.isInteger(r?.value) || r.value < 1 || r.value > 10) continue
    const type = t.titleType
    if (
      type?.isEpisode ||
      (!type?.isSeries &&
        !['movie', 'short', 'tvMovie', 'tvSpecial', 'tvShort', 'video', 'tvSeries', 'tvMiniSeries'].includes(
          type?.id,
        ))
    )
      continue
    const genres = Array.isArray(t.genres?.genres) ? t.genres.genres : []
    const item = {
      id: t.id,
      title: String(t.titleText.text),
      year: Number(t.releaseYear?.year) || 0,
      type: type.isSeries || ['tvSeries', 'tvMiniSeries'].includes(type.id) ? 'series' : 'movie',
      score: Number(t.ratingsSummary?.aggregateRating) || 0,
      genres: [...new Set(genres.map((g) => g?.text).filter((s) => typeof s === 'string' && s))],
      cast: credits(t, ['cast', 'actor', 'actress'], 6),
      directors: credits(t, ['director', 'creator'], 4),
      runtime: Number.isFinite(t.runtime?.seconds) ? Math.max(0, Math.round(t.runtime.seconds / 60)) : 0,
      description: '',
    }
    ratings.push({ item, rating: r.value, updated: Date.parse(r.date) || 0 })
  }
  return ratings.sort((a, b) => b.updated - a.updated)
}

function route(url) {
  if (!url?.startsWith('https://www.imdb.com/')) return ''
  const { pathname } = new URL(url)
  if (ratingsPath.test(pathname)) return 'ratings'
  const path = pathname.replace(/^\/[a-z]{2}(?:[-_][a-z]{2,4})?(?=\/)/i, '')
  if (path === '/') return 'home'
  if (/^\/(?:registration|ap\/signin|signin|sign-in)(?:\/|$)/i.test(path)) return 'login'
  return ''
}

async function ownTabReady(api, id) {
  const start = Date.now()
  while (Date.now() - start < 20000) {
    const tab = await api.tabs.get(id).catch(() => null)
    if (!tab) throw Error('closed')
    // Firefox can first report a completed, uninitialized document without a
    // URL. Avoid waiting on third-party assets once the ratings page is ready.
    if (!tab.pendingUrl && tab.url?.startsWith('https://')) {
      if (tab.status === 'complete' || (route(tab.url) === 'ratings' && Date.now() - start > 1500)) return tab
    }
    await new Promise((resolve) => setTimeout(resolve, 160))
  }
  throw Error('timeout')
}

async function findRatingsTab(api) {
  const current = await api.tabs.getCurrent()
  if (!Number.isInteger(current?.windowId)) return
  const tabs = await api.tabs.query({ windowId: current.windowId, url: 'https://www.imdb.com/*ratings*' })
  const candidates = tabs.filter(
    (tab) =>
      !tab.discarded &&
      !tab.pendingUrl &&
      !tab.active &&
      tab.incognito === current.incognito &&
      tab.cookieStoreId === current.cookieStoreId &&
      route(tab.url) === 'ratings',
  )
  for (const tab of candidates) {
    // A failed navigation can leave the IMDb URL on a browser error page.
    // Check access before borrowing the tab. Never retry a ratings request.
    const [frame] = await api.scripting
      .executeScript({
        target: { tabId: tab.id },
        func: () => location.origin === 'https://www.imdb.com',
      })
      .catch(() => [])
    if (frame?.result === true) return tab
  }
}

export async function loadAccount(api, onProgress = () => {}) {
  const permission = await api.permissions.contains({ origins: ['https://www.imdb.com/*'] }).catch(() => false)
  if (!permission) return { error: 'permission' }
  onProgress({ phase: 'opening', loaded: 0, total: null })
  const existing = await findRatingsTab(api).catch(() => null)
  const target = existing ?? (await api.tabs.create({ url: accountURL, active: false }).catch(() => null))
  if (!Number.isInteger(target?.id)) return { error: 'remote' }
  const { id } = target
  let taken = Boolean(existing || target.active)
  const activate = ({ tabId }) => {
    if (tabId === id) taken = true
  }
  let timer, resetTimer
  const update = (message, sender) => {
    if (
      sender.tab?.id !== id ||
      sender.frameId !== 0 ||
      message?.type !== 'orbit.imdb.progress' ||
      !Number.isSafeInteger(message.loaded) ||
      message.loaded < 0 ||
      !(message.total === null
        ? message.loaded === 0
        : Number.isSafeInteger(message.total) && message.total >= message.loaded)
    )
      return
    resetTimer?.()
    onProgress({ phase: 'ratings', loaded: message.loaded, total: message.total })
  }
  api.tabs.onActivated?.addListener(activate)
  api.runtime?.onMessage?.addListener(update)
  try {
    const inspect = async (previous) => {
      const tab = await ownTabReady(api, id)
      if (tab.active) taken = true
      if (previous && taken) return previous
      const page = route(tab.url)
      if (page !== 'ratings') return { error: page === 'login' ? 'login' : 'redirect' }
      onProgress({ phase: 'checking', loaded: 0, total: null })
      // Each completed page renews this deadline. Large histories can span
      // multiple requests without imposing a fixed limit on the whole read.
      const timeout = new Promise((_, reject) => {
        resetTimer = () => {
          clearTimeout(timer)
          timer = setTimeout(() => reject(Error('timeout')), 30000)
        }
        resetTimer()
      })
      const [frame] = await Promise.race([
        api.scripting.executeScript({
          target: { tabId: id },
          func: readOwnRatings,
          args: [ratingsPath.source, Boolean(existing)],
          injectImmediately: true,
        }),
        timeout,
      ])
      clearTimeout(timer)
      resetTimer = undefined
      return frame?.result
    }
    let result = await inspect()
    // A client-side redirect can replace an anonymous landing page. Only
    // recheck a tab that has not sent a ratings request or been taken over.
    if (!taken && (result?.error === 'session' || result?.error === 'redirect')) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      if (!taken) result = await inspect(result)
    }
    if (result?.error) return { error: result.error }
    if (!result || !Array.isArray(result.rows)) throw Error('remote')
    if (typeof result.user !== 'string' || !/^ur\d{1,14}$/.test(result.user)) return { error: 'account' }
    const total = result.rows.length
    onProgress({ phase: 'ratings', loaded: total, total })
    return { user: result.user, ratings: asRatings(result.rows), total }
  } catch (e) {
    if (e.message === 'timeout') return { error: 'timeout' }
    if (e.message === 'closed' || !(await api.tabs.get(id).catch(() => null))) return { error: 'closed' }
    return { error: 'remote' }
  } finally {
    clearTimeout(timer)
    api.runtime?.onMessage?.removeListener(update)
    const tab = await api.tabs.get(id).catch(() => null)
    api.tabs.onActivated?.removeListener(activate)
    if (tab && !taken && !tab.active && route(tab.url) && (!tab.pendingUrl || route(tab.pendingUrl))) {
      await api.tabs.remove(id).catch(() => {})
    }
  }
}
