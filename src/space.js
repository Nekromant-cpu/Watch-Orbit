import { I, esc, choices, btn, helpButton, meta, kind } from './views.js'
import { atlas } from './atlas.js'
import { t as tr, locale } from './i18n.js'
import { yearControls } from './year-controls.js'

const digits = (n) => n.toLocaleString(locale)
const titleCount = (n) => (n === 1 ? tr('1 title') : tr('{count} titles', { count: digits(n) }))

export function indexSettings() {
  const stamp = Date.parse(atlas.version)
  return (
    '<h3>' +
    tr('Full IMDb catalog') +
    '</h3><p>' +
    (atlas.ready
      ? titleCount(atlas.count) +
        (Number.isFinite(stamp)
          ? ' · ' + tr('As of {date}', { date: new Date(stamp).toLocaleDateString(locale) })
          : '') +
        ' · ' +
        (atlas.saved ? tr('Saved in this browser.') : tr('Available in this tab only.'))
      : tr('The catalog adds more titles to recommendations, search and the Universe.')) +
    '</p>' +
    indexActions() +
    (atlas.ready
      ? '<button class="text-btn danger" data-act="forgetIndex">' + tr('Remove full catalog') + '</button>'
      : '')
  )
}

export function indexActions() {
  if (atlas.loading)
    return (
      '<div class="index-state"><span data-progress role="status">' +
      tr('Checking catalog…') +
      '</span><button class="text-btn" data-act="cancelIndex">' +
      tr('Cancel') +
      '</button></div>'
    )
  if (!atlas.ready)
    return (
      '<div class="index-state"><span>' +
      esc(
        atlas.error ||
          tr(
            'Search all IMDb movies and series and include them in recommendations. One-time download of about 242 MB.',
          ),
      ) +
      '</span><button class="btn outline" data-act="loadIndex">' +
      I('Globe', 16) +
      tr('Download catalog') +
      '</button></div>'
    )
  if (atlas.error || atlas.newer)
    return (
      '<div class="index-state"><span>' +
      esc(atlas.error || tr('An updated IMDb catalog is available.')) +
      '</span><button class="btn outline" data-act="updateIndex">' +
      tr('Update') +
      '</button></div>'
    )
  if (!atlas.saved)
    return (
      '<p class="hint">' +
      tr('The catalog could not be saved in this browser. You can still use it in this tab.') +
      '</p>'
    )
  return ''
}

export function sidebar(t, related, reason) {
  const caption = t.rating ? tr('Your rating · {rating}/10', { rating: t.rating }) : kind(t) + ' · ' + t.cluster
  return (
    '<span class="eyebrow">' +
    I(t.rating ? 'Star' : 'Orbit', 16) +
    esc(caption) +
    '</span><h2>' +
    esc(t.title) +
    '</h2>' +
    meta(t) +
    (reason ? '<p class="graph-why">' + esc(reason) + '</p>' : '') +
    (t.description ? '<p class="graph-copy">' + esc(t.description) + '</p>' : '') +
    '<button class="btn primary" data-act="details:' +
    t.id +
    '">' +
    tr('More info') +
    ' ' +
    I('ArrowRight', 17) +
    '</button>' +
    (related.length
      ? '<h3>' +
        tr('Related titles') +
        '</h3>' +
        related
          .map(
            (n) =>
              '<button class="related" data-act="focus:' +
              n.item.id +
              '"><span>' +
              esc(n.item.title) +
              '<small>' +
              esc(n.reason) +
              '</small></span>' +
              I('ChevronRight', 18) +
              '</button>',
          )
          .join('')
      : '')
  )
}

export function graphPage({ mode, format, types, crumbs, total, labels, shown, history, ready = true }) {
  const all = mode === 'all'
  const top =
    '<section class="wrap graph"><div class="graph-head"><div class="with-help"><h1>' +
    tr('Universe') +
    '</h1>' +
    helpButton(true) +
    '</div><div class="actions">' +
    (history ? btn('graphBack', 'ArrowLeft', tr('Previous title'), 'icon outline') : '') +
    '<button class="btn outline" data-act="search">' +
    I('Search', 17) +
    tr('Search titles') +
    '</button></div></div>' +
    '<div class="graph-tools">' +
    choices(
      'mode',
      [
        ['personal', tr('Your universe')],
        ['all', tr('Full catalog')],
      ],
      mode,
      tr('View'),
    ) +
    choices('graphType', types, format, tr('Title type')) +
    '<span class="scope" role="status" data-total="' +
    total +
    '">' +
    titleCount(total) +
    (shown < total ? ' · ' + tr('{count} shown', { count: digits(shown) }) : '') +
    '</span></div>'
  const bar =
    '<div class="graph-trail">' +
    [tr('Overview'), ...crumbs]
      .map(
        (s, i) =>
          (i ? I('ChevronRight', 13) : '') +
          (i < crumbs.length
            ? '<button data-act="crumb:' + i + '">' + esc(s) + '</button>'
            : '<b>' + esc(s) + '</b>'),
      )
      .join('') +
    (labels.length
      ? '<select id="branch" aria-label="' +
        tr('Open group') +
        '"><option value="">' +
        tr('Open group…') +
        '</option>' +
        labels
          .map(
            ({ label, count }, i) =>
              '<option value="' + i + '">' + esc(label) + ' · ' + digits(count) + '</option>',
          )
          .join('') +
        '</select>'
      : '') +
    '</div>'
  const tools =
    '<div class="zoom">' +
    [
      ['in', 'Plus', tr('Zoom in')],
      ['out', 'Minus', tr('Zoom out')],
      ['reset', 'RotateCcw', tr('Reset view')],
    ]
      .map(
        ([key, icon, title]) =>
          '<button data-view="' +
          key +
          '" title="' +
          title +
          '" aria-label="' +
          title +
          '" class="icon">' +
          I(icon, 18) +
          '</button>',
      )
      .join('') +
    '</div>'
  return (
    top +
    (all || atlas.loading || atlas.newer || atlas.error ? indexActions() : '') +
    (all && !atlas.ready
      ? '<div class="index-intro">' +
        I('Globe', 36) +
        '<h2>' +
        tr('Explore movies and series by genre') +
        '</h2><p>' +
        tr(
          'Open a group to browse by decade and year. Watch Orbit uses the public IMDb dataset for personal use. Your ratings stay separate.',
        ) +
        '</p></div>'
      : (ready ? yearControls() : '') +
        bar +
        (shown
          ? '<div class="graph-layout"><div class="space-wrap"><div class="space" role="group" tabindex="0" aria-label="' +
            tr(
              '3D Universe. Use the arrow keys to select a title, Page Up and Page Down to browse, and Enter to open details.',
            ) +
            '"><canvas></canvas></div>' +
            tools +
            '</div><aside></aside></div>' +
            '<p class="hint">' +
            I('Move', 15) +
            ' ' +
            tr(
              'Drag to rotate · Shift + drag to pan · Scroll to zoom · Larger stars indicate higher ratings or stronger recommendations.',
            ) +
            '</p>'
          : '<div class="index-intro"><p>' +
            (ready ? tr('No titles are available in this view yet.') : tr('Loading group…')) +
            '</p></div>')) +
    '</section>'
  )
}
