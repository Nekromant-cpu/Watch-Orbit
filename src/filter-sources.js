export { listSource } from './imdb-lists.js'

// Only isolated tests supply streaming offers. See docs/discovery-sources.md.
export function offerSource() {
  return null
}
