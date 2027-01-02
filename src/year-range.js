// Null endpoints follow the available data until the viewer chooses a range.
export const allYears = () => ({ from: null, to: null, unknown: true, hide: false })

export function matchesYear(year, range) {
  if (!year) return range.unknown
  return range.from == null || (year >= range.from && year <= range.to)
}

export function yearBounds(items) {
  let min = Infinity,
    max = 0
  for (const { year } of items) {
    if (year > 0) {
      min = Math.min(min, year)
      max = Math.max(max, year)
    }
  }
  return { min: max ? min : null, max: max || null }
}
