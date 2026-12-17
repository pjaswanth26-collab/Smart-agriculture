import { createLocalRecognition } from './localRecognition.js'

function splitSpeechText(text) {
  const characters = Array.from(text.trim())
  const chunks = []
  for (let start = 0; start < characters.length;) {
    let end = Math.min(start + 650, characters.length)
    if (end < characters.length) {
      const window = characters.slice(start, end)
      const sentence = window.findLastIndex((character, index) => /[.!?।॥]/u.test(character)
        && /\s/u.test(characters[start + index + 1] || ''))
      const space = window.findLastIndex(character => /\s/u.test(character))
      if (sentence > 0) end = start + sentence + 1
      else if (space > 0) end = start + space + 1
    }
    const chunk = characters.slice(start, end).join('').trim()
    if (chunk) chunks.push(chunk)
    start = end
  }
  return chunks
}

const recognitionErrors = {
  'not-allowed': 'Microphone access was denied. Allow it in the browser’s site settings, or type your question.',
  'service-not-allowed': 'This browser blocked its speech recognition service. You can type your question.',
  'audio-capture': 'No usable microphone was found. Check your input device or type your question.',
  'language-not-supported': 'Speech recognition does not support this language here. Choose another language or type.',
  'network': 'The browser’s speech service could not connect. Try again or type your question.',
  'no-speech': 'No speech was detected. Start listening again or type your question.',
}

