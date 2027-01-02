// Run after the extension build with node tests/firefox.mjs (Node 22+).
// ACCOUNT_TEST=1 selects the synthetic IMDb flow instead of the live catalogue.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { bidi } from './bidi.mjs'
import { listResponse } from './list-fixture.mjs'

const extension = fileURLToPath(new URL('../dist/firefox/', import.meta.url))
const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'))
const id = 'orbit@movie-discovery.local'
const account = process.env.ACCOUNT_TEST === '1'
assert.equal(manifest.browser_specific_settings.gecko.id, id)
const firefox =
  process.env.FIREFOX_BIN ||
  {
    win32: join(process.env.ProgramFiles || 'C:/Program Files', 'Mozilla Firefox', 'firefox.exe'),
    darwin: '/Applications/Firefox.app/Contents/MacOS/firefox',
  }[process.platform] ||
  'firefox'

// Executed in the add-on tab Firefox opens after temporary installation.
async function exercise(expectedId, account, reusedTab) {
  if (browser.runtime.id !== expectedId) throw Error('Unexpected extension')
  if (document.readyState === 'loading') {
    await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
  }
  async function visible(selector, timeout = 10000) {
    const node = () => [...document.querySelectorAll(selector)].find((el) => el.getClientRects().length)
    const current = node()
    if (current) return current
    return new Promise((resolve, reject) => {
      const observer = new MutationObserver(() => {
        const element = node()
        if (element) {
          observer.disconnect()
          clearTimeout(timer)
          resolve(element)
        }
      })
      const timer = setTimeout(() => {
        observer.disconnect()
        reject(Error('No visible element for ' + selector))
      }, timeout)
      observer.observe(document.body, { childList: true, subtree: true, attributes: true })
    })
  }
  const click = async (action) => (await visible('[data-act="' + action + '"]')).click()
  if (account) {
    await visible('.signal:not(.loading)', 25000)
    if (reusedTab) {
      if (!document.querySelector('.signal.green')) {
        await click('settings')
        throw Error((await visible('.settings [data-status]')).innerText)
      }
      const tabs = await browser.tabs.query({ url: 'https://www.imdb.com/*ratings*' })
      if (tabs.length !== 1 || tabs[0].id !== reusedTab || tabs[0].active) throw Error('Ratings tab changed')
      return 'reused'
    }
    await click('settings')
    const status = (await visible('.settings [data-status]')).innerText
    if (!status.includes('IMDb rejected the ratings request')) throw Error(status)
    await click('checkIMDb')
    await visible('.signal.green', 15000)
    await click('close')
    await click('filter')
    const rating = await visible('#filters [name=rating]')
    if (rating.value !== 'unrated') throw Error('Unexpected rating default')
    rating.value = 'rated'
    await click('apply')
    await visible('.grid .rated')
    if (document.querySelector('.grid .card:not(:has(.rated))')) throw Error('Unrated rediscovery')
    await click('random')
    await visible('dialog .details [data-act^="note:"]')
    await click('close')
    await click('reset')
    await click('filter')
    const watch = await visible('#filters [name=watchlist]')
    watch.value = 'include'
    await click('apply')
    await visible('.grid [data-act="details:tt5000001"]', 20000)
    if (document.querySelectorAll('.grid .card').length !== 2) throw Error('Incomplete Watchlist')
    await click('reset')
    await click('nav:rated')
    const rated = await visible('[data-act="details:tt0816692"]')
    if (!rated.innerText.includes('9/10') || !rated.innerText.includes('Interstellar'))
      throw Error('Incorrect test rating')
    await visible('[data-act="details:tt5753856"]')
    await click('note:tt0816692')
    const field = await visible('#note')
    field.value = 'I like time travel and music, but not violence.'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await click('submit:tt0816692')
    if (!(await visible('#rated-results .why')).innerText.includes('time travel')) throw Error('Note is missing')
    await click('nav:graph')
    await click('methods')
    const paper = await visible('dialog a')
    if (
      paper.href !== 'https://github.com/Nekromant-cpu/Watch-Orbit/blob/main/docs/methods.md#universe' ||
      !paper.relList.contains('noreferrer')
    )
      throw Error('Unexpected Universe help link')
    await click('close')
    await visible('.space canvas')
    await visible('[data-total="86"]')
    const first = await visible('input[type=range][data-year=from]')
    const last = await visible('input[type=range][data-year=to]')
    if (first.min !== '1990' || last.max !== '2020') throw Error('Wrong Universe year bounds')
    const move = (input, year) => {
      input.value = year
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    first.focus()
    for (let year = 1990; year <= 2015; year++) move(first, year)
    if (document.activeElement !== first) throw Error('Year slider lost focus')
    move(last, 2015)
    await visible('[data-total="2"]')
    document.querySelector('.year-unknown input').click()
    await visible('[data-total="0"]')
    document.querySelector('[data-outside=hide]').click()
    move(last, 2017)
    await visible('[data-total="1"]')
    const scene = await visible('.space')
    scene.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }))
    if ((await visible('.graph aside h2')).textContent !== 'Dark') throw Error('Hidden title selected')
    move(first, 1990)
    move(last, 1990)
    await visible('[data-total="80"]')
    await click('graphType:movie')
    await visible('[data-total="40"]')
    document.querySelector('.year-reset').click()
    await visible('[data-total="43"]')
    return 'ok'
  }
  const title = (await visible('.hero h1', 35000)).textContent.trim()
  const cards = '.card [data-act^="details:tt"]'
  await visible(cards)
  const count = document.querySelectorAll(cards).length
  const catalogues = performance
    .getEntriesByType('resource')
    .filter((r) => /\/catalog\/(movie|series)\//.test(r.name))
    .filter((r) => !r.responseStatus || (r.responseStatus >= 200 && r.responseStatus < 300))
    .map((r) => new URL(r.name).hostname)
  await click('nav:graph')
  await visible('.space .cosmos-poster')
  const nodes = Number(document.querySelector('[data-total]').dataset.total)
  if (nodes <= 12) throw Error('Too few graph nodes')
  await click('nav:home')
  await visible('.hero h1')
  await click('search')
  await visible('#search')
  return JSON.stringify({ title, count, nodes, catalogues })
}

