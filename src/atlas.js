import { t as tr, language } from './i18n.js'
const host = { origins: ['https://datasets.imdbws.com/*'] }
const api = globalThis.browser ?? chrome
export const atlas = { ready: false, loading: false, error: '', count: 0, newer: false }
let worker,
  jobID = 0
const work = new Map()
const failure = () => tr('Could not load the IMDb catalog. Check your connection and site permission.')
function stop() {
  worker?.terminate()
  worker = null
  for (const task of work.values()) task.reject(Error(failure()))
  work.clear()
  atlas.ready = false
  atlas.loading = false
}
export function askIndex(op, args, progress) {
  if (!worker) {
    worker = new Worker('index-worker.js')
    worker.onmessage = ({ data }) => {
      const task = work.get(data.id)
      if (!task) return
      if (data.progress) return task.progress?.(data.progress)
      work.delete(data.id)
      if (data.error) task.reject(Error(failure()))
      else task.resolve(data.result)
    }
    worker.onerror = stop
  }
  const id = ++jobID
  return new Promise((resolve, reject) => {
    work.set(id, { resolve, reject, progress })
    worker.postMessage({ id, op, args, language })
  })
}
let revision = 0
export function cancelIndex() {
  revision++
  stop()
  Object.assign(atlas, { error: '', count: 0, newer: false })
}
export async function activateIndex({ update = false, automatic = false } = {}, progress) {
  if (atlas.loading) return
  const token = ++revision
  atlas.loading = true
  atlas.error = ''
  try {
    const allowed = await (automatic ? api.permissions.contains(host) : api.permissions.request(host))
    if (!allowed) {
      if (!automatic) atlas.error = tr('Watch Orbit needs access to datasets.imdbws.com to load the full catalog.')
      return
    }
    if (token !== revision) return
    const result = await askIndex('load', { update, remember: true, automatic }, progress)
    if (token !== revision) return
    Object.assign(atlas, result, { ready: true })
    await api.storage.local.set({ useAtlas: result.saved }).catch(() => {})
  } catch {
    if (token === revision) atlas.error = failure()
  } finally {
    if (token === revision) atlas.loading = false
  }
}
export async function forgetIndex() {
  cancelIndex()
  await api.storage.local.remove('useAtlas')
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('orbit-title-index')
    request.onsuccess = resolve
    request.onerror = request.onblocked = reject
  })
}
