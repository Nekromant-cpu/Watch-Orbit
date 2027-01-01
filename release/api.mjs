import { repository, updateBranch, updateFile } from './config.mjs'

const root = 'https://api.github.com/repos/' + repository
export const channel = '/contents/' + updateFile
export const feedPath = channel + '?ref=' + updateBranch
export const getJSON = (data) => JSON.parse(Buffer.from(data, 'base64').toString('utf8'))

// The token is only sent to GitHub API endpoints, never to a user-provided URL.
export async function github(path, { method = 'GET', body, optional = false, contentType } = {}) {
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
