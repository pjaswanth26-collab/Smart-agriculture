import React, { useEffect, useRef, useState } from 'react'
import {
  Bot,
  CheckCircle2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { chatWithAgroNexa, fetchAIChatHistory, fetchLocalVoiceAudio, fetchOnlineVoiceAudio, fetchSpeechStatus, getErrorMessage, transcribeVoiceQuestion } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import { LANGUAGES, getAssistantLanguage, readLanguagePreference, saveLanguagePreference } from '../utils/assistantLanguage'
import { createVoiceConversation } from '../utils/voiceConversation'
import { getSavedUserLocation } from '../utils/location'

const SAMPLE_PROMPTS = [
  'Will it rain tomorrow?',
  'What is wrong with my tomato plant?',
  'Show my registered farms',
  'Tell me about government schemes',
  'Check market prices for wheat',
]

export default function AgroNexaAI() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [preference, setPreference] = useState(readLanguagePreference)
  const { language, microphoneLanguage } = preference
  const microphone = getAssistantLanguage(microphoneLanguage)
  const [providerNotice, setProviderNotice] = useState('')
  const [voiceState, setVoiceState] = useState('idle')
  const [continuous, setContinuous] = useState(false)
  const [wakeWordMode, setWakeWordMode] = useState(false)
  const [speechRate, setSpeechRate] = useState(1.0)
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [pendingReminder, setPendingReminder] = useState('')
  const [error, setError] = useState('')

  const [transcript, setTranscript] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [localSpeechReady, setLocalSpeechReady] = useState(false)
  const [localSpeechLanguages, setLocalSpeechLanguages] = useState([])
  const [localVoiceLocales, setLocalVoiceLocales] = useState([])
  const [onlineVoiceLocales, setOnlineVoiceLocales] = useState([])
  const [voiceSource, setVoiceSource] = useState('local')
  const localVoicesRef = useRef(new Set())
  const onlineVoicesRef = useRef(new Set())
  const voiceSourceRef = useRef('local')
  const [speechMode, setSpeechMode] = useState(null)
  const controller = useRef(null)
  const askRef = useRef(null)
  const microphoneLanguageRef = useRef(microphoneLanguage)
  const requestActive = useRef(null)
  const chatEndRef = useRef(null)

  const SpeechRecognition =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
  const browserSpeechSupported = Boolean(SpeechRecognition)
  const recordingSupported = Boolean(window.navigator?.mediaDevices?.getUserMedia
    && window.MediaRecorder?.isTypeSupported?.('audio/webm;codecs=opus'))
  const localSpeechSupported = localSpeechReady && recordingSupported && localSpeechLanguages.includes(microphoneLanguage)
  const useLocalSpeech = localSpeechSupported && speechMode !== 'browser'
  const speechSupported = useLocalSpeech || browserSpeechSupported
  const speechOutputSupported = localVoiceLocales.length > 0 || (voiceSource === 'online' && onlineVoiceLocales.length > 0)
    || (Boolean(window.speechSynthesis) && typeof SpeechSynthesisUtterance !== 'undefined')

  const canSelectOnlineVoice = language === 'auto'
    ? onlineVoiceLocales.length > 0
    : onlineVoiceLocales.includes(getAssistantLanguage(language)?.speech)

  useEffect(() => {
    let active = true
    fetchAIChatHistory('default', 30).then(rows => {
      if (active && Array.isArray(rows)) setMessages(previous => [...rows, ...previous])
    }).catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    const request = new AbortController()
    fetchSpeechStatus(request.signal).then(status => {
      setLocalSpeechReady(status.local_available === true)
      setLocalSpeechLanguages(Array.isArray(status.local_languages) ? status.local_languages : [])
      const locales = window.Audio && Array.isArray(status.local_voices) ? status.local_voices : []
      const online = window.Audio && Array.isArray(status.online_voices) ? status.online_voices : []
      localVoicesRef.current = new Set(locales.map(locale => locale.toLowerCase()))
      onlineVoicesRef.current = new Set(online.map(locale => locale.toLowerCase()))
      setLocalVoiceLocales(locales)
      setOnlineVoiceLocales(online)
    }).catch(() => {})
    return () => request.abort()
  }, [])

  useEffect(() => {
    controller.current = createVoiceConversation(window, {
      state: setVoiceState,
      transcript: setTranscript,
      error: setVoiceError,
      ask: (question, isActive) => askRef.current(question, false, isActive, microphoneLanguageRef.current),
      describeError: getErrorMessage,
      transcribe: transcribeVoiceQuestion,
      serverVoice: locale => {
        const key = locale.toLowerCase()
        if (voiceSourceRef.current === 'online' && onlineVoicesRef.current.has(key)) return fetchOnlineVoiceAudio
        return localVoicesRef.current.has(key) ? fetchLocalVoiceAudio : null
      },
      browserSpeechFailed: () => setSpeechMode('local'),
    })
    return () => {
      requestActive.current?.abort()
      controller.current.stop()
    }
  }, [])

  async function ask(text, confirmReminder, isActive = () => true, requestLanguage = language) {
    if (requestActive.current) throw new Error('A question is already processing.')
    const request = new AbortController()
    requestActive.current = request
    setError('')
    setProviderNotice('')

    try {
      const location = getSavedUserLocation()
      const result = await chatWithAgroNexa({
        message: text,
        session_id: 'default',
        language: getAssistantLanguage(requestLanguage)?.speech || requestLanguage,
        city: location?.city || undefined,
        lat: location?.lat ?? undefined,
        lon: location?.lon ?? undefined,
        confirm_reminder: confirmReminder,
        ai_execution_mode: localStorage.getItem('agronexa_ai_mode') || 'hybrid',
      }, request.signal)
      if (isActive() && !request.signal.aborted) {
        setMessages(previous => [...previous, {
          role: 'user',
          content: text,
          language: requestLanguage === 'auto' ? result.language : requestLanguage,
        }, {
          role: 'assistant',
          content: result.reply,
          language: result.language,
          speech_code: result.speech_code,
          tools_used: result.tools_used,
          knowledge_sources: result.knowledge_sources,
          provider: result.provider,
        }])
        setProviderNotice(result.notice || '')
        setPendingReminder(result.requires_reminder_confirmation && !confirmReminder ? text : '')
      }
      return isActive() && !request.signal.aborted ? result : null
    } finally {
      if (requestActive.current === request) requestActive.current = null
    }
  }

  askRef.current = ask

  async function sendMessage(value, confirmReminder = false) {
    const text = value.trim()
    if (!text || requestActive.current) return
    controller.current.stop()
    setVoiceError('')
    setVoiceState('processing')
    try {
      const result = await ask(text, confirmReminder)
      if (!result) return
      setInput(draft => draft.trim() === text ? '' : draft)
      if (autoSpeak && speechOutputSupported) controller.current.play(result.reply, result.speech_code, speechRate)
      else setVoiceState('idle')
    } catch (err) {
      if (err.code === 'ERR_CANCELED') return
      setError(getErrorMessage(err))
      setVoiceState('error')
    }
  }

  function changeLanguage(value) {
    stopVoice()
    const next = { language: value, microphoneLanguage: value === 'auto' ? microphoneLanguage : value }
    setPreference(next)
    saveLanguagePreference(next)
    if (value !== 'auto' && !onlineVoiceLocales.includes(getAssistantLanguage(value)?.speech)) {
      voiceSourceRef.current = 'local'
      setVoiceSource('local')
    }
  }

  function changeVoiceSource(value) {
    stopVoice()
    voiceSourceRef.current = value
    setVoiceSource(value)
  }

  function startListening() {
    if (requestActive.current) return
    setVoiceError('')
    setError('')
    microphoneLanguageRef.current = microphoneLanguage
    controller.current.start({
      local: useLocalSpeech,
      language: microphone.speech,
      continuous,
      autoSpeak,
      requirePhrase: wakeWordMode,
      rate: speechRate,
    })
  }

  function stopVoice() {
    controller.current.stop()
    requestActive.current?.abort()
    requestActive.current = null
    setVoiceError('')
  }

  const listening = voiceState === 'listening' || voiceState === 'starting'
  const processing = voiceState === 'processing'
  const speaking = voiceState === 'speaking'
  const busy = processing || listening

  return (
    <div id="agronexa-ai-page" className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold !text-red-600">AgroNexa AI Voice Assistant</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Chat in English and 21 Indian languages. Voice support depends on the speech engines available for your language.
          </p>
          <p className="mt-1 text-xs !text-black dark:!text-white">Agricultural knowledge answers may include dated references from AgroNexa’s local library; it is not a live official database.</p>
          {(!speechSupported || !speechOutputSupported) && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              {!speechSupported && 'Voice input is unavailable. '}{!speechOutputSupported && 'Spoken replies are unavailable. '}Text chat remains available.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={event => changeLanguage(event.target.value)}
            disabled={processing}
            aria-label="Assistant language"
            className="form-control-contrast rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="auto">Detect typed language automatically</option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => { stopVoice(); setAutoSpeak(v => !v) }}
            disabled={!speechOutputSupported || processing}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              autoSpeak
                ? 'border-stone-300 bg-stone-100 text-stone-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                : 'border-slate-300 bg-white text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{autoSpeak ? 'Voice Reply On' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      <section aria-label="Voice Assistant" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 text-stone-800 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={voiceState === 'listening' && useLocalSpeech
              ? () => controller.current.finishRecording()
              : listening ? stopVoice : startListening}
            disabled={!speechSupported || processing}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-200 px-4 py-3 font-semibold disabled:opacity-60 dark:bg-zinc-700"
          >
            {listening ? <MicOff size={20} /> : <Mic size={20} />}
            {voiceState === 'listening' && useLocalSpeech ? 'Finish and send' : listening ? 'Stop listening' : speaking ? 'Interrupt and ask' : 'Start listening'}
          </button>
          {listening && useLocalSpeech && (
            <button type="button" onClick={stopVoice} className="rounded-lg border border-stone-400 px-3 py-2">Cancel recording</button>
          )}
          {speaking && <button type="button" onClick={stopVoice} className="rounded-lg border border-stone-400 px-3 py-2">Stop audio</button>}
          {processing && <button type="button" onClick={stopVoice} className="rounded-lg border border-stone-400 px-3 py-2">Stop conversation</button>}
          {continuous && !listening && !processing && !speaking && (
            <button type="button" onClick={() => { stopVoice(); setContinuous(false) }} className="rounded-lg border border-stone-400 px-3 py-2">End repeat listening</button>
          )}
          <p role="status" className="text-sm">
            {{ starting: 'Waiting for microphone…', listening: 'Listening…', processing: 'Processing…', speaking: 'Speaking…', error: 'Voice or chat interrupted', idle: 'Ready' }[voiceState]}
          </p>
        </div>
        {voiceError && <p role="alert" className="text-sm">{voiceError}</p>}
        <div className="rounded-lg border border-stone-200 p-3 dark:border-zinc-700">
          <p className="text-sm font-semibold">Live transcript</p>
          <p className="mt-1 break-words text-sm text-stone-600 dark:text-zinc-300">{transcript || 'Your spoken question will appear here.'}</p>
        </div>
        {language === 'auto' && (
          <p className="text-sm">The AI detects the language of typed questions. Microphone language is {microphone.label}. Select a language to change it.</p>
        )}
        <div className="flex flex-wrap gap-4 text-sm">
          {localSpeechSupported && browserSpeechSupported && (
            <label className="flex items-center gap-2">Microphone mode
              <select value={useLocalSpeech ? 'local' : 'browser'} disabled={busy || speaking}
                onChange={event => { stopVoice(); setSpeechMode(event.target.value) }}
                className="form-control-contrast rounded border border-stone-400 bg-white px-2 py-1 dark:bg-zinc-800">
                <option value="local">Local transcription</option>
                <option value="browser">Browser speech service</option>
              </select>
            </label>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={continuous} disabled={!speechSupported || !speechOutputSupported || !autoSpeak || processing}
              onChange={event => { stopVoice(); setContinuous(event.target.checked) }} />
            Listen again after each spoken reply
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={wakeWordMode} disabled={!speechSupported || busy || speaking}
              onChange={event => setWakeWordMode(event.target.checked)} />
            Require “Hey AgroNexa”
          </label>
          <label className="flex items-center gap-2">Speech speed
            <input type="range" min="0.7" max="1.4" step="0.1" value={speechRate} disabled={busy || speaking}
              onChange={event => setSpeechRate(Number(event.target.value))} />
          </label>
        </div>
        {canSelectOnlineVoice && (
          <div className="space-y-1 text-sm">
            <label className="flex flex-wrap items-center gap-2">Reply voice
              <select value={voiceSource} onChange={event => changeVoiceSource(event.target.value)} disabled={busy}
                aria-describedby="assistant-online-voice-note"
                className="form-control-contrast rounded border border-stone-400 px-2 py-1">
                <option value="local">Local voice</option>
                <option value="online">Microsoft neural voice (online)</option>
              </select>
            </label>
            <p id="assistant-online-voice-note" className="text-xs text-stone-600 dark:text-zinc-300">
              The online voice sends the reply text to Microsoft for playback and requires internet.
            </p>
          </div>
        )}
        <p className="text-xs text-stone-600 dark:text-zinc-300">
          {useLocalSpeech
            ? 'Press Start listening, speak, then press Finish and send. AgroNexa sends the recording to its server for local transcription and saves only the text. Recording ends after 25 seconds.'
            : 'Listening starts when you press the microphone. The browser may send audio to its speech service. AgroNexa receives and saves the recognized text.'}
        </p>
      </section>

      {/* Conversation Window */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => sendMessage(p)}
              disabled={busy}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              {p}
            </button>
          ))}
        </div>

        <div className="max-h-[400px] space-y-3 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
          {messages.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
              <Bot className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
              Ask AgroNexa AI about weather, your farms, plant diseases, soil health, or schemes.
            </div>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-stone-200 text-stone-800 dark:bg-zinc-800 dark:text-zinc-100'
                      : 'border border-slate-200 bg-white text-slate-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <p lang={getAssistantLanguage(m.language)?.speech} className="whitespace-pre-wrap break-words">{m.content}</p>
                  {m.role === 'assistant' && (
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-600 dark:text-zinc-300">
                      {m.provider && <span>{m.provider === 'Grounded Local Tool Engine' ? 'Local fallback · English' : m.provider}</span>}
                      {speechOutputSupported && (m.speech_code || getAssistantLanguage(m.language)) && (
                        <button type="button" disabled={busy} className="underline underline-offset-4"
                          onClick={() => speaking ? stopVoice() : controller.current.play(m.content, m.speech_code || getAssistantLanguage(m.language)?.speech || 'en-IN', speechRate)}>
                          {speaking ? 'Stop audio' : 'Read aloud'}
                        </button>
                      )}
                    </div>
                  )}
                  {m.tools_used?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.tools_used.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.knowledge_sources?.length > 0 && (
                    <div className="mt-2 border-t border-slate-100 pt-2 dark:border-zinc-700">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Knowledge references</p>
                      <ul className="mt-1 space-y-1 text-[11px] text-slate-600 dark:text-zinc-300">
                        {m.knowledge_sources.map((source) => <li key={source.doc_id}>{source.title} · {source.source} · {source.source_date}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {providerNotice && <p role="status" className="mt-3 text-sm text-amber-800 dark:text-amber-300">{providerNotice}</p>}

        {pendingReminder && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <span>Confirm saving reminder: &ldquo;{pendingReminder}&rdquo;</span>
            <button
              type="button"
              onClick={() => sendMessage(pendingReminder, true)}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
            >
              <CheckCircle2 size={14} />
              Confirm & Save Reminder
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!e.nativeEvent.isComposing) sendMessage(input)
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={input}
            maxLength={1500}
            lang={getAssistantLanguage(language)?.speech}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Agricultural question"
            placeholder="Type your agricultural question..."
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={!input.trim() || busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Send size={16} />
            Send
          </button>
        </form>
      </div>

      <DisclaimerBanner />
    </div>
  )
}

