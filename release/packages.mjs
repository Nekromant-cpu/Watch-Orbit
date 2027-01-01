import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { addonId, assetURL, updateURL, archive, signedName, checkVersion, compareVersions } from './config.mjs'

const decode = (data) => JSON.parse(Buffer.from(data).toString('utf8'))
export const sha256 = (data) => 'sha256:' + createHash('sha256').update(data).digest('hex')
export function validatePackages(firefox, chromium, version, { store = false } = {}) {
  checkVersion(version)
  const ff = unzipSync(firefox),
    cr = unzipSync(chromium)
  const manifest = decode(ff['manifest.json'])
  const chrome = decode(cr['manifest.json'])
  const gecko = manifest.browser_specific_settings.gecko
  assert.equal(gecko.id, addonId)
  assert.equal(gecko.update_url, store ? undefined : updateURL)
  assert.equal(chrome.browser_specific_settings, undefined)
  assert.equal(chrome.update_url, undefined)
  assert.equal(Boolean(chrome.key), !store)
  for (const entry of [manifest, chrome]) {
    assert.equal(entry.name, 'Watch Orbit')
    assert.equal(entry.version, version)
    assert.equal(entry.manifest_version, 3)
    assert.deepEqual(entry.host_permissions, ['https://www.imdb.com/*'])
  }
  assert.deepEqual(Object.keys(ff).sort(), Object.keys(cr).sort())
  assert.ok(ff.LICENSE && Buffer.from(ff.LICENSE).equals(read('LICENSE')), 'Missing or changed project license')
  assert.ok(ff['LICENSES.txt']?.length, 'Missing third-party notices')
  for (const filename of Object.keys(ff)) {
    assert.match(
      filename,
      /^(?:\d+\.png|index\.html|index-worker\.js|background\.js|app\.js|manifest\.json|style\.css|orbit\.svg|(?:inter|manrope)\.woff2|LICENSE|LICENSES\.txt)$/,
    )
    if (filename !== 'manifest.json') assert.equal(sha256(ff[filename]), sha256(cr[filename]), filename)
  }
  return manifest
}
export function verifySignedContents(original, signed) {
  const expected = unzipSync(original),
    actual = unzipSync(signed)
  // Firefox verifies the Mozilla signature itself. Also check that all original
  // files were preserved and that only Mozilla signature files were added.
  const signature = Object.keys(actual).filter((name) => name.startsWith('META-INF/'))
  assert.ok(
    signature.includes('META-INF/manifest.mf') &&
      signature.some((file) => file.endsWith('.rsa') || file.endsWith('.sig')),
    'Missing Firefox signature files',
  )
  assert.deepEqual(
    Object.keys(actual)
      .filter((name) => !signature.includes(name))
      .sort(),
    Object.keys(expected).sort(),
  )
  for (const name in expected)
    assert.equal(sha256(actual[name]), sha256(expected[name]), 'Signed payload differs: ' + name)
}
export function nextFeed(previous, manifest, signed) {
  const { version } = manifest
  checkVersion(version)
  const gecko = manifest.browser_specific_settings.gecko
  assert.equal(gecko.id, addonId)
  assert.equal(gecko.update_url, updateURL)
  const old = previous.addons[addonId].updates
  const update = {
    version,
    update_link: assetURL(version),
    update_hash: sha256(signed),
    applications: { gecko: { strict_min_version: gecko.strict_min_version } },
  }
  for (const existing of old) {
    const comparison = compareVersions(existing.version, version)
    assert.ok(comparison <= 0, 'Cannot downgrade a published Firefox channel')
    if (!comparison) assert.deepEqual(existing, update, 'A published version is immutable')
  }
  return { addons: { [addonId]: { updates: [...old.filter((x) => x.version !== version), update] } } }
}

export function packages() {
  const { version } = decode(read('package.json'))
  const firefox = read('dist/' + archive('firefox')),
    chromium = read('dist/' + archive('chromium'))
  const manifest = validatePackages(firefox, chromium, version)
  validatePackages(read('dist/store/' + archive('firefox')), read('dist/store/' + archive('chromium')), version, {
    store: true,
  })
  return { manifest, firefox, chromium }
}
if (process.argv[2] === 'source' && process.argv[1]?.endsWith('packages.mjs')) {
  packages()
  const source = execFileSync(
    'git',
    [
      'archive',
      '--format=zip',
      'HEAD',
      '--',
      'assets/orbit.svg',
      'src',
      'package.json',
      'package-lock.json',
      'build.mjs',
      'release/config.mjs',
      'LICENSE',
      'README.md',
      'SECURITY.md',
      'THIRD_PARTY.md',
      'BUILD.md',
    ],
    { maxBuffer: 10_000_000 },
  )
  const files = unzipSync(source)
  for (const file of [
    'BUILD.md',
    'LICENSE',
    'THIRD_PARTY.md',
    'package-lock.json',
    'src/app.js',
    'release/config.mjs',
  ])
    assert.ok(files[file])
  for (const [name, data] of Object.entries(files))
    if (!name.endsWith('/')) assert.equal(sha256(read(name)), sha256(data), 'Dirty source: ' + name)
  assert.ok(!existsSync('dist/' + signedName), 'Expected a clean release workspace')
  write('dist/Watch-Orbit-source.zip', source)
  console.log('Both targets, both store variants and the review archive match the expected release inputs.')
}
