import React, { useState } from 'react'
import { Sparkles, Sprout } from 'lucide-react'
import { getErrorMessage, recommendCrop } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'

const FIELD_DEFS = [
  { key: 'N', label: 'Nitrogen (N)', unit: 'kg/ha', min: 0, max: 200, step: 1 },
  { key: 'P', label: 'Phosphorus (P)', unit: 'kg/ha', min: 0, max: 200, step: 1 },
  { key: 'K', label: 'Potassium (K)', unit: 'kg/ha', min: 0, max: 250, step: 1 },
  { key: 'ph', label: 'Soil pH', unit: 'pH', min: 3.5, max: 9.5, step: 0.1 },
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 5, max: 48, step: 0.5 },
  { key: 'humidity', label: 'Relative Humidity', unit: '%', min: 10, max: 100, step: 1 },
  { key: 'rainfall', label: 'Seasonal Rainfall', unit: 'mm', min: 10, max: 350, step: 1 },
]

const PRESETS = [
  {
    name: 'Kharif Paddy Profile',
    values: { N: 82, P: 48, K: 40, ph: 6.4, temperature: 24.0, humidity: 82, rainfall: 230 },
  },
  {
    name: 'Rabi Chickpea Profile',
    values: { N: 40, P: 68, K: 80, ph: 7.3, temperature: 19.0, humidity: 18, rainfall: 80 },
  },
  {
    name: 'Deccan Cotton Profile',
    values: { N: 118, P: 46, K: 20, ph: 6.9, temperature: 24.5, humidity: 80, rainfall: 80 },
  },
]

export default function CropRecommendation() {
  const [inputs, setInputs] = useState(PRESETS[0].values)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handlePredict = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const payload = Object.fromEntries(
        Object.entries(inputs).map(([k, v]) => [k, Number(v)]),
      )
      const data = await recommendCrop(payload)
      setResult(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Crop Recommendation</h1>
          <p className="text-sm text-slate-500">
            Tune soil macronutrients, pH, and climate sliders to predict best-fit crops.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => setInputs(preset.values)}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Interactive Sliders */}
        <form
          onSubmit={handlePredict}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FIELD_DEFS.map(({ key, label, unit, min, max, step }) => (
              <div key={key} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">{label}</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={min}
                      max={max}
                      step={step}
                      value={inputs[key]}
                      onChange={(e) => setInputs({ ...inputs, [key]: e.target.value })}
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <span className="text-xs text-slate-500">{unit}</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={inputs[key]}
                  onChange={(e) => setInputs({ ...inputs, [key]: Number(e.target.value) })}
                  className="mt-3 w-full cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                  <span>{min}</span>
                  <span>{max}</span>
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Evaluating Soil & Climate...' : 'Predict Best-Fit Crop'}
          </button>
        </form>

        {/* Prediction Card */}
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {result ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                      Top Recommended Crop
                    </p>
                    <h2 className="mt-1 text-3xl font-bold text-slate-900">{result.recommended_crop}</h2>
                  </div>
                  <div className="rounded-xl bg-emerald-100 p-3 text-emerald-800">
                    <Sprout className="h-6 w-6" />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-600">
                    <span>Model Confidence</span>
                    <span>{result.confidence}%</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${Math.min(100, result.confidence)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">Engine: {result.model_used}</p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                  {result.agronomic_notes}
                </div>

                {result.alternative_crops?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Alternative Candidates
                    </p>
                    <div className="space-y-2">
                      {result.alternative_crops.map((alt) => (
                        <div
                          key={alt.crop}
                          className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm"
                        >
                          <span className="font-medium text-slate-800">{alt.crop}</span>
                          <span className="text-xs font-semibold text-slate-500">{alt.confidence}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-12 text-center">
                <Sprout className="mx-auto h-10 w-10 text-emerald-600/50" />
                <p className="mt-3 text-sm font-medium text-slate-700">Ready to Predict</p>
                <p className="mt-1 text-xs text-slate-500">
                  Adjust the parameters or pick a sample profile and click &ldquo;Predict Best-Fit Crop&rdquo;.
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
