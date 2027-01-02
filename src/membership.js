import { isId } from './catalog.js'

const mode = (value) => (['include', 'exclude'].includes(value) ? value : 'any')
export function restoreLists(saved) {
  return {
    watchlist: mode(saved?.watchlist),
    custom: mode(saved?.custom),
    listId: typeof saved?.listId === 'string' && /^ls\d{1,20}$/.test(saved.listId) ? saved.listId : '',
  }
}

export function ownedLists(source, owner) {
  if (!owner || source?.owner !== owner || !Array.isArray(source.lists)) return []
  return source.lists.filter((list) => list?.owner === owner && list.kind === 'titles' && list.accessible === true)
}

// A source must first verify the owner and every page. Never turn partial
// membership into evidence for the exclusion filter.
function members(source, owner, id) {
  if (!owner || source?.owner !== owner) return null
  let snapshot
  try {
    snapshot = source.read(id)
  } catch {
    return null
  }
  if (
    snapshot?.complete !== true ||
    snapshot.owner !== owner ||
    snapshot.id !== id ||
    !Array.isArray(snapshot.pages) ||
    snapshot.pages.length === 0
  )
    return null
  const items = new Map()
  for (const page of snapshot.pages) {
    if (!Array.isArray(page)) return null
    for (const item of page) {
      if (!isId(item?.id)) return null
      if (['movie', 'series'].includes(item.type)) items.set(item.id, item)
    }
  }
  return items
}

export function listFilter(source, owner, selection) {
  const tests = []
  const extras = new Map()
  function apply(mode, items) {
    if (!items) return false
    if (mode === 'include') for (const [id, item] of items) extras.set(id, item)
    tests.push((id) => items.has(id) === (mode === 'include'))
    return true
  }
  if (selection.watchlist !== 'any' && !apply(selection.watchlist, members(source, owner, 'watchlist')))
    return null
  if (selection.custom !== 'any') {
    if (!ownedLists(source, owner).some((list) => list.id === selection.listId)) return null
    if (!apply(selection.custom, members(source, owner, selection.listId))) return null
  }
  return { extras, allows: (id) => tests.every((test) => test(id)) }
}
