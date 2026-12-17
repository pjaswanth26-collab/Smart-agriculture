import React, { useEffect, useState } from 'react'
import { Camera, Loader2, ScanSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { analyzePlantDoctor, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import PlantReportDetails from '../components/PlantReportDetails'
import { LANGUAGES, getAssistantLanguage, readLanguagePreference } from '../utils/assistantLanguage'

const panel = 'rounded-2xl border border-stone-200 bg-white p-5 dark:border-zinc-700 dark:bg-zinc-900'
const field = 'mt-1 block w-full rounded-lg border border-stone-300 bg-transparent px-3 py-2 font-normal dark:border-zinc-600'
const reportLanguages = LANGUAGES.filter(item => ['en', 'kn', 'te', 'hi', 'ta', 'mr'].includes(item.code))

export default function DiseaseScreening() {
  const [files, setFiles] = useState([])
  const [previews, setPreviews] = useState([])
  const [cropHint, setCropHint] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [environment, setEnvironment] = useState('')
  const [part, setPart] = useState('leaf')
  const [mode, setMode] = useState('auto')
  const [language, setLanguage] = useState(() => {
    const saved = getAssistantLanguage(readLanguagePreference().language)
    return reportLanguages.includes(saved) ? saved.speech : 'en-IN'
  })
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file))
    setPreviews(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [files])

  function choose(event) {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    if (!selected.length) return
    if (files.length + selected.length > 5) return setError('Choose up to five photos in total.')
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
      return setError('Choose JPG, PNG, or WEBP photos up to 10 MB each.')
    }
    setFiles(previous => [...previous, ...selected])
    setResult(null)
    setError('')
  }

  async function analyze(event) {
    event.preventDefault()
    if (!files.length || loading) return
    setLoading(true)
    setError('')
    setResult(null)
    const form = new FormData()
    files.forEach(file => form.append('files', file))
    form.append('crop_hint', cropHint)
    form.append('symptoms_text', symptoms)
    form.append('environment_notes', environment)
    form.append('plant_part', part)
    form.append('ai_execution_mode', mode)
    form.append('language', language)
    try {
      setResult(await analyzePlantDoctor(form))
    } catch (err) {
      setError(getErrorMessage(err, 'Plant screening failed. Check your connection and try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 text-stone-800 dark:text-zinc-100">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight !text-red-600">Plant Doctor</h1>
          <p className="mt-1 text-sm !text-black dark:!text-white opacity-100">Identify a plant and review signs of disease, pests, and nutrient stress.</p>
        </div>
        <Link className="text-sm underline underline-offset-4" to="/reports">Saved reports and follow-ups</Link>
      </header>

      {error && <div role="alert" className={panel}>{error}</div>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)]">
        <form onSubmit={analyze} className={panel}>
          <fieldset disabled={loading} className="min-w-0 space-y-4 text-sm">
            <legend className="mb-3 font-semibold">Photos and field notes</legend>
            <p className="text-stone-600 dark:text-zinc-300">Add close-ups and a whole-plant photo of the same plant. Use up to five JPG, PNG, or WEBP files, 10 MB each.</p>
            <label className="block font-medium">Upload photos
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choose} className={field} />
            </label>
            <label className="block font-medium"><Camera size={16} className="mr-1 inline" />Take a photo
              <input type="file" accept="image/*" capture="environment" onChange={choose} className={field} />
            </label>
            {previews.length > 0 && (
              <ul className="flex flex-wrap gap-3">
                {previews.map((url, index) => (
                  <li key={url}>
                    <img src={url} alt={`Plant view ${index + 1}`} className="h-16 w-16 rounded-lg object-cover" />
                    <button type="button" className="mt-1 text-xs underline" aria-label={`Remove photo ${index + 1}`} onClick={() => {
                      setFiles(previous => previous.filter((_, i) => index !== i))
                      setResult(null)
                      setError('')
                    }}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <label className="block font-medium">Plant part
              <select value={part} onChange={event => setPart(event.target.value)} className={`form-control-contrast ${field}`}>
                {['leaf', 'whole plant', 'stem', 'root', 'flower', 'fruit'].map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block font-medium">Crop name, if known
              <input value={cropHint} onChange={event => setCropHint(event.target.value)} maxLength={80} className={field} />
            </label>
            <label className="block font-medium">Visible symptoms
              <textarea value={symptoms} onChange={event => setSymptoms(event.target.value)} rows={2} maxLength={1000} className={field} />
            </label>
            <label className="block font-medium">Recent weather, watering, or field changes
              <textarea value={environment} onChange={event => setEnvironment(event.target.value)} rows={2} maxLength={1000} className={field} />
            </label>
            <label className="block font-medium">Analysis mode
              <select value={mode} onChange={event => setMode(event.target.value)} className={`form-control-contrast ${field}`}>
                <option value="auto">Automatic image analysis</option>
                <option value="hybrid">Gemini image analysis</option>
                <option value="ollama">Ollama local image analysis</option>
                <option value="local">Local photo quality checks</option>
              </select>
            </label>
            {mode !== 'local' && (
              <label className="block font-medium">Report language
                <select value={language} onChange={event => setLanguage(event.target.value)} className={`form-control-contrast ${field}`}>
                  {reportLanguages.map(item => <option key={item.code} value={item.speech}>{item.label}</option>)}
                </select>
              </label>
            )}
            {mode === 'auto' && <p className="text-xs text-stone-600 dark:text-zinc-300">Automatic uses Gemini when a key is configured and sends photos and notes to Google. Otherwise it uses the local vision model, which can take a minute or more. Start with one clear photo.</p>}
            {mode === 'hybrid' && <p className="text-xs text-stone-600 dark:text-zinc-300">Photos and field notes are sent to Google for analysis.</p>}
            {mode === 'ollama' && <p className="text-xs text-stone-600 dark:text-zinc-300">Photos stay on this computer. Start with one clear photo. Local analysis may take a minute or more.</p>}
            <button disabled={!files.length || loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-stone-200 px-4 py-2.5 font-semibold disabled:opacity-60 dark:bg-zinc-700">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <ScanSearch size={16} />}
              {loading ? 'Checking photos…' : 'Analyze plant'}
            </button>
          </fieldset>
        </form>
        <div className="space-y-4">
          <article className={panel} aria-busy={loading}>
            {result ? <PlantReportDetails report={result} reportId={result.report_id} /> : (
              <p role="status" className="text-sm text-stone-600 dark:text-zinc-300">
                {loading ? 'Plant analysis is in progress.' : 'Your report will appear here after you analyze the photos.'}
              </p>
            )}
          </article>
          <DisclaimerBanner />
        </div>
      </div>
    </div>
  )
}
