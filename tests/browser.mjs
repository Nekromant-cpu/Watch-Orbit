import { chromium } from 'playwright-core'
import { fixtures } from './fixtures.mjs'
import { listResponse } from './list-fixture.mjs'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const root = resolve('dist/chromium')
const manifest = JSON.parse(readFileSync(root + '/manifest.json'))
const id = createHash('sha256')
  .update(Buffer.from(manifest.key, 'base64'))
  .digest('hex')
  .slice(0, 32)
  .replace(/./g, (n) => 'abcdefghijklmnop'[parseInt(n, 16)])
await mkdir('.cache', { recursive: true })
const launch = (profile = '', extension = root) =>
  chromium.launchPersistentContext(profile, {
    channel: process.env.BROWSER || 'chromium',
    headless: true,
    viewport: { width: 1440, height: 940 },
    args: [
      '--disable-extensions-except=' + extension,
      '--load-extension=' + extension,
      ...(process.env.FIXTURES ? ['--host-resolver-rules=MAP * ~NOTFOUND'] : []),
    ],
  })
const ctx = await launch()
const errors = []
ctx.on('page', (p) =>
  p.on('pageerror', (e) => {
    if (p.url().startsWith('chrome-extension:')) errors.push(e.message)
  }),
)
try {
  const path = 'chrome-extension://' + id + '/index.html'
  const page =
    ctx.pages().find((p) => p.url() === path) ||
    (await ctx.waitForEvent('page', { predicate: (p) => p.url() === path, timeout: 6000 }).catch(() => null)) ||
    (await ctx.newPage())
  if (page.url() !== path) await page.goto(path)
  page.setDefaultTimeout(22000)
  const checkCatalog = process.env.FIXTURES ? await fixtures(ctx, page) : null
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 140), m.location().url.split('?')[0])
  })
  const click = (key) =>
    page
      .locator('[data-act="' + key + '"]')
      .first()
      .click()
  async function checkHelp(section, title, copy) {
    const paper = 'https://github.com/Nekromant-cpu/Watch-Orbit/blob/main/docs/methods.md'
    const button = page.getByRole('button', { name: title, exact: true })
    await button.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: title })
    const link = dialog.getByRole('link')
    await link.waitFor()
    assert.match(await dialog.innerText(), copy)
    assert.equal(await link.getAttribute('href'), paper + '#' + section)
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.keyboard.press('Tab')
    assert.ok(await link.evaluate((el) => el === document.activeElement))
    if (checkCatalog) {
      // The fixture intercepts all HTTPS traffic, including the new tab.
      const [tab, request] = await Promise.all([
        ctx.waitForEvent('page'),
        ctx.waitForEvent('request', (r) => r.url().startsWith('https://github.com/')),
        page.keyboard.press('Enter'),
      ])
      await tab.waitForLoadState()
      assert.equal(tab.url(), paper + '#' + section)
      assert.equal(request.url(), paper)
      assert.equal(await request.headerValue('referer'), null)
      await tab.close()
      await page.bringToFront()
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    assert.ok(await button.evaluate((el) => el === document.activeElement))
  }
  const shot = async (label) => {
    if (process.env.FIXTURES) return
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.images]
          .filter((el) => el.getBoundingClientRect().top < innerHeight)
          .map((el) => el.decode().catch(() => {})),
      )
    })
    await page.waitForTimeout(500)
    await page.screenshot({
      path: '.cache/' + (process.env.BROWSER === 'msedge' ? 'edge-' : '') + label + '.jpg',
      quality: 87,
    })
  }
  if (!process.env.ACCOUNT_TEST) {
    await page.waitForSelector('.hero h1', { timeout: 44000 })
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    await shot('home')
    console.log('Online:', await page.locator('.hero h1').innerText())
    await click('hero:next')
    await page.locator('.hero .primary').click()
    await page.waitForSelector('dialog a[href^="https://www.justwatch.com"]')
    await shot('details')
    await click('close')
    await click('type:series')
    assert.match(await page.locator('.grid .cardmeta').first().innerText(), /Serie/)
    await click('type:all')
    await click('filter')
    assert.equal(await page.getByLabel('Your IMDb rating').inputValue(), 'unrated')
    assert.equal(await page.locator('[name=provider]').count(), 0)
    await page.getByLabel('Your IMDb rating').selectOption('any')
    await page.selectOption('select[name="genre"]', 'Sci-Fi')
    await click('apply')
    await page.waitForSelector('.more button:not([disabled])')
    await checkHelp('recommendations', 'Why these picks?', /family films/)
    assert.match(await page.locator('.active-filter').innerText(), /Sci-Fi/)
    await click('reset')
    await click('nav:graph')
    await shot('graph')
    const node = page.locator('.cosmos-poster[aria-pressed=false]').first(),
      title = await node.locator('strong').innerText()
    await node.click()
    assert.equal(await page.locator('.graph aside h2').innerText(), title)
    assert.ok(Number(await page.locator('[data-total]').getAttribute('data-total')) > 12)
    await page.locator('[data-view=in]').click()
    const scene = () =>
      page
        .locator('.space canvas')
        .evaluate((canvas) => new Promise((resolve) => requestAnimationFrame(() => resolve(canvas.toDataURL()))))
    const zoomed = await scene()
    await checkHelp('universe', 'How to read the Universe', /Star size/)
    assert.ok((await scene()) === zoomed, 'Help changed the zoomed map')
    if (checkCatalog) {
      const start = page.getByRole('slider', { name: 'First release year' })
      const end = page.getByRole('slider', { name: 'Last release year' })
      const first = page.getByRole('spinbutton', { name: 'From' })
      const last = page.getByRole('spinbutton', { name: 'To' })
      assert.equal(await first.inputValue(), '1990')
      assert.equal(await last.inputValue(), '2020')
      const track = await start.boundingBox()
      const y = track.y + track.height / 2
      await page.mouse.move(track.x + 9, y)
      await page.mouse.down()
      await page.mouse.move(track.x + track.width / 2, y, { steps: 10 })
      await page.waitForSelector('[data-total="40"]')
      await page.mouse.up()
      assert.equal(await first.inputValue(), '2005')
      assert.ok(await start.evaluate((el) => el === document.activeElement))
      await page.getByLabel('Include unknown years').uncheck()
      await page.waitForSelector('[data-total="38"]')
      await end.press('Home')
      await page.waitForSelector('[data-total="0"]')
      assert.equal(await last.inputValue(), '2005')
      await page.waitForSelector('.cosmos-poster:disabled')
      await page.click('[data-outside=hide]')
      await page.waitForSelector('.cosmos-poster, .cosmos-group', { state: 'detached' })
      await page.locator('.space').press('Enter')
      assert.equal(await page.locator('dialog[open]').count(), 0)
      await last.fill('2020')
      await last.press('Enter')
      await first.fill('2025')
      await first.press('Enter')
      assert.equal(await first.inputValue(), '2020')
      await page.click('.year-toggle')
      assert.match(await page.locator('.year-toggle').innerText(), /2020/)
      await page.locator('.space').press('PageDown')
      assert.match(await page.locator('.graph aside .meta').innerText(), /2020/)
      await page.locator('.space').press('Shift+ArrowLeft')
      await page.click('.year-reset')
      await page.waitForSelector('[data-total="80"]')
      assert.ok((await scene()) === zoomed, 'Reset should restore the original camera and selection')
      await page.click('.year-toggle')
    }
    await page.locator('[data-view=reset]').click()
    await page.locator('[data-cosmos-group]').first().click()
    await page.locator('[data-act="crumb:0"]').click()
    await click('mode:all')
    await page.waitForSelector('[data-act=loadIndex]')
    await click('mode:personal')
    await page.setViewportSize({ width: 390, height: 810 })
    await shot('graph-mobile')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await page.setViewportSize({ width: 1440, height: 940 })
    await click('nav:home')
    await click('search')
    await page.fill('#search', 'The Godfather')
    await page.waitForSelector('#results [data-act="details:tt0068646"]')
    await page.click('#results [data-act="details:tt0068646"]')
    await page.waitForSelector('dialog a[href="https://www.imdb.com/title/tt0068646/"]')
    await click('close')
    await page.setViewportSize({ width: 390, height: 810 })
    await shot('mobile')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await page.setViewportSize({ width: 1440, height: 940 })
    console.log('Graph, live search, filters and details OK')
  }

  let current = 9,
    user = 'ur12345678'
  let listMode = 'ok',
    listReads = 0
  let reads = 0,
    rejectRatings = false,
    extraRatings = false
  // Attach network interception before the synthetic account tab navigates.
  await page.addInitScript(() => {
    const api = globalThis.browser ?? chrome
    const create = api.tabs.create.bind(api.tabs)
    window.ratingChecks = 0
    api.tabs.create = async (props) => {
      if (props.url !== 'https://www.imdb.com/list/ratings/') return create(props)
      window.ratingChecks++
      const tab = await create({ ...props, url: 'about:blank' })
      await new Promise((resolve) => setTimeout(resolve, 450))
      return api.tabs.update(tab.id, { url: props.url })
    }
  })
  const aliasURL = 'https://www.imdb.com/de/user/p.' + 'a'.repeat(26) + '/ratings/'
  const ratingsResponse = (r) =>
    r.fulfill({
      contentType: 'text/html',
      body:
        '<script id="__NEXT_DATA__" type="application/json">' +
        JSON.stringify({ props: { pageProps: { requestContext: { sidecar: { account: { userId: user } } } } } }) +
        '</script>',
    })
  await ctx.route('https://www.imdb.com/list/ratings/**', ratingsResponse)
  await ctx.route(aliasURL, ratingsResponse)
  await ctx.route('https://www.imdb.com/title/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: 'Test account' }),
  )
  await ctx.route('https://api.graphql.imdb.com/**', (r) => {
    const headers = {
      'access-control-allow-origin': 'https://www.imdb.com',
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'x-imdb-client-name,x-imdb-user-country,x-imdb-user-language,content-type',
    }
    if (r.request().method() === 'OPTIONS') return r.fulfill({ headers, status: 204 })
    const data = r.request().postDataJSON()
    assert.doesNotMatch(data.query, /mutation/)
    if (!data.query.includes('userRatings')) {
      listReads++
      assert.ok(!('user' in data.variables))
      return r.fulfill({ headers, json: { data: listResponse(user, data.query, data.variables, listMode) } })
    }
    assert.equal(data.variables.user, user)
    reads++
    if (rejectRatings) return r.fulfill({ headers, status: 401 })
    const edges = [
      ['tt0816692', 'Interstellar', 2014, current, ['Sci-Fi', 'Adventure']],
      ['tt5753856', 'Dark', 2017, 8, ['Sci-Fi', 'Mystery', 'Drama']],
      ['tt0133093', 'Matrix', 1999, 7, ['Sci-Fi', 'Action']],
      ...(extraRatings
        ? Array.from({ length: 30 }, (_, i) => ['tt' + (1000000 + i), 'Movie ' + i, 2020, 9, ['Action']])
        : []),
    ].map(([id, title, year, value, genres]) => ({
      node: {
        title: {
          id,
          titleText: { text: title },
          releaseYear: { year },
          runtime: { seconds: 5400 },
          ratingsSummary: { aggregateRating: 7.8 },
          genres: { genres: genres.map((text) => ({ text })) },
          titleType: { id: title === 'Dark' ? 'tvSeries' : 'movie', isSeries: title === 'Dark' },
        },
        userRating: { value, date: '2025-01-02' },
      },
    }))
    return r.fulfill({ headers, json: { data: { userRatings: { total: edges.length, edges } } } })
  })
  ctx.on('page', (p) =>
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(p.url().split('?')[0], m.text().slice(0, 200))
    }),
  )
  if (process.env.ACCOUNT_TEST)
    ctx.on('request', (r) => {
      const { origin } = new URL(r.url())
      if (origin === 'https://www.imdb.com' || origin === 'https://api.graphql.imdb.com')
        console.log(r.method(), origin)
    })
  await page.reload()
  if (process.env.ACCOUNT_TEST) {
    await page.waitForTimeout(3800)
    await click('settings')
    console.log('Status', await page.locator('.settings p').first().innerText(), reads, errors)
    await click('close')
  }
  await page.waitForSelector('.signal.green')
  await page.waitForSelector('.hero-reason')
  await page.waitForLoadState('networkidle', { timeout: 14000 }).catch(() => {})
  await shot('personal')
  if (checkCatalog) {
    assert.equal(listReads, 0)
    const listPick = page.locator('.grid [data-act="details:tt5000001"]')
    await click('filter')
    await page.selectOption('[name=watchlist]', 'include')
    await click('loadLists')
    await page.waitForSelector('[name=listId]')
    assert.equal(listReads, 2)
    assert.equal(await page.locator('[name=watchlist]').inputValue(), 'include')
    await page.selectOption('[name=listId]', 'ls2')
    await page.selectOption('[name=custom]', 'exclude')
    await click('apply')
    await listPick.waitFor()
    assert.equal(await page.locator('.hero,.grid .card').count(), 1)
    assert.equal(listReads, 7)
    await click('random')
    await page.waitForSelector('dialog a[href="https://www.imdb.com/title/tt5000001/"]')
    listMode = 'renamed'
    const [external] = await Promise.all([
      ctx.waitForEvent('page'),
      page.locator('dialog a[href^="https://www.imdb.com/title/"]').click(),
    ])
    await external.bringToFront()
    await external.waitForLoadState()
    await external.close()
    await page.bringToFront()
    await page.locator('.active-filter').filter({ hasText: 'Renamed <test>' }).waitFor()
    if (await page.locator('dialog[open]').count()) await click('close')
    await listPick.waitFor()
    assert.ok((await page.locator('.active-filter').innerText()).includes('Renamed <test>'))
    assert.equal(await page.locator('.active-filter test').count(), 0)
    listMode = 'partial'
    await page.reload()
    await page.waitForSelector('[data-act=retryLists]')
    assert.equal(await page.locator('.grid .card,.hero').count(), 0)
    assert.ok(await page.locator('.signal.green').count())
    listMode = 'deleted'
    await click('retryLists')
    await page.waitForSelector('[data-act=retryLists]')
    assert.equal(await page.locator('.grid .card,.hero').count(), 0)
    user = 'ur87654321'
    const previous = listReads
    await page.reload()
    await page.waitForSelector('.signal.green')
    await page.waitForSelector('.hero')
    assert.equal(listReads, previous)
    assert.equal(await listPick.count(), 0)
    await click('filter')
    assert.equal(await page.locator('[name=watchlist]').inputValue(), 'any')
    assert.equal(await page.locator('[name=listId]').count(), 0)
    await click('close')
    user = 'ur12345678'
    listMode = 'ok'
    await page.reload()
    await listPick.waitFor()
    await click('reset')
    listMode = 'empty'
    const start = listReads
    await click('filter')
    await page.selectOption('[name=watchlist]', 'include')
    await click('apply')
    await page.getByText('Change your filters or add movies and series to your IMDb lists.').waitFor()
    assert.equal(await page.locator('.hero,.grid .card').count(), 0)
    assert.equal(listReads, start + 1)
    await click('filter')
    await page.selectOption('[name=watchlist]', 'exclude')
    await click('apply')
    await page.waitForSelector('.hero')
    assert.equal(listReads, start + 2)
    await click('reset')
    listMode = 'ok'
    console.log('Verified list ownership, pagination, combined filters, failures and account isolation')
    extraRatings = true
    await page.reload()
    await page.waitForSelector('.signal.green')
    await page.waitForSelector('.hero')
    await click('filter')
    await page.getByLabel('Your IMDb rating').selectOption('rated')
    await click('apply')
    await page.waitForSelector('.hero .primary[data-act^="details:tt100"]')
    const cards = page.locator('.grid .card')
    assert.equal(await cards.count(), 24)
    await click('more')
    assert.equal(await cards.count(), 32)
    assert.equal(await page.locator('.grid .rated').count(), 32)
    const picks = await page
      .locator('.grid .opener,.hero .primary')
      .evaluateAll((elements) => elements.map((el) => el.dataset.act))
    assert.equal(new Set(picks).size, 33)
    await click('type:series')
    assert.equal(await cards.count(), 1)
    assert.equal(await page.locator('.hero').count(), 0)
    await click('random')
    await page.waitForSelector('dialog a[href="https://www.imdb.com/title/tt5753856/"]')
    await click('close')
    await click('filter')
    for (const [name, value] of Object.entries({ genre: 'Sci-Fi', score: '7', year: '2017', mins: '90' }))
      await page.selectOption('#filters [name=' + name + ']', value)
    await click('apply')
    assert.equal(await cards.count(), 1)
    await click('filter')
    await page.selectOption('select[name=score]', '8')
    await click('apply')
    assert.equal(await cards.count(), 0)
    await click('reset')
    await page.waitForSelector('.hero')
    assert.equal(await page.locator('.grid .rated').count(), 0)
    assert.ok(!picks.includes(await page.locator('.hero .primary').getAttribute('data-act')))
    await click('filter')
    await page.getByLabel('Your IMDb rating').selectOption('any')
    await click('apply')
    await page.waitForSelector('.grid .rated')
    await click('reset')
    extraRatings = false
    await page.reload()
    await page.waitForSelector('.signal.green')
  }
  await click('nav:rated')
  await click('note:tt0816692')
  await page.fill('#note', 'I like time travel and music, but not violence.')
  assert.match(await page.locator('#note-tags').innerText(), /Time travel/)
  await click('submit:tt0816692')
  await page.waitForSelector('#rated-results .why')
  await click('details:tt0816692')
  const [outside] = await Promise.all([
    ctx.waitForEvent('page'),
    page.locator('dialog a[href^="https://www.imdb.com/title/"]').click(),
  ])
  await outside.bringToFront()
  await outside.waitForLoadState()
  current = 6
  await outside.close()
  await page.bringToFront()
  await page.locator('dialog a').filter({ hasText: '6/10' }).waitFor()
  await click('close')
  const rated = page.locator('[data-act="details:tt0816692"]')
  assert.match(await rated.innerText(), /6\/10/)
  assert.match(await rated.innerText(), /time travel/)
  assert.ok(reads >= 2)
  await click('nav:home')
  await page.locator('[data-act^="interest:i-"]').first().click()
  user = 'ur87654321'
  await page.reload()
  await page.waitForSelector('.signal.green')
  await page.waitForSelector('[data-act="interest:"][aria-pressed=true]')
  await click('nav:rated')
  assert.doesNotMatch(await rated.innerText(), /time travel/)
  user = 'ur12345678'
  await page.reload()
  await page.waitForSelector('.signal.green')
  await page.waitForSelector('[data-act^="interest:i-"][aria-pressed=true]')
  await click('reset')
  await click('nav:rated')
  assert.match(await rated.innerText(), /time travel/)
  await click('settings')
  if (checkCatalog) {
    await page.locator('.notes-transfer summary').click()
    const [download] = await Promise.all([page.waitForEvent('download'), click('backupNotes')])
    const backup = JSON.parse(readFileSync(await download.path(), 'utf8'))
    assert.deepEqual(Object.keys(backup.notes), ['tt0816692'])
    assert.match(backup.notes.tt0816692, /time travel/)
    await page.locator('#notes-file').setInputFiles(await download.path())
    await page.locator('#toast').filter({ hasText: 'No missing notes.' }).waitFor()
  }
  await page.selectOption('#language', 'de')
  await page.waitForSelector('html[lang=de]')
  assert.equal(await page.locator('[data-act="nav:rated"]').innerText(), 'Bewertungen')
  await page.reload()
  await page.waitForSelector('html[lang=de] .signal.green')
  if (checkCatalog) {
    await page.setViewportSize({ width: 360, height: 640 })
    await page.waitForSelector('.hero-reason')
    await click('filter')
    const rating = page.getByLabel('Deine IMDb-Bewertung')
    await page.getByRole('button', { name: 'Listen laden' }).press('Enter')
    await page.getByLabel('Eigene IMDb-Liste').waitFor()
    assert.equal(await page.getByLabel('IMDb-Watchlist').inputValue(), 'any')
    await rating.focus()
    await rating.press('ArrowDown')
    assert.equal(await rating.inputValue(), 'rated')
    assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await click('apply')
    await page.waitForSelector('.grid .rated')
    await click('reset')
    await checkHelp('recommendations', 'Warum diese Auswahl?', /Familienfilme/)
    await click('nav:graph')
    await checkHelp('universe', 'So liest du den Filmkosmos', /Eine Linie/)
    await page.getByRole('slider', { name: 'Erstes Erscheinungsjahr' }).press('ArrowRight')
    await page.getByRole('button', { name: 'Jahre zurücksetzen' }).click()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
    await page.setViewportSize({ width: 1440, height: 940 })
  }
  await click('settings')
  await page.selectOption('#language', 'en')
  await page.waitForSelector('html[lang=en] .signal.green')
  assert.equal(await page.locator('[data-act="nav:rated"]').innerText(), 'Ratings')
  await click('close')
  if (checkCatalog) await checkCatalog(click)
  await click('nav:home')
  await click('filter')
  await page.getByLabel('Your IMDb rating').selectOption('rated')
  await click('apply')
  rejectRatings = true
  await page.reload()
  await page.waitForSelector('.signal:not(.loading)')
  await page.getByText('Your ratings are unavailable').waitFor()
  assert.equal(await page.locator('.hero,.grid .card').count(), 0)
  await click('settings')
  assert.match(await page.locator('.settings [data-status]').innerText(), /IMDb rejected the ratings request/)
  const before = reads
  const [ratingsPage] = await Promise.all([
    ctx.waitForEvent('page'),
    page.locator('.settings a[href="https://www.imdb.com/list/ratings/"]').click(),
  ])
  await ratingsPage.waitForLoadState()
  await ratingsPage.close()
  await page.bringToFront()
  // Flush pending permission checks before counting background tabs.
  const checks = await page.evaluate(async () => {
    window.dispatchEvent(new Event('focus'))
    await chrome.permissions.contains({ origins: ['https://www.imdb.com/*'] })
    return window.ratingChecks
  })
  assert.equal(checks, 1)
  assert.equal(reads, before)
  rejectRatings = false
  await click('checkIMDb')
  await page.waitForSelector('.signal.green')
  assert.equal(reads, before + 1)
  await click('close')
  await page.waitForSelector('.grid .rated')
  await click('reset')
  const personal = await ctx.newPage()
  await personal.goto(aliasURL)
  await page.bringToFront()
  await page.reload()
  await page.waitForSelector('.signal.green')
  assert.equal(await page.evaluate(() => window.ratingChecks), 0)
  assert.equal(personal.url(), aliasURL)
  const loaded = reads
  await page.evaluate(async () => {
    const now = Date.now
    Date.now = () => now() + 15 * 60 * 1000
    try {
      for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('focus'))
      await chrome.permissions.contains({ origins: ['https://www.imdb.com/*'] })
    } finally {
      Date.now = now
    }
  })
  assert.equal(reads, loaded)
  assert.equal(await page.evaluate(() => window.ratingChecks), 0)
  assert.equal(personal.isClosed(), false)
  await personal.close()
  assert.deepEqual(errors, [])
  console.log('IMDb test account, updated rating, note and reload OK')
} finally {
  await ctx.close()
}

if (process.env.FIXTURES) {
  const { checkRestart } = await import('./filter-restart.mjs')
  await checkRestart(launch, 'chrome-extension://' + id + '/index.html', root)
}
