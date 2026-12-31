import test from 'node:test'
import assert from 'node:assert/strict'
import { makeBackup, missingNotes } from '../src/notes.js'

test('Migration saves only the current account’s notes and preserves newer notes', async () => {
  const storage = {
    'note.ur123.tt0000001': 'One',
    'note.ur123.tt1234567': 'Two',
    'note.ur555.tt0000002': 'Private',
    language: 'de',
    rating: 10,
  }
  const backup = await makeBackup('ur123', storage)
  assert.deepEqual(backup.notes, { tt0000001: 'One', tt1234567: 'Two' })
  assert.doesNotMatch(JSON.stringify(backup), /ur123|Private|rating|language/)
  await assert.rejects(missingNotes('ur555', {}, backup))
  const existing = { 'note.ur123.tt0000001': 'More recent' }
  assert.deepEqual(await missingNotes('ur123', existing, backup), { 'note.ur123.tt1234567': 'Two' })
  for (const notes of [{ tt1234567: 10 }, { tt1234567: 'a'.repeat(851) }, { region: 'de' }])
    await assert.rejects(missingNotes('ur123', {}, { ...backup, notes }))
})
