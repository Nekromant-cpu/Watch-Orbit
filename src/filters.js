import { genres } from './discovery.js'

export const filterDefaults = { format: 'all', rating: 'unrated', genre: '', score: 0, mins: 0, year: 0 }
export const runtimes = [30, 45, 60, 90, 120, 150]
export const scores = [6, 7, 8, 9]

export function restoreFilters(saved) {
  const values = { ...filterDefaults }
  if (saved?.version !== 1) return values
  if (['movie', 'series'].includes(saved.format)) values.format = saved.format
  if (['rated', 'any'].includes(saved.rating)) values.rating = saved.rating
  if (genres.includes(saved.genre)) values.genre = saved.genre
  if (scores.includes(saved.score)) values.score = saved.score
  if (runtimes.includes(saved.mins)) values.mins = saved.mins
  if (Number.isInteger(saved.year) && saved.year >= 1888 && saved.year <= new Date().getFullYear())
    values.year = saved.year
  return values
}

export function accepts(t, filters) {
  return (
    (filters.format === 'all' || filters.format === t.type) &&
    (!filters.genre || t.genres.includes(filters.genre)) &&
    (!filters.year || filters.year === t.year) &&
    (!filters.mins || (t.runtime > 0 && t.runtime <= filters.mins)) &&
    t.score >= filters.score
  )
}
