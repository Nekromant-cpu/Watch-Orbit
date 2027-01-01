import assert from 'node:assert/strict'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { feedPath, getJSON, github } from './api.mjs'
import { addonId, checkVersion, compareVersions, repository } from './config.mjs'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))

// Only read GitHub metadata in this job. Never load code from the PR or the previous revision.
export async function selectTag({ event, run, sha, version, lock, requested }, get = github) {
  checkVersion(version)
  assert.equal(lock.version, version, 'Update the lockfile version')
  assert.equal(lock.packages[''].version, version, 'Update the root package in the lockfile')
  const tag = 'v' + version
  if (event === 'workflow_dispatch') {
    assert.equal(requested, tag, 'Requested tag must match package.json')
    return tag
  }

  assert.equal(event, 'workflow_run')
  assert.equal(run.path, '.github/workflows/checks.yml')
  assert.equal(run.event, 'push')
  assert.equal(run.conclusion, 'success')
  assert.equal(run.head_repository.full_name, repository)
  assert.equal(run.head_branch, 'main')
  assert.match(sha, /^[a-f0-9]{40}$/)
  assert.equal(run.head_sha, sha)
  if ((await get('/commits/main')).sha !== sha) return null

  // The PR base covers all commits in a rebase merge as well as squash and merge commits.
  const pulls = await get('/commits/' + sha + '/pulls')
  const merge = pulls.find(
    (pr) =>
      pr.merged_at &&
      pr.merge_commit_sha === sha &&
      pr.base.ref === 'main' &&
      pr.base.repo.full_name === repository,
  )
  if (!merge) return null
  assert.match(merge.base.sha, /^[a-f0-9]{40}$/)
  const previous = getJSON((await get('/contents/package.json?ref=' + merge.base.sha)).content)
  const change = compareVersions(version, previous.version)
  assert.ok(change >= 0, 'A release version cannot decrease')
  if (!change) return null

  const feed = getJSON((await get(feedPath)).content)
  if (feed.addons[addonId].updates.some((entry) => compareVersions(version, entry.version) <= 0)) return null
  return tag
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tag = await selectTag({
    event: process.env.GITHUB_EVENT_NAME,
    run: read(process.env.GITHUB_EVENT_PATH).workflow_run,
    sha: process.env.GITHUB_SHA,
    version: read('package.json').version,
    lock: read('package-lock.json'),
    requested: process.env.RELEASE_TAG,
  })
  const message = tag
    ? 'Selected ' + tag + ' for release checks.'
    : 'No new release version in this merge. Signing skipped.'
  console.log(message)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n')
  if (tag) appendFileSync(process.env.GITHUB_OUTPUT, 'tag=' + tag + '\n')
}
