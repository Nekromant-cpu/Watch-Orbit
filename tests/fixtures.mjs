import { gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'

// Synthetic provider data only. Host resolution is disabled in this Chromium profile.
export async function fixtures(context, page) {
  let version = 1
  let broken = false
  const datasets = []
  const values = Array.from({ length: 2504 }, (_, i) => 'tt' + (9000000 + i))
  const payloads = {
    ratings: gzipSync(values.map((id, i) => [id, 7.1, 1000 + i].join('\t')).join('\n')),
    basics: gzipSync(
      values
        .map((id, i) =>
          [
            id,
            i < 2500 ? 'movie' : 'tvSeries',
            'Index ' + i,
            'Alternate ' + i,
            0,
            i < 50 ? 1990 : i < 2500 ? 2011 : [1990, 2000, 2020, '\\N'][i - 2500],
            '\\N',
            110,
            i < 2500 ? 'Action' : 'Comedy',
          ].join('\t'),
        )
        .join('\n'),
    ),
  }
  await context.route('https://**/*', async (r) => {
    const url = new URL(r.request().url())
    const headers = { 'access-control-allow-origin': '*' }
    if (url.hostname === 'datasets.imdbws.com') {
      const method = r.request().method()
      const part = url.pathname.split('.')[1]
      datasets.push(method + ' ' + part)
      return r.fulfill({
        headers: { ...headers, 'last-modified': 'Tue, 0' + version + ' Dec 2026 12:00:00 GMT' },
        contentType: 'application/octet-stream',
        body:
          method === 'HEAD' ? '' : broken && part === 'basics' ? payloads.basics.subarray(0, 200) : payloads[part],
      })
    }
    if (['tmdb.elfhosted.com', 'v3-cinemeta.strem.io'].includes(url.hostname)) {
      const type = url.pathname.includes('/movie/') ? 'movie' : 'series'
      const genres = ['Action', 'Comedy', 'Family', 'Sci-Fi', 'Crime', 'Animation']
      const metas = Array.from({ length: 40 }, (_, i) => ({
        id: 'tt' + ((type === 'movie' ? 1000000 : 2000000) + i),
        type,
        name: 'Title ' + type + ' ' + i,
        year: i === 0 ? undefined : i % 2 ? 1990 : 2020,
        genres: [genres[i % 6]],
        description: 'Sample title description.',
        imdbRating: 7.8,
        poster: 'https://image.tmdb.org/t/p/w342/mock.jpg',
        background: 'https://image.tmdb.org/t/p/w780/mock.jpg',
      }))
      if (url.pathname.includes('search=') && type === 'movie')
        metas.unshift({ ...metas[0], id: 'tt0068646', name: 'The Godfather' })
      return r.fulfill({ headers, json: { metas } })
    }
    if (r.request().resourceType() === 'image')
      return r.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="108"><rect fill="navy" width="72" height="108"/></svg>',
      })
    return r.fulfill({ contentType: 'text/html', body: '<title>Signed out</title>' })
  })
  // Simulate the user's grant for the in-memory data endpoint, never a live host.
  await page.addInitScript(() => {
    const api = globalThis.browser ?? chrome
    const original = api.permissions.contains.bind(api.permissions)
    const isCatalog = ({ origins }) => origins?.length === 1 && origins[0] === 'https://datasets.imdbws.com/*'
    api.permissions.contains = (request) => (isCatalog(request) ? Promise.resolve(true) : original(request))
    api.permissions.request = async (request) => isCatalog(request)
  })
  await page.reload()
  return async (click) => {
    await click('nav:graph')
    await click('mode:all')
    await click('loadIndex')
    await page.waitForSelector('[data-total="2504"]')
    assert.deepEqual(datasets, ['GET ratings', 'GET basics'])
    const reads = await page.evaluate(() => window.ratingChecks)
    const start = page.getByRole('slider', { name: 'First release year' })
    const end = page.getByRole('slider', { name: 'Last release year' })
    await page.getByLabel('Include unknown years').uncheck()
    await end.press('Home')
    await page.waitForSelector('[data-total="51"][data-shown="37"]')
    assert.match(await page.locator('#branch').innerText(), /Action · 50/)
    await page.click('[data-outside=hide]')
    await page.locator('.space').press('PageDown')
    assert.match(await page.locator('.graph aside .meta').innerText(), /1990/)
    await page.selectOption('#branch', { index: 1 })
    await page.waitForSelector('[data-total="50"][data-shown="36"]')
    assert.equal(await end.inputValue(), '1990')
    await end.press('End')
    await start.press('End')
    await page.waitForSelector('[data-total="0"]')
    await page.locator('.graph aside').filter({ hasText: 'No titles match' }).waitFor()
    await click('crumb:0')
    await page.waitForSelector('[data-total="1"]')
    await click('graphType:series')
    await page.locator('.graph-trail b').filter({ hasText: 'Overview' }).waitFor()
    await page.waitForSelector('[data-total="1"][data-shown="1"]')
    assert.equal(await start.inputValue(), '2020')
    await click('graphType:all')
    await page.waitForSelector('#branch')
    // Send further inputs before the worker can finish a previous frame.
    await start.evaluate(async (input) => {
      for (const year of [2000, 1990, 2019, 1991]) {
        await new Promise(requestAnimationFrame)
        input.value = year
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
    await page.waitForSelector('[data-total="2452"]')
    await page.click('.year-reset')
    await page.waitForSelector('[data-total="2504"]')
    assert.deepEqual(datasets, ['GET ratings', 'GET basics'])
    assert.equal(await page.evaluate(() => window.ratingChecks), reads)
    for (const text of ['Action', '2010s', '2011']) {
      const option = page.locator('#branch option').filter({ hasText: text }).first()
      const key = await option.getAttribute('value')
      await page.selectOption('#branch', key)
      await page.locator('.graph-trail b').filter({ hasText: text }).waitFor()
    }
    await page.selectOption('#branch', { index: 3 })
    await page.waitForSelector('[data-total="50"]')
    await click('graphType:series')
    await page.waitForSelector('[data-total="4"]')
    await click('search')
    await page.fill('#search', 'tt9002501')
    await page.waitForSelector('[data-act="focus:tt9002501"]')
    await click('close')
    version = 2
    await page.reload()
    await page.waitForSelector('.signal.green')
    await click('nav:graph')
    await page.waitForSelector('[data-act=updateIndex]')
    assert.deepEqual(datasets, ['GET ratings', 'GET basics', 'HEAD basics'])
    broken = true
    await click('updateIndex')
    await page.locator('.index-state').filter({ hasText: 'Could not load' }).waitFor()
    await click('mode:all')
    await page.waitForSelector('[data-total="2504"]')
    await page.waitForSelector('#branch')
    broken = false
    await click('updateIndex')
    await page.waitForSelector('[data-progress]', { state: 'detached' })
    await click('settings')
    await page.waitForSelector('[data-act=forgetIndex]')
    assert.deepEqual(datasets.slice(-2), ['GET ratings', 'GET basics'])
    await click('forgetIndex')
    await page.waitForSelector('.settings [data-act=loadIndex]')
    await click('close')
    console.log(
      'Catalog opt-in, navigation, index search, version check, interrupted update, retry and removal OK',
    )
  }
}
