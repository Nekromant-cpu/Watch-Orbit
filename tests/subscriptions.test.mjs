import test from 'node:test'
import assert from 'node:assert/strict'
import { included, restoreServices } from '../src/subscriptions.js'
import { offerSource } from './offer-fixture.mjs'

const selection = { enabled: true, providers: ['one', 'two'] }
const item = { id: 'tt1234567', type: 'movie' }

test('A matching provider and a subscription must occur on the same offer', () => {
  const matching = { provider: 'two', kind: 'subscription', plan: 'standard' }
  const source = offerSource()
  const check = (offers, overrides = {}, title = item) => {
    source.lookup = (id, type, region) => ({
      id,
      type,
      region,
      checkedAt: 1,
      expiresAt: 3,
      complete: true,
      offers,
      ...overrides,
    })
    return included(title, 'de', selection, source, 2)
  }
  for (const kind of ['rent', 'buy', 'ads', 'free']) {
    assert.equal(
      check([
        { ...matching, kind },
        { ...matching, provider: 'other' },
      ]),
      false,
    )
  }
  for (const plan of ['addon', 'ads']) assert.equal(check([{ ...matching, plan }]), false)
  assert.equal(check([{ ...matching, plan: null }]), null)
  assert.equal(check([]), false)
  assert.equal(check([matching]), true)
  const series = { ...item, type: 'series' }
  assert.equal(check([matching], {}, series), null)
  assert.equal(check([{ ...matching, allSeasons: false }], {}, series), null)
  assert.equal(check([{ ...matching, allSeasons: true }], {}, series), true)
  for (const mismatch of [
    { id: 'tt1111111' },
    { type: 'series' },
    { region: 'at' },
    { expiresAt: 2 },
    { checkedAt: 3 },
    { complete: false },
  ])
    assert.equal(check([matching], mismatch), null)
})

test('Freshness uses the time after a lookup completes', (context) => {
  const source = offerSource()
  const lookup = source.lookup
  let time = 10
  context.mock.method(Date, 'now', () => time)
  source.lookup = (...args) => ({ ...lookup(...args), checkedAt: ++time, expiresAt: time + 1 })
  assert.equal(included(item, 'de', selection, source), true)
})

test('Unverified data and empty selections cannot quietly disable filtering', () => {
  assert.deepEqual(restoreServices({ enabled: 1, providers: ['one', null, 'one', '<invalid>', 'two'] }), {
    ...selection,
    enabled: false,
  })
  const source = offerSource()
  assert.equal(included(item, 'de', selection, source), true)
  assert.equal(included(item, 'ch', selection, source), false)
  assert.equal(included(item, 'ch', { enabled: true, providers: ['two'] }, source), null)
  assert.equal(included(item, 'de', selection, null), null)
  source.lookup = () => null
  assert.equal(included(item, 'de', selection, source), null)
  let reads = 0
  source.lookup = () => {
    reads++
    throw Error('Unexpected lookup')
  }
  assert.equal(included(item, 'de', { enabled: true, providers: [] }, source), null)
  assert.equal(included(item, 'de', { ...selection, enabled: false }, source), true)
  assert.equal(reads, 0)
  assert.equal(included(item, 'de', selection, source), null)
})
