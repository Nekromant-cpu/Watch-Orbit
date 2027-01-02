import { t as tr } from './i18n.js'
import { I } from './views.js'
import { allYears } from './year-range.js'

export function yearControls() {
  const end = (key, label) =>
    '<label>' + label + '<input type="number" inputmode="numeric" step="1" data-year="' + key + '"></label>'
  const handle = (key, label) => '<input type="range" step="1" data-year="' + key + '" aria-label="' + label + '">'
  return (
    '<div class="year-range"><div class="year-bar">' +
    '<button type="button" class="year-toggle" aria-controls="year-options">' +
    I('ChevronDown', 16) +
    tr('Release years') +
    '<strong></strong></button>' +
    '<button type="button" class="text-btn year-reset">' +
    I('RotateCcw', 14) +
    '<span>' +
    tr('Reset years') +
    '</span>' +
    '</button></div>' +
    '<div id="year-options"><div class="year-scale">' +
    end('from', tr('From')) +
    '<div class="year-track"><div></div>' +
    handle('from', tr('First release year')) +
    handle('to', tr('Last release year')) +
    '</div>' +
    end('to', tr('To')) +
    '</div>' +
    '<label class="year-unknown"><input type="checkbox">' +
    tr('Include unknown years') +
    '</label>' +
    '<div class="choice" role="group" aria-label="' +
    tr('Outside the year range') +
    '">' +
    '<button type="button" data-outside="dim">' +
    tr('Dim') +
    '</button>' +
    '<button type="button" data-outside="hide">' +
    tr('Hide') +
    '</button></div></div></div>'
  )
}

// Keep the real inputs mounted during dragging, including while the worker is busy.
export function bindYears(root, bounds, range, display, update) {
  const panel = root.querySelector('.year-range')
  const toggle = panel.querySelector('.year-toggle')
  const options = panel.querySelector('#year-options')
  const summary = toggle.querySelector('strong')
  const track = panel.querySelector('.year-track')
  const fields = panel.querySelectorAll('[data-year]')
  const unknown = panel.querySelector('input[type=checkbox]')
  const modes = panel.querySelectorAll('[data-outside]')
  const reset = panel.querySelector('.year-reset')
  reset.setAttribute('aria-label', tr('Reset years'))
  reset.title = tr('Reset years')
  // Changing format or entering a branch must not truncate an existing interval.
  const min = Math.min(bounds.min ?? Infinity, range.from ?? Infinity)
  const max = Math.max(bounds.max ?? 0, range.to ?? 0)
  const from = () => range.from ?? min
  const to = () => range.to ?? max
  let frame = 0

  function sync() {
    options.hidden = display.collapsed
    toggle.setAttribute('aria-expanded', String(!options.hidden))
    const label = from() === to() ? String(from()) : from() + ' – ' + to()
    summary.textContent =
      range.from == null
        ? range.unknown
          ? tr('All years')
          : tr('Known years')
        : label + (range.unknown ? tr(' + unknown') : '')
    panel.querySelector('.year-scale').hidden = !max
    if (max) {
      for (const input of fields) {
        const first = input.dataset.year === 'from'
        // Both thumbs share one scale even when their allowed values meet.
        input.min = min
        input.max = max
        input.value = first ? from() : to()
        input.setAttribute('aria-valuemin', first ? min : from())
        input.setAttribute('aria-valuemax', first ? to() : max)
        input.disabled = min === max
      }
      track.style.setProperty('--start', (100 * (from() - min)) / (max - min || 1) + '%')
      track.style.setProperty('--end', (100 * (max - to())) / (max - min || 1) + '%')
    }
    unknown.checked = range.unknown
    for (const button of modes)
      button.setAttribute('aria-pressed', String((button.dataset.outside === 'hide') === range.hide))
  }

  function apply() {
    sync()
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        if (panel.isConnected) update()
      })
  }
  function change(key, value) {
    if (!Number.isFinite(value)) return sync()
    const year = Math.min(max, Math.max(min, Math.round(value)))
    const start = key === 'from' ? Math.min(year, to()) : from()
    const end = key === 'to' ? Math.max(year, from()) : to()
    const full = start === min && end === max
    range.from = full ? null : start
    range.to = full ? null : end
    apply()
  }
  for (const input of fields) {
    const commit = () => change(input.dataset.year, input.valueAsNumber)
    input.addEventListener(input.type === 'range' ? 'input' : 'change', commit)
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') commit()
      if (event.key === 'Escape') sync()
    })
  }
  // The empty track moves the nearer endpoint. This also separates coincident thumbs.
  track.addEventListener('pointerdown', (event) => {
    if (event.target !== track || min >= max || event.button !== 0) return
    const box = track.firstElementChild.getBoundingClientRect()
    const value = (e) => min + ((max - min) * (e.clientX - box.left)) / box.width
    const key = value(event) < (from() + to()) / 2 ? 'from' : 'to'
    track.querySelector('[data-year="' + key + '"]').focus({ preventScroll: true })
    track.setPointerCapture(event.pointerId)
    track.onpointermove = (e) => change(key, value(e))
    track.onlostpointercapture = () => {
      track.onpointermove = null
    }
    change(key, value(event))
  })
  toggle.onclick = () => {
    display.collapsed = !display.collapsed
    sync()
  }
  reset.onclick = () => {
    Object.assign(range, allYears())
    apply()
  }
  unknown.onchange = () => {
    range.unknown = unknown.checked
    apply()
  }
  for (const button of modes)
    button.onclick = () => {
      range.hide = button.dataset.outside === 'hide'
      apply()
    }
  sync()
}
