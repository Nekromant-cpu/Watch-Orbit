import { setLanguage } from './i18n.js'
import { createIndex, catalogIndex, readGzip } from './index-core.js'

const base = 'https://datasets.imdbws.com/title.'
const options = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }
const url = (part) => base + part + '.tsv.gz'
const database = 'orbit-title-index'
const schema = 1
let index

function job(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function open() {
  const request = indexedDB.open(database, 1)
  request.onupgradeneeded = () => request.result.createObjectStore('index')
  return job(request)
}
async function readCache() {
  const db = await open()
  try {
    const meta = await job(db.transaction('index').objectStore('index').get('meta'))
    if (!meta || meta.schema !== schema) return null
    const chunks = []
    for (let i = 0; i < meta.length; i++) {
      const row = await job(db.transaction('index').objectStore('index').get(i))
      if (!row) return null
      chunks.push(row)
    }
    return { ...meta, chunks }
  } finally {
    db.close()
  }
}
async function saveCache({ chunks, count }, version) {
  const db = await open()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('index', 'readwrite')
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
      const store = tx.objectStore('index')
      store.clear()
      chunks.forEach((v, i) => store.put(v, i))
      store.put({ length: chunks.length, count, version, schema }, 'meta')
    })
  } finally {
    db.close()
  }
}
const stamp = (r) => r.headers.get('last-modified') || r.headers.get('etag')
async function load({ update = false, remember = true, automatic = false }, notify) {
  if (!update && remember) {
    const cached = await readCache().catch(() => null)
    if (cached) {
      const check = await fetch(url('basics'), { ...options, method: 'HEAD', signal: AbortSignal.timeout(20000) })
      if (!check.ok) throw Error()
      index = catalogIndex(cached)
      return {
        saved: true,
        count: cached.count,
        version: cached.version,
        newer: !!stamp(check) && stamp(check) !== cached.version,
      }
    }
  }
  if (automatic) throw Error('Missing index')
  const builder = createIndex()
  let bytes = 0,
    last = 0,
    version
  for (const part of ['ratings', 'basics']) {
    const response = await fetch(url(part), { ...options, signal: AbortSignal.timeout(900000) })
    if (!response.ok || !response.body) throw Error()
    if (part === 'basics') version = stamp(response)
    const total = part === 'basics' ? Number(response.headers.get('content-length')) + bytes : 0
    const stream = response.body.pipeThrough(
      new TransformStream({
        transform(chunk, c) {
          bytes += chunk.byteLength
          if (performance.now() - last > 250) {
            last = performance.now()
            notify({ bytes, total })
          }
          c.enqueue(chunk)
        },
      }),
    )
    await readGzip(stream, part === 'ratings' ? builder.rating : builder.title)
  }
  notify({ bytes, total: bytes, saving: true })
  const data = builder.finish()
  const saved =
    remember &&
    (await saveCache(data, version).then(
      () => true,
      () => false,
    ))
  index = catalogIndex(data)
  return { count: data.count, version, saved }
}
self.onmessage = async ({ data: { id, op, args, language } }) => {
  try {
    setLanguage(language)
    const result = op === 'load' ? await load(args, (progress) => postMessage({ id, progress })) : index[op](args)
    postMessage({ id, result })
  } catch {
    postMessage({ id, error: true })
  }
}
