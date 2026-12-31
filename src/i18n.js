import engine from './de-engine.js'
import space from './de-space.js'
import views from './de-views.js'
import app from './de.js'

const german = { ...engine, ...space, ...views, ...app }
export let language = 'en'
export let locale = 'en-US'
export function setLanguage(value) {
  language = value === 'de' ? 'de' : 'en'
  locale = language === 'de' ? 'de-DE' : 'en-US'
  if (typeof document !== 'undefined') document.documentElement.lang = language
}
export function t(english, values) {
  const pattern = language === 'de' && Object.hasOwn(german, english) ? german[english] : english
  return values ? pattern.replace(/\{(\w+)\}/g, (original, key) => values[key] ?? original) : pattern
}
