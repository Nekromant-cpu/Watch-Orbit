import { cp, mkdtemp, rm } from 'node:fs/promises'
import { build } from 'esbuild'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { fixtures } from './fixtures.mjs'

export async function checkRestart(launch, path, root) {
  const temp = await mkdtemp(join(tmpdir(), 'orbit-discover-'))
  const profile = join(temp, 'profile')
  const extension = join(temp, 'extension')
  async function visit(directory, check) {
    const context = await launch(directory, extension)
    try {
      const page = await context.newPage()
      await page.goto(path)
      await fixtures(context, page)
      await page.waitForSelector('[data-act=filter]')
      const click = (action) =>
        page
          .locator('[data-act="' + action + '"]')
          .first()
          .click()
      await check(page, click)
    } finally {
      await context.close()
    }
  }

  async function defaults(page, click) {
    await page.waitForSelector('[data-act="type:all"][aria-pressed=true]')
    await click('filter')
    assert.equal(await page.locator('[name=rating]').inputValue(), 'unrated')
    assert.equal(await page.locator('[name=genre]').inputValue(), '')
    assert.equal(await page.locator('[name=provider]:checked').count(), 0)
  }

  try {
    // Keep the release build intact. Use its UI with a synthetic offer source.
    await cp(root, extension, { recursive: true })
    await build({
      bundle: true,
      target: 'es2022',
      entryPoints: ['src/app.js'],
      outfile: join(extension, 'app.js'),
      plugins: [
        {
          name: 'synthetic-offers',
          setup(builder) {
            builder.onResolve({ filter: /^\.\/(filter-sources|imdb)\.js$/ }, () => ({
              path: resolve('tests/offer-fixture.mjs'),
            }))
          },
        },
      ],
    })
    await visit(profile, async (page, click) => {
      await page.setViewportSize({ width: 360, height: 640 })
      await click('filter')
      await page.selectOption('[name=watchlist]', 'include')
      await click('loadLists')
      await page.selectOption('[name=listId]', 'ls2')
      await page.selectOption('[name=custom]', 'exclude')
      await click('apply')
      await page.waitForSelector('.grid [data-act="details:tt5000000"]')
      assert.equal(await page.locator('.hero,.grid .card').count(), 1)
      await page.waitForFunction(async () => (await chrome.storage.local.get('discovery')).discovery?.needsAccount)
    })
    await visit(profile, async (page, click) => {
      await page.setViewportSize({ width: 360, height: 640 })
      await page.waitForSelector('.grid [data-act="details:tt5000000"]')
      await click('reset')
      const toggle = page.getByRole('switch', { name: 'Included in my subscriptions' })
      await toggle.press('Space')
      await page.getByText('Choose a service in Filters.').first().waitFor()
      assert.equal(await page.locator('.hero,.card').count(), 0)
      await toggle.press('Space')
      await click('type:series')
      await click('filter')
      await page.selectOption('[name=rating]', 'any')
      await page.selectOption('[name=genre]', 'Comedy')
      await page.selectOption('[name=year]', '1990')
      await page.selectOption('[name=score]', '7')
      await page.getByLabel('Netflix').press('Space')
      await page.getByLabel('Disney+').press('Space')
      await click('apply')
      await page.waitForSelector('.grid .card')
      await toggle.press('Space')
      // The genre and year leave only titles 1 mod 6, all on the second service.
      assert.equal(await page.locator('.grid .card').count(), 6)
      assert.match(await page.locator('#selected-services').innerText(), /Netflix or Disney/)
      await toggle.press('Space')
      await page.waitForFunction(
        async () => (await chrome.storage.local.get('discovery')).discovery?.year === 1990,
      )
    })
    await visit('', defaults)
    await visit(profile, async (page, click) => {
      await page.waitForSelector('[data-act="type:series"][aria-pressed=true]')
      assert.match(await page.locator('.active-filter').innerText(), /Comedy/)
      const toggle = page.getByRole('switch')
      assert.equal(await toggle.isChecked(), false)
      await toggle.press('Space')
      assert.equal(await page.locator('.grid .card').count(), 6)
      await page.waitForFunction(
        async () => (await chrome.storage.local.get('discovery')).discovery?.services.enabled,
      )
    })
    await visit(profile, async (page, click) => {
      const toggle = page.getByRole('switch')
      assert.equal(await toggle.isChecked(), true)
      await page.waitForSelector('.grid .card')
      await click('settings')
      await page.selectOption('#region', 'ch')
      await click('close')
      await page.getByText(/Disney\+ \(Unavailable\)/).waitFor()
      assert.equal(await page.locator('.hero,.card').count(), 0)
      await toggle.press('Space')
      await page.waitForSelector('.hero')
      await click('filter')
      assert.equal(await page.locator('[name=provider]:checked').count(), 2)
      assert.deepEqual(
        await page
          .locator('#filters')
          .evaluate((el) =>
            Object.fromEntries(
              [...new FormData(el)].filter(([k]) => ['rating', 'genre', 'year', 'score', 'mins'].includes(k)),
            ),
          ),
        { rating: 'any', genre: 'Comedy', year: '1990', score: '7', mins: '0' },
      )
      await click('close')
      await click('settings')
      await page.selectOption('#language', 'de')
      await click('close')
      await page.setViewportSize({ width: 320, height: 568 })
      await page.getByRole('switch', { name: 'In meinen Abos enthalten' }).press('Space')
      await page.getByText(/Disney\+ \(Nicht verfügbar\)/).waitFor()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await click('filter')
      assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
      await page.locator('dialog [data-act="reset"]').click()
      await page.waitForFunction(async () => !(await chrome.storage.local.get('discovery')).discovery)
    })
    await visit(profile, defaults)
    console.log('Discover preferences restored after browser restart, isolated and reset OK')
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 })
  }
}
