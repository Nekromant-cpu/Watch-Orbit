import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync } from 'fflate'
import { repository, addonId, assetURL, updateURL, checkVersion, compareVersions } from '../release/config.mjs'
import { verifySignedContents, nextFeed, validatePackages, sha256 } from '../release/packages.mjs'
import { sign } from '../release/mozilla.mjs'
import { checkTarget } from '../release/github.mjs'

const version = '1.2.0'
const sha = 'a'.repeat(40)
const base = { name: 'Watch Orbit', manifest_version: 3, version, host_permissions: ['https://www.imdb.com/*'] }
const gecko = { id: addonId, update_url: updateURL, strict_min_version: '140.0' }
const manifest = { ...base, browser_specific_settings: { gecko } }
const extension = (meta, extra = {}) =>
  zipSync({ 'manifest.json': Buffer.from(JSON.stringify(meta)), 'app.js': Buffer.from('1'), ...extra })
const unsigned = extension(manifest)
const signed = extension(manifest, {
  'META-INF/manifest.mf': Buffer.from('mock'),
  'META-INF/mozilla.rsa': Buffer.from('mock'),
})
const feed = { addons: { [addonId]: { updates: [] } } }

test('Both targets use the same files, with separate self-hosted and store packaging', () => {
  validatePackages(unsigned, extension({ ...base, key: 'test' }), version)
  assert.throws(() => validatePackages(unsigned, extension({ ...base, key: 'test' }), version, { store: true }))
  const store = extension({ ...base, browser_specific_settings: { gecko: { ...gecko, update_url: undefined } } })
  validatePackages(store, extension(base), version, { store: true })
  assert.throws(() => validatePackages(store, extension(base), version))
  assert.throws(() =>
    validatePackages(unsigned, extension({ ...base, key: 'test' }, { 'app.js': Buffer.from('2') }), version),
  )
})
test('Update history preserves older versions and rejects substitutions, invalid versions and downgrades', () => {
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0)
  for (const candidate of ['01.2.0', '1.2.3-beta', 'v1.2.3', '1.0', '1.65536.0', '0.0.0'])
    assert.throws(() => checkVersion(candidate))
  const first = nextFeed(feed, manifest, signed)
  assert.equal(first.addons[addonId].updates[0].update_link, assetURL(version))
  assert.equal(first.addons[addonId].updates[0].update_hash, sha256(signed))
  assert.deepEqual(nextFeed(first, manifest, signed), first)
  assert.throws(() => nextFeed(first, manifest, unsigned))
  const second = nextFeed(first, { ...manifest, version: '1.2.1' }, signed)
  assert.equal(second.addons[addonId].updates.length, 2)
  assert.throws(() => nextFeed(second, manifest, signed))
})
test('A matching Mozilla package may add signature files only', () => {
  verifySignedContents(unsigned, signed)
  assert.throws(() => verifySignedContents(unsigned, unsigned))
  assert.throws(() => verifySignedContents(extension(manifest, { 'app.js': Buffer.from('2') }), signed))
})
test('Only a matching stable release on the tested main commit may advance the channel', () => {
  const ready = {
    version,
    ref: 'refs/heads/main',
    sha,
    main: sha,
    requested: 'v' + version,
    target: repository,
    feed,
    run: { head_sha: sha, head_branch: 'main', event: 'push', conclusion: 'success' },
  }
  checkTarget(ready)
  for (const invalid of [
    { ref: 'refs/tags/v1.2.0' },
    { main: 'old' },
    { target: 'someone/fork' },
    { requested: 'v1.2.1' },
    { tag: { sha: 'other' } },
    { run: { ...ready.run, conclusion: 'failure' } },
    { run: { ...ready.run, event: 'pull_request' } },
    { release: { tag_name: 'v1.2.0', prerelease: true } },
  ])
    assert.throws(() => checkTarget({ ...ready, ...invalid }))
})

function mock({ existing = false, pending = false, invalid = false, badHash = false, badURL = false } = {}) {
  const calls = []
  const record = {
    id: 1234,
    version,
    channel: 'unlisted',
    source: existing ? 'uploaded' : null,
    file: {
      status: pending ? 'awaiting_review' : 'public',
      hash: badHash ? 'sha256:0' : sha256(signed),
      url: badURL
        ? 'https://example.com/a.xpi'
        : 'https://addons.mozilla.org/firefox/downloads/file/1234/sample.xpi',
    },
  }
  const args = {
    extension: unsigned,
    version,
    source: Buffer.from('source'),
    credentials: { AMO_JWT_ISSUER: 'user:1:2', AMO_JWT_SECRET: 'dummy-test-only' },
    sleep: async () => {},
    async send(url, { method = 'GET', headers, body }) {
      const path = new URL(url).pathname
      calls.push([method, path])
      assert.equal(new URL(url).origin, 'https://addons.mozilla.org')
      assert.match(headers.Authorization, /^JWT \S+\.\S+\.\S+$/)
      if (path.endsWith('/versions/' + version + '/'))
        return existing ? Response.json(record) : new Response('', { status: 404 })
      if (path.endsWith('/upload/')) {
        assert.equal(body.get('channel'), 'unlisted')
        assert.equal(body.get('upload').size, unsigned.length)
        return Response.json({ uuid: 'a'.repeat(32) })
      }
      if (path.includes('/upload/')) return Response.json({ valid: !invalid, processed: true, version })
      if (method === 'PUT') {
        assert.equal(JSON.parse(body).version.upload, 'a'.repeat(32))
        return Response.json({ version: record })
      }
      if (method === 'PATCH') {
        assert.equal(body.get('source').name, 'Watch-Orbit-source.zip')
        return Response.json(record)
      }
      if (path.endsWith('/versions/1234/')) return Response.json(record)
      assert.ok(path.endsWith('.xpi'))
      return new Response(signed)
    },
  }
  return { args, calls }
}
test('An unlisted submission uploads sources, checks the checksum and resumes without another upload', async () => {
  for (const existing of [false, true]) {
    const { args, calls } = mock({ existing })
    assert.deepEqual(await sign(args), Buffer.from(signed))
    assert.deepEqual(
      calls.map((c) => c[0]),
      existing ? ['GET', 'GET', 'GET'] : ['GET', 'POST', 'GET', 'PUT', 'PATCH', 'GET', 'GET'],
    )
  }
})
test('No signing output for missing credentials, validation failures, pending review or bad downloads', async () => {
  const { args, calls } = mock()
  await assert.rejects(sign({ ...args, credentials: {} }), /Missing Mozilla/)
  assert.equal(calls.length, 0)
  for (const [option, error] of [
    ['pending', /pending/],
    ['invalid', /validation failed/],
    ['badHash', /checksum/],
    ['badURL', /origin/],
  ])
    await assert.rejects(sign(mock({ [option]: true }).args), error)
})
