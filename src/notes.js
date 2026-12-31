import { isId } from './catalog.js'

const format = 'watch-orbit-notes-1'
function prefix(account) {
  if (!/^ur\d{1,14}$/.test(account)) throw Error('Missing account')
  return 'note.' + account + '.'
}
// The digest guards against accidentally selecting another account's backup.
// It is not encryption. The file contains readable notes and title IDs.
async function owner(account) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prefix(account)))
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function makeBackup(account, storage) {
  const key = prefix(account)
  const notes = {}
  for (const [name, text] of Object.entries(storage)) {
    if (name.startsWith(key) && isId(name.slice(key.length)) && typeof text === 'string' && text.trim())
      notes[name.slice(key.length)] = text
  }
  return { format, owner: await owner(account), notes }
}
export async function missingNotes(account, storage, backup) {
  const key = prefix(account)
  if (
    backup?.format !== format ||
    backup.owner !== (await owner(account)) ||
    !backup.notes ||
    typeof backup.notes !== 'object' ||
    Array.isArray(backup.notes)
  )
    throw Error('Invalid notes or account')
  const result = {}
  for (const [id, text] of Object.entries(backup.notes)) {
    if (!isId(id) || typeof text !== 'string' || !text.trim() || text.length > 850) throw Error('Invalid note')
    if (!Object.hasOwn(storage, key + id)) result[key + id] = text
  }
  return result
}
