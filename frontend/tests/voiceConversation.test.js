import test from 'node:test'
import assert from 'node:assert/strict'
import { createVoiceConversation } from '../src/utils/voiceConversation.js'

const options = { language: 'en-IN', autoSpeak: true, continuous: false, rate: 1 }

function fixture() {
  const engines = []
  const spoken = []
  const questions = []
  const states = []
  const errors = []
  const transcripts = []
  class Recognition {
    constructor() { engines.push(this) }
    start() { this.onstart() }
    stop() {}
    abort() { this.onend?.() }
  }
  const browser = {
    SpeechRecognition: Recognition,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text } },
    speechSynthesis: {
      getVoices: () => [{ lang: 'en-IN' }],
      speak: utterance => { spoken.push(utterance); utterance.onstart() },
      cancel: () => spoken.at(-1)?.onend?.(),
    },
  }
  const callbacks = {
    state: value => states.push(value),
    error: value => errors.push(value),
    transcript: value => transcripts.push(value),
    ask: async question => {
      questions.push(question)
      return { reply: 'Check the soil moisture.', speech_code: 'en-IN' }
    },
    describeError: error => error.message,
  }
  return { browser, callbacks, engines, states, errors, spoken, transcripts, questions }
}

function result(text, isFinal) {
  return { results: [Object.assign([{ transcript: text }], { isFinal })] }
}

test('shows interim text and waits for recognition to end before asking and speaking', async () => {
  const f = fixture()
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.start(options)
  const mic = f.engines[0]
  mic.onresult(result('Should I', false))
  assert.equal(f.transcripts.at(-1), 'Should I')
  mic.onresult(result('Should I irrigate?', true))
  assert.deepEqual(f.questions, [])
  assert.deepEqual(f.spoken, [])
  await mic.onend()
  assert.deepEqual(f.questions, ['Should I irrigate?'])
  assert.equal(f.spoken[0].text, 'Check the soil moisture.')
  assert.deepEqual(f.states.slice(-3), ['listening', 'processing', 'speaking'])
  f.spoken[0].onend()
  assert.equal(f.states.at(-1), 'idle')
})

test('handles denied microphone permission and unavailable language voices', async () => {
  const f = fixture()
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.start(options)
  f.engines[0].onerror({ error: 'not-allowed' })
  assert.match(f.errors.at(-1), /access was denied/)
  assert.equal(f.states.at(-1), 'error')
  voice.play('Reply', 'kn-IN', 1)
  assert.match(f.errors.at(-1), /voice for this reply language/)
  assert.equal(f.spoken.length, 0)
})

test('continuous listening resumes after audio and interruption suppresses further resume', async () => {
  const f = fixture()
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.start({ ...options, continuous: true })
  f.engines[0].onresult(result('Will it rain?', true))
  await f.engines[0].onend()
  assert.equal(f.engines.length, 1)
  f.spoken[0].onend()
  await new Promise(resolve => setTimeout(resolve, 350))
  assert.equal(f.engines.length, 2)
  f.engines[1].onresult(result('And tomorrow?', true))
  await f.engines[1].onend()
  voice.stop()
  await new Promise(resolve => setTimeout(resolve, 350))
  assert.equal(f.engines.length, 2)
  voice.start(options)
  assert.equal(f.engines.length, 3)
  voice.stop()
})

test('network failure stops a voice turn and keeps the text alternative available', async () => {
  const f = fixture()
  f.callbacks.ask = async () => { throw new Error('Network unavailable') }
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.start(options)
  f.engines[0].onresult(result('How is my crop?', true))
  await f.engines[0].onend()
  assert.equal(f.errors.at(-1), 'Network unavailable')
  assert.equal(f.spoken.length, 0)
  assert.equal(f.states.at(-1), 'error')
})

test('unsupported recognition reports the text alternative without requesting a microphone', () => {
  const f = fixture()
  delete f.browser.SpeechRecognition
  createVoiceConversation(f.browser, f.callbacks).start(options)
  assert.match(f.errors.at(-1), /unavailable.*Type your question/)
  assert.deepEqual(f.engines, [])
})

test('local recording releases the microphone before transcription and chat', async () => {
  const f = fixture()
  delete f.browser.SpeechRecognition
  let microphoneReleased = false
  f.browser.navigator = { mediaDevices: { getUserMedia: async () => ({
    getTracks: () => [{ stop: () => { microphoneReleased = true } }],
  }) } }
  let recordingFinished
  f.browser.MediaRecorder = class {
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      this.ondataavailable({ data: new Blob(['audio']) })
      recordingFinished = this.onstop()
    }
  }
  f.callbacks.transcribe = async (clip, lang) => {
    assert.equal(microphoneReleased, true)
    assert.equal(clip.size, 5)
    assert.equal(lang, 'en')
    return 'How can I prevent pests?'
  }
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.start({ ...options, local: true })
  await Promise.resolve()
  assert.equal(f.states.at(-1), 'listening')
  voice.finishRecording()
  await recordingFinished
  assert.deepEqual(f.questions, ['How can I prevent pests?'])
  assert.equal(f.spoken[0].text, 'Check the soil moisture.')
  f.spoken[0].onend()
})