const root = resolve(tmpdir())
const profile = await mkdtemp(join(root, 'orbit-firefox-'))
const child = spawn(
  firefox,
  ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0', 'about:blank'],
  {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    // Firefox requires this opt-in to inspect moz-extension: tabs. Only this
    // isolated process receives it. No profile preferences or signature changes.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  },
)
const exited = once(child, 'exit')
let socket, command, waiting
let reads = 0
let reusing = false,
  sessionChecks = 0
const profilePath = '/de/user/p.' + 'a'.repeat(26) + '/ratings/'
const failed = Promise.withResolvers()

async function intercept({ request, isBlocked, navigation }) {
  if (!isBlocked) return
  const { hostname, pathname } = new URL(request.url)
  let body = '',
    headers = {}
  if (hostname === 'tmdb.elfhosted.com' || hostname === 'v3-cinemeta.strem.io') {
    const type = pathname.includes('/movie/') ? 'movie' : 'series'
    const metas = Array.from({ length: 42 }, (_, i) => ({
      id: 'tt' + ((type === 'movie' ? 1000000 : 2000000) + i),
      name: 'Test ' + type + ' ' + i,
      type,
      year: i === 0 ? undefined : i === 1 ? 2020 : 1990,
      genres: ['Action'],
      imdbRating: 7,
    }))
    headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' }
    body = JSON.stringify({ metas })
  } else if (hostname === 'www.imdb.com' && ['/list/ratings/', profilePath].includes(pathname)) {
    if (reusing) {
      assert.equal(navigation, null, 'Existing ratings tab should avoid a new navigation')
      sessionChecks++
    }
    await sleep(350) // Exercise the tab lifecycle before its URL becomes available.
    // On the manual check the shortcut briefly shows an anonymous page.
    const landing = reads === 1 && pathname === '/list/ratings/'
    const account = landing ? null : { userId: 'ur12345678' }
    const props = { pageProps: { requestContext: { sidecar: { account } } } }
    body =
      '<!doctype html><html><body>Orbit<script id="__NEXT_DATA__" type="application/json">' +
      JSON.stringify({ props }) +
      '</script>' +
      (landing ? '<script>setTimeout(() => location.replace("' + profilePath + '"), 300)</script>' : '') +
      '</body></html>'
    headers['content-type'] = 'text/html'
  } else if (hostname === 'api.graphql.imdb.com') {
    headers = {
      'content-type': 'application/json',
      'access-control-allow-origin': 'https://www.imdb.com',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'x-imdb-client-name,x-imdb-user-country,x-imdb-user-language,content-type',
    }
    if (request.method === 'POST') {
      reads++
      const edges = [
        ['tt0816692', 'Interstellar', 9],
        ['tt5753856', 'Dark', 8],
      ].map(([id, text, value]) => ({
        node: {
          title: {
            id,
            titleText: { text },
            releaseYear: { year: text === 'Dark' ? 2017 : 2014 },
            titleType: { id: text === 'Dark' ? 'tvSeries' : 'movie', isSeries: text === 'Dark' },
          },
          userRating: { value, date: '2025-01-02' },
        },
      }))
      const data =
        reads === 3 || reads === 4
          ? listResponse('ur12345678', 'OrbitWatchlist', { after: reads === 4 ? 'more' : null })
          : { userRatings: { total: edges.length, edges } }
      body = JSON.stringify({ data })
    }
  }
  const bytes = (value) => ({ type: 'string', value })
  await command('network.provideResponse', {
    request: request.request,
    statusCode: request.method === 'POST' && reads === 1 ? 401 : 200,
    body: bytes(body),
    headers: Object.entries(headers).map(([name, value]) => ({ name, value: bytes(value) })),
  })
}

async function run() {
  const endpoint = await new Promise((resolve) => {
    let tail = ''
    const read = (chunk) => {
      tail = (tail + chunk).slice(-2000)
      const url = tail.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)\s/)
      if (url) resolve(url[1])
    }
    child.stderr.on('data', read)
    child.stdout.on('data', read)
  })
  socket = new WebSocket(endpoint + '/session')
  await once(socket, 'open')
  ;({ command, waiting } = bidi(socket))
  // Fail closed even if interception stops. All synthetic traffic stays local.
  const proxy = {
    proxyType: 'manual',
    sslProxy: '127.0.0.1:1',
    httpProxy: '127.0.0.1:1',
  }
  const { capabilities } = await command('session.new', {
    capabilities: { alwaysMatch: account ? { proxy } : {} },
  })
  assert.equal(capabilities['moz:headless'], true)
  if (account) {
    assert.equal(capabilities.proxy.sslProxy, proxy.sslProxy)
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.method === 'network.beforeRequestSent') intercept(message.params).catch(failed.reject)
    })
    await command('session.subscribe', { events: ['network.beforeRequestSent'] })
    await command('network.addIntercept', {
      phases: ['beforeRequestSent'],
      urlPatterns: ['www.imdb.com', 'api.graphql.imdb.com', 'tmdb.elfhosted.com', 'v3-cinemeta.strem.io'].map(
        (hostname) => ({ type: 'pattern', hostname }),
      ),
    })
  }
  const installed = await command('webExtension.install', { extensionData: { type: 'path', path: extension } })
  assert.equal(installed.extension, id)

  let tab
  for (let i = 0; i < 10 && !tab; i++) {
    await sleep(500)
    const { contexts } = await command('browsingContext.getTree', { maxDepth: 0 })
    tab = contexts.find((c) => /^moz-extension:\/\/[^/]+\/index\.html$/.test(c.url))
  }
  assert.ok(tab, 'The extension did not open a Watch Orbit tab.')
  const result = await command('script.evaluate', {
    target: { context: tab.context },
    awaitPromise: true,
    expression: '(' + exercise.toString() + ')(' + JSON.stringify(id) + ',' + account + ')',
  })
  if (result.type === 'exception') throw Error(result.exceptionDetails.text)
  if (account) {
    assert.equal(result.result.value, 'ok')
    assert.equal(reads, 4)
    const target = { context: tab.context }
    const existing = await command('script.evaluate', {
      target,
      awaitPromise: true,
      expression:
        'browser.tabs.create({active:false,url:' +
        JSON.stringify('https://www.imdb.com' + profilePath) +
        '}).then(tab => tab.id)',
    })
    const tabId = existing.result.value
    assert.ok(Number.isInteger(tabId))
    for (let i = 0; i < 50; i++) {
      const status = await command('script.evaluate', {
        target,
        awaitPromise: true,
        expression:
          'browser.tabs.get(' +
          tabId +
          ').then(t => t.status === "complete" && Boolean(t.url?.includes("/user/p.")))',
      })
      if (status.result.value) break
      await sleep(100)
    }
    reusing = true
    await command('browsingContext.reload', { context: tab.context, wait: 'complete' })
    const check = await command('script.evaluate', {
      target,
      awaitPromise: true,
      expression: '(' + exercise.toString() + ')(' + JSON.stringify(id) + ',true,' + tabId + ')',
    })
    if (check.type === 'exception') throw Error(check.exceptionDetails.text)
    assert.equal(check.result.value, 'reused')
    assert.equal(sessionChecks, 1)
    assert.equal(reads, 5)
    console.log('Firefox · Rejected request, delayed redirect, ratings, note and tab reuse verified')
    return
  }
  const { title, count, nodes, catalogues } = JSON.parse(result.result.value)
  assert.ok(title && count && nodes, 'Empty home page or graph.')
  const service = catalogues.find((host) => ['tmdb.elfhosted.com', 'v3-cinemeta.strem.io'].includes(host))
  assert.ok(service, 'No live catalog requests in the new profile.')
  console.log(
    `Firefox ${capabilities.browserVersion} · ${service} · „${title}“ · ${count} cards · ${nodes} nodes · search opened`,
  )
}

try {
  await Promise.race([
    failed.promise,
    run(),
    exited.then(([code]) => {
      throw Error('Firefox exited early with code ' + code)
    }),
    sleep(95000, null, { ref: false }).then(() => {
      throw Error('Firefox test timed out after 95 seconds waiting for ' + (waiting?.() || 'startup'))
    }),
  ])
} finally {
  if (socket?.readyState === WebSocket.OPEN) command('browser.close').catch(() => {})
  if (!(await Promise.race([exited.catch(() => true), sleep(5000, false, { ref: false })]))) {
    child.kill()
    await exited
  }
  socket?.close()
  assert.equal(dirname(profile), root)
  await rm(profile, { recursive: true, force: true, maxRetries: 5 })
}
