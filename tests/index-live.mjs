// Optional, downloads the public IMDb datasets once into a disposable browser profile.
import { chromium } from 'playwright-core'
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = await mkdtemp(join(tmpdir(), 'orbit-index-'))
const { key, optional_host_permissions, content_security_policy } = JSON.parse(
  await readFile('dist/chromium/manifest.json'),
)
const id = createHash('sha256')
  .update(Buffer.from(key, 'base64'))
  .digest('hex')
  .slice(0, 32)
  .replace(/./g, (n) => 'abcdefghijklmnop'[parseInt(n, 16)])
let context
try {
  await writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({
      name: 'Orbit index test',
      version: '1.0',
      manifest_version: 3,
      host_permissions: optional_host_permissions,
      key,
      content_security_policy,
    }),
  )
  await build({
    entryPoints: ['src/index-worker.js'],
    outfile: join(dir, 'index-worker.js'),
    target: 'es2022',
    bundle: true,
  })
  await writeFile(join(dir, 'test.html'), '<!doctype html><title>Orbit index test</title>')
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
  })
  const page = await context.newPage()
  page.on('console', (m) => console.log(m.text()))
  page.on('requestfailed', (r) => console.log(r.failure()))
  await page.goto('chrome-extension://' + id + '/test.html')
  const result = await page.evaluate(async () => {
    let worker,
      last = 0
    const run = (op, args = {}) =>
      new Promise((resolve, reject) => {
        const start = performance.now()
        worker.onmessage = ({ data }) => {
          if (data.progress) {
            if (data.progress.bytes > last + 30000000)
              console.log(Math.round((last = data.progress.bytes) / 1000000) + ' MB')
            return
          }
          console.log(op + ' ' + Math.round(performance.now() - start) + ' ms')
          if (data.error) reject(Error(op + ' failed'))
          else resolve(data.result)
        }
        worker.onerror = (e) => reject(Error(e.message))
        worker.postMessage({ id: 1, op, args })
      })
    worker = new Worker('index-worker.js')
    const first = await run('load')
    console.log(JSON.stringify(first))
    const { usage, usageDetails } = await navigator.storage.estimate()
    worker.terminate()
    worker = new Worker('index-worker.js')
    const next = await run('load')
    const root = await run('section')
    const hits = await run('find', 'tt0816692')
    const search = await run('find', 'Interstellar')
    const recs = await run('candidates', {
      profiles: [
        { genres: ['Action', 'Crime'], years: [2010] },
        { genres: ['Animation', 'Family'], years: [2021] },
      ],
      seen: [],
      now: 2026,
    })
    worker.terminate()
    return {
      usage,
      usageDetails,
      next,
      root: root.total,
      groups: root.children.length,
      first: hits[0]?.title,
      search: search.length,
      recs: recs.length,
    }
  })
  console.log(result)
  assert.ok(result.next.saved)
  assert.equal(result.root, result.next.count)
  assert.equal(result.first, 'Interstellar')
  assert.ok(result.search > 0 && result.recs > 0)
} finally {
  await context?.close()
  await rm(dir, { recursive: true, force: true })
}
