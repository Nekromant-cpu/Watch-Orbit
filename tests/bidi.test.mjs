import test from 'node:test'
import assert from 'node:assert/strict'
import { bidi } from './bidi.mjs'

test('Firefox replies can arrive back to back among unrelated network events', async () => {
  const socket = new EventTarget()
  const sent = []
  socket.send = (data) => sent.push(JSON.parse(data))
  const { command, waiting } = bidi(socket)
  const evaluation = command('script.evaluate')
  const intercept = command('network.provideResponse')
  const dispatch = (reply) => socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(reply) }))
  dispatch({ method: 'network.beforeRequestSent' })
  dispatch({ id: sent[1].id, result: 'provided' })
  dispatch({ id: sent[0].id, result: 'evaluated' })
  assert.deepEqual(await Promise.all([evaluation, intercept]), ['evaluated', 'provided'])
  assert.equal(waiting(), '')
  const broken = command('session.new')
  dispatch({ id: sent[2].id, error: 'invalid argument', message: 'bad session' })
  await assert.rejects(broken, /session.new/)
  const interrupted = command('browsingContext.reload')
  socket.dispatchEvent(new Event('close'))
  await assert.rejects(interrupted, /browsingContext.reload/)
})
