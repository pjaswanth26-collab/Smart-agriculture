import React, { useRef, useState } from 'react'
import { CheckCircle2, ImagePlus, Loader2, ScanSearch, ShieldAlert } from 'lucide-react'
import { detectLeafDisease, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'

export default function DiseaseScreening() {
  const fileInputRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const handleFileSelected = (file) => {
    setError('')
    setResult(null)
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid leaf image (JPG, PNG, or WEBP).')
      return
    }
    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files?.[0]) {
      handleFileSelected(e.dataTransfer.files[0])
    }
  }

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Upload a plant leaf image first.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await detectLeafDisease(selectedFile)
      setResult(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const isHealthy = result?.predicted_class === 'Healthy'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Plant Leaf Disease Screening</h1>
        <p className="text-sm text-slate-500">
          Upload a clear leaf photo for 224×224 MobileNetV2 preprocessing and preliminary screening.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Drag-and-drop uploader */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div
            onDragEnter={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
              dragActive
                ? 'border-emerald-600 bg-emerald-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-emerald-500 hover:bg-emerald-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />

            {previewUrl ? (
              <div className="space-y-3">
                <img
                  src={previewUrl}
                  alt="Leaf preview"
                  className="mx-auto max-h-64 rounded-xl border border-slate-200 object-contain shadow-sm"
                />
                <p className="text-xs font-medium text-slate-600">
                  {selectedFile?.name} ({Math.round((selectedFile?.size || 0) / 1024)} KB) — Click to replace
                </p>
              </div>
            ) : (
              <>
                <ImagePlus className="h-10 w-10 text-emerald-700" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Drag & drop a leaf photo here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-500">Supports PNG, JPG, WEBP up to 10 MB</p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!selectedFile || loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
            {loading ? 'Preprocessing & Screening Leaf...' : 'Run Disease Screening'}
          </button>
        </div>

        {/* Screening Result */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {result ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Screening Result
                    </p>
                    <h2 className="mt-1 text-2xl font-bold text-slate-900">{result.predicted_class}</h2>
                    <span
                      className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        isHealthy ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {result.severity}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold text-emerald-700">{result.confidence}%</span>
                    <p className="text-[11px] text-slate-500">Confidence</p>
                  </div>
                </div>

                <div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${isHealthy ? 'bg-emerald-600' : 'bg-amber-500'}`}
                      style={{ width: `${Math.min(100, result.confidence)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Pipeline: {result.model_used} · Input: {result.image_metadata?.original_width}×
                    {result.image_metadata?.original_height} → 224×224 RGB
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Preventive & Field Care Steps</h3>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700">
                    {result.preventive_care_tips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center">
                <ScanSearch className="mx-auto h-10 w-10 text-emerald-600/50" />
                <p className="mt-3 text-sm font-medium text-slate-700">Awaiting Leaf Sample</p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload an image on the left to inspect predicted condition and preventive care tips.
                </p>
              </div>
            )}
          </div>

          <DisclaimerBanner text={result?.disclaimer} />
        </div>
      </div>
    </div>
  )
}