for (const [locale, message] of [
  ['kn-IN', 'ನಮಸ್ಕಾರ'],
  ['te-IN', 'నమస్కారం'],
  ['hi-IN', 'नमस्कार'],
  ['ta-IN', 'வணக்கம்'],
]) test(`the local ${locale} voice plays and releases audio on stop`, async () => {
  const f = fixture()
  delete f.browser.speechSynthesis
  const released = []
  let audio
  f.browser.URL = {
    createObjectURL: () => 'blob:kannada-test',
    revokeObjectURL: url => released.push(url),
  }
  f.browser.Audio = class {
    constructor(url) { this.url = url; audio = this }
    async play() { this.played = true }
    pause() { this.paused = true }
  }
  f.callbacks.hasLocalVoice = language => language === locale
  f.callbacks.localVoiceAudio = async (text, language) => {
    assert.equal(text, message)
    assert.equal(language, locale)
    return new Blob(['audio'])
  }
  const voice = createVoiceConversation(f.browser, f.callbacks)
  voice.play(message, locale, 1)
  await Promise.resolve()
  assert.equal(audio.played, true)
  voice.stop()
  assert.equal(audio.paused, true)
  assert.deepEqual(released, ['blob:kannada-test'])
})

test('long local voice replies play every chunk in order', async () => {
  const f = fixture()
  const requests = []
  const players = []
  f.browser.URL = { createObjectURL: () => 'blob:voice-test', revokeObjectURL() {} }
  f.browser.Audio = class {
    constructor() { players.push(this) }
    async play() {}
    pause() {}
  }
  f.callbacks.hasLocalVoice = () => true
  f.callbacks.localVoiceAudio = async (text, locale) => {
    assert.equal(locale, 'hi-IN')
    assert.ok(Array.from(text).length <= 650)
    requests.push(text)
    return new Blob(['audio'])
  }
  const voice = createVoiceConversation(f.browser, f.callbacks)
  const reply = 'मिट्टी की नमी जाँचें। '.repeat(65).trim()
  voice.play(reply, 'hi-IN', 1)
  await Promise.resolve()
  for (let i = 0; i < players.length; i += 1) {
    players[i].onended()
    await Promise.resolve()
  }
  assert.ok(requests.length > 1)
  assert.equal(requests.join(' '), reply)
  assert.equal(f.states.at(-1), 'idle')
})


const multilingualTurns = [
  ["en-IN", "How do I care for tomato plants?", "Check the soil before watering."],
  ["kn-IN", "ಟೊಮೇಟೊ ಗಿಡಕ್ಕೆ ನೀರು ಯಾವಾಗ ಕೊಡಬೇಕು?", "ಮಣ್ಣಿನ ತೇವವನ್ನು ಮೊದಲು ನೋಡಿ."],
  ["te-IN", "టమాటా మొక్కలకు నీరు ఎప్పుడు పెట్టాలి?", "ముందుగా నేల తేమను చూడండి."],
  ["hi-IN", "टमाटर की सिंचाई कब करूँ?", "पहले मिट्टी की नमी देखें।"],
  ["ta-IN", "தக்காளிக்கு எப்போது தண்ணீர் விட வேண்டும்?", "முதலில் மண்ணின் ஈரத்தைப் பாருங்கள்."],
  ["mr-IN", "टोमॅटोला पाणी कधी द्यावे?", "आधी मातीतील ओलावा तपासा."],
]

for (const [locale, question, reply] of multilingualTurns) {
  test(`passes ${locale} to browser recognition and uses its matching voice`, async () => {
    const f = fixture()
    const matchingVoice = { lang: locale }
    f.browser.speechSynthesis.getVoices = () => [{ lang: 'fr-FR' }, matchingVoice]
    f.callbacks.ask = async transcript => {
      assert.equal(transcript, question)
      return { reply, speech_code: locale }
    }
    const voice = createVoiceConversation(f.browser, f.callbacks)
    voice.start({ ...options, language: locale })
    const mic = f.engines[0]
    assert.equal(mic.lang, locale)
    mic.onresult(result(question, true))
    await mic.onend()
    assert.equal(f.spoken[0].text, reply)
    assert.equal(f.spoken[0].voice, matchingVoice)
    assert.equal(f.spoken[0].lang, locale)
    f.spoken[0].onend()
  })
}

test('an empty or broken voice engine leaves the text reply available', () => {
  const f = fixture()
  const voice = createVoiceConversation(f.browser, f.callbacks)
  f.browser.speechSynthesis.getVoices = () => []
  voice.play('Read this answer in chat.', 'en-IN', 1)
  assert.match(f.errors.at(-1), /Read the answer in chat/)
  f.browser.speechSynthesis.getVoices = () => { throw new Error('Voice engine unavailable') }
  voice.play('Read this answer in chat.', 'hi-IN', 1)
  assert.match(f.errors.at(-1), /answer is available in chat/)
  assert.deepEqual(f.spoken, [])
})

