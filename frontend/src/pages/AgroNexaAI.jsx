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
import { chatWithAgroNexa, fetchAIChatHistory, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import { getSavedUserLocation } from '../utils/location'

const LANGUAGES = [
  { code: 'en', label: 'English', speech: 'en-IN' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', speech: 'kn-IN' },
  { code: 'te', label: 'తెలుగు (Telugu)', speech: 'te-IN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', speech: 'hi-IN' },
  { code: 'ta', label: 'தமிழ் (Tamil)', speech: 'ta-IN' },
  { code: 'mr', label: 'मराठी (Marathi)', speech: 'mr-IN' },
]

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
  const [language, setLanguage] = useState('en')
  const [voiceState, setVoiceState] = useState('idle') // idle | listening | thinking | speaking
  const [continuous, setContinuous] = useState(false)
  const [wakeWordMode, setWakeWordMode] = useState(false)
  const [speechRate, setSpeechRate] = useState(1.0)
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [pendingReminder, setPendingReminder] = useState('')
  const [error, setError] = useState('')

  const recognitionRef = useRef(null)
  const chatEndRef = useRef(null)

  const SpeechRecognition =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
  const speechSupported = Boolean(SpeechRecognition)
  const speechOutputSupported = typeof window !== 'undefined' && Boolean(window.speechSynthesis) && typeof SpeechSynthesisUtterance !== 'undefined'

  useEffect(() => {
    fetchAIChatHistory('default', 30)
      .then((rows) => setMessages(Array.isArray(rows) ? rows.map(row => ({ ...row, knowledge_sources: row.knowledge_sources || [] })) : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, voiceState])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
  }, [])

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    if (voiceState === 'speaking') setVoiceState('idle')
  }

  const speakText = (text, speechCode) => {
    if (!autoSpeak || !speechOutputSupported) {
      setVoiceState('idle')
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = speechCode
    utter.rate = speechRate
    const matchingVoice = window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase() === speechCode.toLowerCase())
    if (matchingVoice) utter.voice = matchingVoice
    utter.onstart = () => setVoiceState('speaking')
    utter.onend = () => {
      setVoiceState('idle')
      if (continuous && speechSupported) startListening()
    }
    utter.onerror = () => setVoiceState('idle')
    window.speechSynthesis.speak(utter)
  }

  const sendMessage = async (textToSend, confirmReminder = false) => {
    const trimmed = (textToSend || '').trim()
    if (!trimmed) return
    setError('')
    stopSpeaking()

    if (!confirmReminder) {
      setMessages((prev) => [...prev, { role: 'user', content: trimmed, language }])
      setInput('')
    }

    setVoiceState('thinking')
    const loc = getSavedUserLocation()
    const aiMode = localStorage.getItem('agronexa_ai_mode') || 'hybrid'

    try {
      const res = await chatWithAgroNexa({
        message: trimmed,
        session_id: 'default',
        language,
        city: loc?.city || undefined,
        lat: loc?.lat ?? undefined,
        lon: loc?.lon ?? undefined,
        confirm_reminder: confirmReminder,
        ai_execution_mode: aiMode,
      })

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          language: res.language,
          tools_used: res.tools_used,
          knowledge_sources: res.knowledge_sources,
          provider: res.provider,
        },
      ])

      if (res.requires_reminder_confirmation && !confirmReminder) {
        setPendingReminder(trimmed)
      } else {
        setPendingReminder('')
      }

      if (autoSpeak && speechOutputSupported) {
        speakText(res.reply, res.speech_code)
      } else {
        setVoiceState('idle')
        if (continuous && speechSupported) window.setTimeout(startListening, 250)
      }
    } catch (err) {
      setError(getErrorMessage(err))
      setVoiceState('idle')
    }
  }

  const startListening = () => {
    if (!SpeechRecognition) {
      setError('Browser Speech Recognition is unavailable in this browser. Use text chat below.')
      return
    }
    stopSpeaking()
    setError('')

    const recognition = new SpeechRecognition()
    const langObj = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0]
    recognition.lang = langObj.speech
    recognition.interimResults = false
    recognition.continuous = false

    recognition.onstart = () => setVoiceState('listening')
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      if (!transcript) return
      if (wakeWordMode) {
        const lower = transcript.toLowerCase()
        if (!lower.includes('hey agronexa') && !lower.includes('agronexa')) {
          setVoiceState('idle')
          return
        }
      }
      const cleaned = transcript.replace(/hey agronexa/gi, '').trim() || transcript
      sendMessage(cleaned)
    }
    recognition.onerror = (e) => {
      if (e.error !== 'no-speech') {
        setError(`Microphone error: ${e.error}. Check browser microphone permissions.`)
      }
      setVoiceState('idle')
    }
    recognition.onend = () => {
      setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev))
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      setVoiceState('idle')
      setError('Could not start the microphone. Try again and check browser microphone permissions.')
    }
  }

  const stopListening = () => {
    recognitionRef.current?.stop()
    setVoiceState('idle')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AgroNexa AI Voice Assistant</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Speak or chat in English, Kannada, Telugu, Hindi, Tamil, or Marathi with live farm & weather tools.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">Agricultural knowledge answers may include dated references from AgroNexa’s local library; it is not a live official database.</p>
          {(!speechSupported || !speechOutputSupported) && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              {!speechSupported && 'Voice input is unavailable. '}{!speechOutputSupported && 'Spoken replies are unavailable. '}Text chat remains available.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Assistant language"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            disabled={!speechOutputSupported}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              autoSpeak
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{autoSpeak ? 'Voice Reply On' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Voice Control Bar & Waveform */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={voiceState === 'listening' ? stopListening : startListening}
              disabled={!speechSupported}
              className={`flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md transition ${
                voiceState === 'listening'
                  ? 'animate-pulse bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50'
              }`}
              aria-label={voiceState === 'listening' ? 'Stop microphone' : 'Start speaking'}
            >
              {voiceState === 'listening' ? <MicOff size={24} /> : <Mic size={24} />}
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {voiceState === 'listening'
                    ? 'Listening...'
                    : voiceState === 'thinking'
                      ? 'Thinking & checking tools...'
                      : voiceState === 'speaking'
                        ? 'Speaking response...'
                        : speechSupported
                          ? 'Tap microphone to speak'
                          : 'Speech API unavailable — use text chat'}
                </span>
              </div>

              {/* Animated waveform bars */}
              <div className="mt-2 flex h-5 items-end gap-1">
                {[1, 2, 3, 4, 5, 6, 7].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 rounded-full transition-all ${
                      voiceState === 'listening' || voiceState === 'speaking'
                        ? 'animate-bounce bg-emerald-600'
                        : 'h-1.5 bg-slate-300 dark:bg-zinc-700'
                    }`}
                    style={{
                      height:
                        voiceState === 'listening' || voiceState === 'speaking'
                          ? `${8 + ((bar * 7) % 14)}px`
                          : '6px',
                      animationDelay: `${bar * 80}ms`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={continuous}
                onChange={(e) => setContinuous(e.target.checked)}
                disabled={!speechSupported}
              />
              Continue listening after replies
            </label>

            <label className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={wakeWordMode}
                onChange={(e) => setWakeWordMode(e.target.checked)}
                disabled={!speechSupported}
              />
              Require &ldquo;Hey AgroNexa&rdquo; in command
            </label>

            <label className="flex items-center gap-2 text-slate-600 dark:text-zinc-300">
              <span>Speed: {speechRate.toFixed(1)}x</span>
              <input
                type="range"
                min="0.7"
                max="1.4"
                step="0.1"
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-20"
              />
            </label>

            {voiceState === 'speaking' && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="rounded-lg bg-rose-100 px-2.5 py-1 font-semibold text-rose-800 dark:bg-rose-900/40 dark:text-rose-200"
              >
                Interrupt
              </button>
            )}
          </div>
          {wakeWordMode && <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">The microphone listens only after you tap it; this is not background wake-word listening.</p>}
        </div>
      </div>

      {/* Conversation Window */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => sendMessage(p)}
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
                      ? 'bg-emerald-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <p>{m.content}</p>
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

        {pendingReminder && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <span>Confirm saving reminder: &ldquo;{pendingReminder}&rdquo;</span>
            <button
              type="button"
              onClick={() => sendMessage(pendingReminder, true)}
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
            sendMessage(input)
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your agricultural question..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={!input.trim() || voiceState === 'thinking'}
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
