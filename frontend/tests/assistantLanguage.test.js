import test from 'node:test'
import assert from 'node:assert/strict'
import { LANGUAGES, readLanguagePreference, saveLanguagePreference } from '../src/utils/assistantLanguage.js'

test('restores all six language choices and keeps the microphone language in auto mode', () => {
  const values = new Map([['user', '{"id":1}']])
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  assert.deepEqual(LANGUAGES.map(item => item.speech), ['en-IN', 'kn-IN', 'te-IN', 'hi-IN', 'ta-IN', 'mr-IN'])
  for (const { code } of LANGUAGES) {
    const selected = { language: code, microphoneLanguage: code }
    saveLanguagePreference(selected, storage)
    assert.deepEqual(readLanguagePreference(storage), selected)
  }
  const automatic = { language: 'auto', microphoneLanguage: 'mr' }
  saveLanguagePreference(automatic, storage)
  assert.deepEqual(readLanguagePreference(storage), automatic)
  values.set('user', '{"id":2}')
  assert.deepEqual(readLanguagePreference(storage), { language: 'en', microphoneLanguage: 'en' })
})

test('a blocked preference store leaves the assistant usable', () => {
  const storage = {
    getItem() { throw new Error('Unavailable') },
    setItem() { throw new Error('Unavailable') },
  }
  saveLanguagePreference({ language: 'ta', microphoneLanguage: 'ta' }, storage)
  assert.equal(readLanguagePreference(storage).language, 'en')
})

