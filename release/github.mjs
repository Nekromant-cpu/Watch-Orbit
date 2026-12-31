import { readFileSync as read } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { repository, updateBranch, updateFile, archive, signedName, addonId, compareVersions } from './config.mjs'
import { packages, nextFeed, sha256, verifySignedContents } from './packages.mjs'

const root = 'https://api.github.com/repos/' + repository
const channel = '/contents/' + updateFile
const feedPath = channel + '?ref=' + updateBranch
const getJSON = (data) => JSON.parse(Buffer.from(data, 'base64').toString('utf8'))

// The token is only sent to GitHub API endpoints, never to a user-provided URL.
async function github(path, { method = 'GET', body, optional = false, contentType } = {}) {
  const host = contentType ? 'https://uploads.github.com/repos/' + repository : root
  const headers = {
    Authorization: 'Bearer ' + process.env.GH_TOKEN,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Watch-Orbit-Release',
  }
  if (body) headers['Content-Type'] = contentType || 'application/json'
  const response = await fetch(host + path, {
    method,
    headers,
    body: contentType ? body : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  })
  if (optional && response.status === 404) return null
  if (!response.ok) throw Error('GitHub ' + method + ' ' + path + ' returned HTTP ' + response.status)
  return response.json()
}
export function checkTarget({ version, ref, sha, target, requested, main, run, tag, release, feed }) {
  assert.equal(ref, 'refs/heads/main', 'Only the protected main branch may publish')
  assert.match(sha, /^[a-f0-9]{40}$/)
  assert.equal(sha, main, 'The release must use the current main commit')
  assert.equal(target, repository)
  assert.equal(requested, 'v' + version, 'Requested tag must match package.json')
  assert.equal(run?.head_sha, sha)
  assert.equal(run?.event, 'push')
  assert.equal(run?.head_branch, 'main')
  assert.equal(run?.conclusion, 'success', 'Wait for the independent main tests to pass')
  if (tag) assert.equal(tag.sha, sha, 'This tag already belongs to a different commit')
  if (release) {
    assert.equal(release.tag_name, requested)
    assert.equal(release.prerelease, false)
    if (!release.draft) assert.ok(tag, 'Published release is missing its tag')
    if (!tag) assert.equal(release.target_commitish, sha)
  }
  for (const entry of feed.addons[addonId].updates)
    assert.ok(compareVersions(entry.version, version) <= 0, 'Cannot downgrade a published version')
}

async function verifiedDownload(url, expected) {
  const parsed = new URL(url)
  assert.equal(parsed.origin, 'https://github.com')
  assert.ok(parsed.pathname.startsWith('/' + repository + '/releases/download/'))
  for (let n = 0; n < 6; n++) {
    const response = await fetch(parsed, { signal: AbortSignal.timeout(60000) })
    if (response.ok) {
      assert.equal(
        sha256(new Uint8Array(await response.arrayBuffer())),
        sha256(expected),
        'Public release asset hash mismatch',
      )
      return
    }
    await delay(5000)
  }
  throw Error('The public release asset is not available yet. Retry this workflow.')
}

async function releaseBuild(publish) {
  const { manifest, firefox, chromium } = packages()
  const sha = process.env.GITHUB_SHA,
    version = manifest.version
  const requested = process.env.RELEASE_TAG
  assert.equal(requested, 'v' + version)
  const [main, runs, tag, releases, pointer] = await Promise.all([
    github('/commits/main'),
    github('/actions/workflows/checks.yml/runs?event=push&branch=main&head_sha=' + sha + '&per_page=1'),
    github('/git/ref/tags/' + requested, { optional: true }).then((tag) =>
      tag ? github('/commits/' + requested) : null,
    ),
    github('/releases?per_page=100'),
    github(feedPath),
  ])
  let release = releases.find((r) => r.tag_name === requested)
  const feed = getJSON(pointer.content)
  checkTarget({
    version,
    ref: process.env.GITHUB_REF,
    sha,
    target: process.env.GITHUB_REPOSITORY,
    requested,
    main: main.sha,
    run: runs.workflow_runs[0],
    tag,
    release,
    feed,
  })
  if (!publish) {
    console.log('Verified release tag, protected main commit, CI status and existing update channel.')
    return
  }
  const signed = read('dist/' + signedName)
  verifySignedContents(firefox, signed)
  const next = nextFeed(feed, manifest, signed)
  if (!release) {
    release = await github('/releases', {
      method: 'POST',
      body: {
        tag_name: requested,
        target_commitish: sha,
        name: 'Watch Orbit ' + version,
        draft: true,
        body:
          'Firefox: download the signed XPI and open it from the Add-ons Manager using Install Add-on From File. Existing installations on this channel update automatically.\n\nChrome and Edge: extract the Chromium ZIP and load the folder in developer mode. See the [installation and privacy notes](https://github.com/' +
          repository +
          '/blob/' +
          requested +
          '/README.md).',
      },
    })
  }
  const assets = [
    [signedName, signed, 'application/x-xpinstall'],
    [archive('chromium'), chromium, 'application/zip'],
  ]
  for (const [name, bytes, contentType] of assets) {
    const existing = release.assets.find((asset) => asset.name === name)
    if (existing) {
      if (existing.digest) assert.equal(existing.digest, sha256(bytes), 'Refusing to overwrite an existing asset')
      continue
    }
    await github('/releases/' + release.id + '/assets?name=' + encodeURIComponent(name), {
      method: 'POST',
      body: bytes,
      contentType,
    })
  }
  assert.equal((await github('/commits/main')).sha, sha, 'main changed during signing')
  if (release.draft)
    await github('/releases/' + release.id, { method: 'PATCH', body: { draft: false, make_latest: 'true' } })
  assert.equal((await github('/commits/' + requested)).sha, sha)
  for (const [name, bytes] of assets)
    await verifiedDownload(
      'https://github.com/' + repository + '/releases/download/' + requested + '/' + name,
      bytes,
    )
  if (JSON.stringify(feed) !== JSON.stringify(next)) {
    // Compare-and-swap prevents a concurrent release from overwriting the channel.
    await github(channel, {
      method: 'PUT',
      body: {
        message: 'Publish Firefox update ' + requested,
        branch: updateBranch,
        sha: pointer.sha,
        content: Buffer.from(JSON.stringify(next, null, 2) + '\n').toString('base64'),
      },
    })
  }
  assert.deepEqual(getJSON((await github(feedPath)).content), next)
  console.log('Verified both public downloads and the Firefox update channel for ' + requested)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(['preflight', 'publish'].includes(process.argv[2]))
  await releaseBuild(process.argv[2] === 'publish')
}
