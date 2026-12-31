// Mozilla Add-ons API v5. Keep the step with AMO credentials free of third-party imports.
import { createHmac, randomUUID, createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { addonId, archive, checkVersion, signedName } from './config.mjs'

const api = 'https://addons.mozilla.org/api/v5/addons/'
const addon = 'addon/' + encodeURIComponent(addonId) + '/'
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
function authorization({ AMO_JWT_ISSUER: issuer, AMO_JWT_SECRET: secret }) {
  if (!issuer?.trim() || !secret?.trim()) throw Error('Missing Mozilla credentials in firefox-signing.')
  const now = Math.floor(Date.now() / 1000)
  const jwt =
    encode({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encode({ iss: issuer.trim(), jti: randomUUID(), iat: now, exp: now + 90 })
  return 'JWT ' + jwt + '.' + createHmac('sha256', secret.trim()).update(jwt).digest('base64url')
}

// Never include authentication headers, response bodies, account IDs or signed URLs in logs.
export async function sign({ version, extension, source, credentials, send = fetch, sleep = delay }) {
  checkVersion(version)
  async function request(path, method = 'GET', body, optional = false) {
    const headers = {
      Authorization: authorization(credentials),
      'User-Agent': 'Watch-Orbit-Release/1.2',
      Accept: 'application/json',
    }
    if (typeof body === 'string') headers['Content-Type'] = 'application/json'
    const response = await send(api + path, {
      method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
    })
    if (optional && response.status === 404) return null
    if (!response.ok)
      throw Error(
        'AMO ' +
          method +
          ' ' +
          path.split('/')[0] +
          ' returned HTTP ' +
          response.status +
          '. Check the Developer Hub for account, version and review status.',
      )
    return response.json()
  }
  async function poll(path, attempts, complete) {
    for (let i = 0; i < attempts; i++) {
      const data = await request(path)
      if (complete(data)) return data
      if (i + 1 < attempts) await sleep(i < 5 ? 4000 : 15000)
    }
    throw Error('Mozilla review is pending. Re-run the same workflow after approval to resume this version.')
  }
  // Recover the existing version after a review delay or an interrupted release.
  const versions = addon + 'versions/'
  let record = await request(versions + version + '/', 'GET', undefined, true)
  const submitted = !record
  if (submitted) {
    const form = new FormData()
    form.set('channel', 'unlisted')
    form.set('upload', new Blob([extension], { type: 'application/zip' }), archive('firefox'))
    const { uuid } = await request('upload/', 'POST', form)
    if (!/^[a-f\d-]{32,36}$/i.test(uuid)) throw Error('Invalid AMO upload reference.')
    const report = await poll('upload/' + uuid + '/', 35, (result) => result.processed)
    if (!report.valid) {
      const ids = (report.validation?.messages ?? [])
        .filter((x) => x.type === 'error')
        .map((x) => String(x.id).replace(/[^\w.,-]/g, ''))
        .slice(0, 8)
      throw Error('Mozilla validation failed. ' + ids.join(' '))
    }
    if (report.version && report.version !== version) throw Error('AMO received an unexpected version.')
    const response = await request(addon, 'PUT', JSON.stringify({ version: { upload: uuid } }))
    record = response.version
  }
  if (
    !Number.isSafeInteger(record?.id) ||
    (record.version && record.version !== version) ||
    (record.channel && record.channel !== 'unlisted')
  )
    throw Error('Unexpected AMO version or channel.')
  const path = versions + record.id + '/'
  if (submitted || !record.source) {
    const form = new FormData()
    form.set('source', new Blob([source], { type: 'application/zip' }), 'Watch-Orbit-source.zip')
    await request(path, 'PATCH', form)
  }
  const approved = await poll(path, 86, (result) => {
    if (result.version !== version || result.channel !== 'unlisted')
      throw Error('Unexpected AMO version or channel.')
    if (result.file?.status === 'disabled')
      throw Error('Mozilla has disabled this version. Review the submission in the Developer Hub.')
    return result.file?.status === 'public'
  })
  const file = new URL(approved.file.url)
  if (file.origin !== 'https://addons.mozilla.org' || file.username || file.password)
    throw Error('Unexpected signed download origin.')
  // Fetch strips authorization on cross-origin redirects to the download CDN.
  const response = await send(file, {
    headers: { Authorization: authorization(credentials) },
    signal: AbortSignal.timeout(90000),
  })
  if (!response.ok) throw Error('Could not download the signed XPI from Mozilla.')
  const bytes = Buffer.from(await response.arrayBuffer())
  if (approved.file.hash !== 'sha256:' + createHash('sha256').update(bytes).digest('hex'))
    throw Error('Mozilla file checksum mismatch.')
  return bytes
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  const bytes = await sign({
    version,
    credentials: process.env,
    extension: await readFile('dist/' + archive('firefox')),
    source: await readFile('dist/Watch-Orbit-source.zip'),
  })
  await writeFile('dist/' + signedName, bytes)
  console.log('Downloaded the signed Firefox package and verified the Mozilla checksum.')
}
