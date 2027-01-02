import { t as tr, locale } from './i18n.js'
import { esc } from './views.js'

export function restoreServices(saved) {
  const values = Array.isArray(saved?.providers) ? saved.providers : []
  const providers = [...new Set(values.filter((id) => typeof id === 'string' && /^[a-z0-9._-]{1,64}$/i.test(id)))]
  return { enabled: saved?.enabled === true, providers }
}

// Only complete, current, title-specific snapshots can establish absence.
// A provider on one offer and a subscription on another never combine.
export function included(item, region, selection, source, now) {
  if (!selection.enabled) return true
  const allowed = selection.providers.filter((id) =>
    source?.providers.some((p) => p.id === id && p.regions.includes(region)),
  )
  if (!allowed.length) return null
  let data
  try {
    data = source.lookup(item.id, item.type, region)
  } catch {
    return null
  }
  // A freshly returned snapshot can be newer than the start of the lookup.
  now ??= Date.now()
  if (
    data?.complete !== true ||
    data.region !== region ||
    data.id !== item.id ||
    data.type !== item.type ||
    !Number.isFinite(data.checkedAt) ||
    !Number.isFinite(data.expiresAt) ||
    !(data.checkedAt <= now && data.expiresAt > now) ||
    !Array.isArray(data.offers)
  )
    return null
  let unknown = false
  for (const offer of data.offers) {
    if (!offer?.provider || !offer.kind) {
      unknown = true
      continue
    }
    if (!allowed.includes(offer.provider) || offer.kind !== 'subscription') continue
    if (
      !['standard', 'addon', 'ads'].includes(offer.plan) ||
      (item.type === 'series' && offer.allSeasons !== true)
    ) {
      unknown = true
      continue
    }
    if (offer.plan === 'standard') return true
  }
  return unknown ? null : false
}

function choices(region, selection, source) {
  const selected = new Set(selection.providers)
  const providers = new Map(source?.providers.map((p) => [p.id, p]))
  for (const id of selected)
    if (!providers.has(id)) providers.set(id, { id, name: tr('Unknown service'), regions: [] })
  return [...providers.values()]
    .map(({ id, name, regions }) => ({
      id,
      name,
      available: regions.includes(region),
      checked: selected.has(id),
    }))
    .filter((p) => p.available || p.checked)
}

export function servicePicker(region, selection, source) {
  const options = choices(region, selection, source)
  if (!options.length) return ''
  return (
    '<fieldset class="services"><legend>' +
    esc(tr('Streaming services · {region}', { region: region.toUpperCase() })) +
    '</legend>' +
    options
      .map(
        (p) =>
          '<label><input type="checkbox" name="provider" value="' +
          esc(p.id) +
          '"' +
          (p.checked ? ' checked' : '') +
          '>' +
          esc(p.name) +
          (p.available ? '' : ' · ' + tr('Unavailable')) +
          '</label>',
      )
      .join('') +
    '</fieldset>'
  )
}

export function serviceSwitch(region, selection, source) {
  const options = choices(region, selection, source)
  if (!options.length && !selection.enabled) return ''
  const selected = options.filter((p) => p.checked)
  const summary = selected.length
    ? new Intl.ListFormat(locale, { type: 'disjunction' }).format(
        selected.map((p) => (p.available ? p.name : p.name + ' (' + tr('Unavailable') + ')')),
      )
    : tr('Choose a service in Filters.')
  return (
    '<div class="service-bar"><label><input type="checkbox" role="switch" id="subscriptions"' +
    (selection.enabled ? ' checked' : '') +
    ' aria-describedby="selected-services">' +
    tr('Included in my subscriptions') +
    '</label><span id="selected-services">' +
    esc(summary) +
    '</span></div>'
  )
}
