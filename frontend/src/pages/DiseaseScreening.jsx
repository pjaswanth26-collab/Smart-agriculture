import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ImagePlus, Loader2, ScanSearch, ShieldCheck } from 'lucide-react'
import { analyzePlantDoctor, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'

export default function DiseaseScreening() {
  const [files, setFiles] = useState([])
  const [cropHint, setCropHint] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [mode, setMode] = useState('hybrid')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const previews = useMemo(() => files.map(file => URL.createObjectURL(file)), [files])

  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews])

  const chooseFiles = (event) => {
    const selected = Array.from(event.target.files || []).slice(0, 5)
    setFiles(selected)
    setResult(null)
    setError(selected.some(file => !file.type.startsWith('image/'))
      ? 'Choose image files such as JPG, PNG, or WEBP.'
      : selected.some(file => file.size > 10 * 1024 * 1024)
        ? 'Each image must be smaller than 10 MB.'
        : '')
  }

  const analyze = async (event) => {
    event.preventDefault()
    if (!files.length) return setError('Choose at least one clear plant photo first.')
    if (files.some(file => !file.type.startsWith('image/') || file.size > 10 * 1024 * 1024)) return
    setLoading(true)
    setError('')
    const form = new FormData()
    files.forEach(file => form.append('files', file))
    form.append('crop_hint', cropHint)
    form.append('symptoms_text', symptoms)
    form.append('ai_execution_mode', mode)
    try {
      const data = await analyzePlantDoctor(form)
      setResult(data)
    } catch (err) {
      setError(getErrorMessage(err, 'Plant screening failed. Check your connection and try again.'))
    } finally {
      setLoading(false)
    }
  }

  const assessment = result?.sections?.B_health_assessment
  const identification = result?.sections?.A_identification
  const actions = result?.sections?.D_immediate_actions || result?.simple_farmer_mode?.what_to_do_today || []

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">AI Plant Doctor</h1>
        <p className="mt-1 text-sm text-slate-600">Upload up to five clear photos and describe what you see. The result is a preliminary screening, not a confirmed diagnosis.</p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={analyze} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="block text-sm font-semibold text-slate-800">
            Plant photos
            <input className="mt-2 block w-full rounded-lg border border-slate-300 p-2 text-sm" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseFiles} />
            <span className="mt-1 block text-xs font-normal text-slate-500">JPG, PNG, or WEBP; up to 5 photos, 10 MB each.</span>
          </label>
          {previews.length > 0 && <div className="flex gap-2 overflow-x-auto">{previews.map((url, index) => <img key={url} src={url} alt={`Plant photo ${index + 1}`} className="h-24 w-24 rounded-lg border object-cover" />)}</div>}

          <label className="block text-sm font-semibold text-slate-800">Crop name (optional)
            <input value={cropHint} onChange={e => setCropHint(e.target.value)} maxLength={80} placeholder="For example, tomato" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-semibold text-slate-800">What symptoms do you notice?
            <textarea value={symptoms} onChange={e => setSymptoms(e.target.value)} maxLength={1000} rows={3} placeholder="When did it start? Which leaves or parts are affected?" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="block text-sm font-semibold text-slate-800">Analysis mode
            <select value={mode} onChange={e => setMode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal">
              <option value="hybrid">AI vision when configured, with local fallback</option>
              <option value="local">Local screening only</option>
            </select>
          </label>
          <button disabled={!files.length || loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
            {loading ? 'Checking photos…' : 'Screen plant photos'}
          </button>
        </form>

        <section className="space-y-4">
          <div className="min-h-64 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {result ? (
              result.accepted ? (
                <div className="space-y-5">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-emerald-700" />
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Preliminary screening</p><h2 className="text-xl font-bold text-slate-900">{assessment?.possible_disease || 'Needs closer review'}</h2><p className="text-sm text-slate-600">{identification?.common_name} · {assessment?.status}</p></div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700"><strong>What you can do:</strong><ul className="mt-2 list-disc space-y-1 pl-5">{actions.slice(0, 4).map((action, index) => <li key={index}>{action}</li>)}</ul></div>
                  <div className="space-y-1 text-xs text-slate-600"><p><strong>Analysis used:</strong> {result.model_used}</p><p><strong>Vision service:</strong> {result.analysis_mode?.vision_status === 'used' ? 'Gemini vision result used' : result.analysis_mode?.vision_status === 'not_requested' ? 'Not requested; local screening used' : `Not available; local screening used (${result.analysis_mode?.fallback_reason})`}</p><p><strong>Limit:</strong> {result.analysis_mode?.diagnostic_limit}</p></div>
                  {assessment?.visible_abnormalities?.length > 0 && <div><strong className="text-sm">Visible signs</strong><ul className="mt-1 list-disc pl-5 text-sm text-slate-700">{assessment.visible_abnormalities.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {result.rag_references?.length > 0 && <div className="rounded-xl border border-slate-200 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Dated local references (not live guidance)</p><ul className="mt-2 space-y-1 text-xs text-slate-600">{result.rag_references.map(reference => <li key={reference.doc_id}>{reference.title} · {reference.source} · {reference.source_date}</li>)}</ul></div>}
                  <p className="text-xs text-slate-500">Report saved to your account · ID {result.report_id}</p>
                </div>
              ) : (
                <div className="flex gap-3 text-amber-900"><AlertTriangle className="h-5 w-5 shrink-0" /><div><h2 className="font-bold">Photo could not be screened</h2><p className="mt-1 text-sm">{result.message}</p></div></div>
              )
            ) : (
              <div className="py-12 text-center"><ImagePlus className="mx-auto h-10 w-10 text-emerald-700/60" /><p className="mt-3 text-sm font-medium text-slate-700">Your screening will appear here</p><p className="mt-1 text-xs text-slate-500">Good daylight and close, in-focus photos help.</p></div>
            )}
          </div>
          <DisclaimerBanner />
        </section>
      </div>
    </div>
  )
}