export function createVoiceConversation(browser, callbacks) {
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
  const synthesis = browser.speechSynthesis
  let recognition = null
  let closing = null
  let playback = null
  let cancelLocalPlayback = null
  let audioTimer = null
  let resumeTimer = null
  let permissionTimer = null
  let session = 0
  let continuous = false

  function stop() {
    session += 1
    continuous = false
    clearTimeout(audioTimer)
    clearTimeout(resumeTimer)
    clearTimeout(permissionTimer)
    if (recognition) {
      const engine = recognition
      recognition = null
      closing = engine
      engine.onstart = engine.onresult = engine.onerror = null
      engine.onend = () => { if (closing === engine) closing = null }
      try { engine.abort() } catch { closing = null }
    }
    if (playback) {
      playback = null
      const cancel = cancelLocalPlayback
      cancelLocalPlayback = null
      try { if (cancel) cancel(); else synthesis.cancel() } catch { /* The audio engine may already be unavailable. */ }
    }
    callbacks.state('idle')
  }

  function fail(message) {
    stop()
    callbacks.error(message)
    callbacks.state('error')
  }

  async function speakOnServer(reply, language, rate, resume, fetchAudio) {
    const request = new AbortController()
    const chunks = splitSpeechText(reply)
    let objectUrl
    let audio
    playback = request
    const releaseAudio = () => {
      if (audio) {
        audio.onended = audio.onerror = null
        audio.pause()
        audio = null
      }
      if (objectUrl) {
        browser.URL.revokeObjectURL(objectUrl)
        objectUrl = null
      }
    }
    cancelLocalPlayback = () => {
      request.abort()
      releaseAudio()
    }
    callbacks.state('speaking')
    async function playChunk(index) {
      clearTimeout(audioTimer)
      if (index === chunks.length) {
        playback = null
        cancelLocalPlayback = null
        callbacks.state('idle')
        if (continuous && resume) resumeTimer = setTimeout(resume, 300)
        return
      }
      try {
        audioTimer = setTimeout(() => fail('Audio playback took too long. The answer is available in chat.'), 120000)
        const blob = await fetchAudio(chunks[index], language, request.signal)
        if (playback !== request) return
        objectUrl = browser.URL.createObjectURL(blob)
        audio = new browser.Audio(objectUrl)
        audio.playbackRate = rate
        audio.onended = () => {
          if (playback !== request) return
          releaseAudio()
          void playChunk(index + 1)
        }
        audio.onerror = () => {
          if (playback === request) fail('Audio could not play. The answer is available in chat.')
        }
        await audio.play()
      } catch {
        if (playback === request) fail('Audio could not play. Use Read aloud to retry or read the reply in chat.')
      }
    }
    await playChunk(0)
  }

  function speak(reply, language, rate, resume) {
    if (recognition || closing) return fail('The microphone is still closing. Try audio playback again in a moment.')
    const fetchAudio = callbacks.serverVoice?.(language)
    if (fetchAudio && browser.Audio) {
      return speakOnServer(reply, language, rate, resume, fetchAudio)
    }
    if (!synthesis || !browser.SpeechSynthesisUtterance) {
      fail('Spoken replies are unavailable in this browser. The answer is available in chat.')
      return
    }
    let utterance
    try {
      const lang = language.toLowerCase()
      const voices = synthesis.getVoices()
      const voice = voices.find(item => item.lang.toLowerCase() === lang)
        || voices.find(item => item.lang.toLowerCase().split('-')[0] === lang.split('-')[0])
      if (!voice) {
        return fail('A voice for this reply language is unavailable. Read the answer in chat or install a matching system voice.')
      }
      utterance = new browser.SpeechSynthesisUtterance(reply)
      utterance.voice = voice
      utterance.lang = voice.lang
    } catch {
      return fail('The speech engine could not load a voice. The answer is available in chat.')
    }
    utterance.rate = rate
    playback = utterance
    callbacks.state('speaking')
    audioTimer = setTimeout(() => fail('Audio playback did not start. The answer is available in chat.'), 6000)
    utterance.onstart = () => {
      if (playback !== utterance) return
      clearTimeout(audioTimer)
      audioTimer = setTimeout(() => fail('Audio playback stalled. The answer is available in chat.'), 120000)
    }
    utterance.onend = () => {
      if (playback !== utterance) return
      clearTimeout(audioTimer)
      playback = null
      callbacks.state('idle')
      if (continuous && resume) resumeTimer = setTimeout(resume, 300)
    }
    utterance.onerror = () => {
      if (playback === utterance) fail('The selected voice could not play this reply. The answer is available in chat.')
    }
    try { synthesis.speak(utterance) } catch { utterance.onerror() }
  }

  function listen(options) {
    if (!Recognition && !options.local) return fail('Speech recognition is unavailable here. Type your question or use keyboard dictation.')
    if (closing) return fail('The microphone is still closing. Try again in a moment.')
    if (recognition || playback) return
    const active = session
    let engine
    try {
      engine = options.local ? createLocalRecognition(browser, callbacks.transcribe) : new Recognition()
      engine.lang = options.language
      engine.interimResults = true
      engine.continuous = false
      recognition = engine
    } catch {
      return fail('The speech engine could not initialize. You can type your question.')
    }
    let final = ''
    callbacks.transcript('')
    callbacks.state('starting')
    permissionTimer = setTimeout(() => fail('The microphone did not start. Check site permissions or type your question.'), 20000)
    engine.onstart = () => {
      if (recognition !== engine) return
      clearTimeout(permissionTimer)
      permissionTimer = setTimeout(() => fail('Listening timed out. Start again or type your question.'), 45000)
      callbacks.state('listening')
    }
    engine.onresult = event => {
      if (recognition !== engine) return
      const results = Array.from(event.results)
      final = results.filter(result => result.isFinal).map(result => result[0].transcript).join(' ').trim()
      callbacks.transcript(results.map(result => result[0].transcript).join(' ').trim())
      if (final) {
        try { engine.stop() } catch { /* A browser may already be ending this turn. */ }
      }
    }
    engine.onprocessing = () => {
      clearTimeout(permissionTimer)
      callbacks.state('processing')
    }
    engine.onerror = event => {
      if (recognition !== engine) return
      if (event.cause) return fail(callbacks.describeError(event.cause))
      if (!options.local && ['network', 'service-not-allowed', 'language-not-supported'].includes(event.error)) {
        callbacks.browserSpeechFailed?.()
      }
      fail(recognitionErrors[event.error] || 'Speech recognition stopped. Try again or type your question.')
    }
    engine.onend = async () => {
      if (recognition !== engine) return
      recognition = null
      clearTimeout(permissionTimer)
      if (!final) return fail(recognitionErrors['no-speech'])
      if (options.requirePhrase && !/\b(?:hey\s+)?agronexa\b/i.test(final)) {
        return fail('Say “Hey AgroNexa” with your question, or turn off the command phrase.')
      }
      const question = options.requirePhrase ? final.replace(/\b(?:hey\s+)?agronexa\b/i, '').trim() : final
      if (!question) return fail('Say your question after the command phrase.')
      callbacks.state('processing')
      try {
        const reply = await callbacks.ask(question, () => session === active)
        if (active !== session || !reply) return
        if (options.autoSpeak) speak(reply.reply, reply.speech_code, options.rate, () => listen(options))
        else {
          continuous = false
          callbacks.state('idle')
        }
      } catch (error) {
        if (active === session) fail(callbacks.describeError(error))
      }
    }
    try { engine.start() } catch {
      recognition = null
      fail('Could not start the microphone. Check site permissions or type your question.')
    }
  }

  return {
    start(options) {
      stop()
      continuous = options.continuous && options.autoSpeak
      listen(options)
    },
    stop,
    finishRecording() {
      recognition?.stop()
    },
    play(reply, language, rate) {
      stop()
      speak(reply, language, rate)
    },
  }
}

