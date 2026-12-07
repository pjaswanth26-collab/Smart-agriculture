import React, { useState } from 'react'
import { CheckCircle2, FlaskConical, Leaf } from 'lucide-react'
import { getErrorMessage, getFertilizerGuidance } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'

const TARGET_CROPS = ['Rice', 'Wheat', 'Maize', 'Cotton', 'Sugarcane', 'Chickpea', 'Soybean', 'Tomato', 'Potato']

const STATUS_STYLES = {
  Low: { badge: 'bg-rose-100 text-rose-800', bar: 'bg-rose-500' },
  Optimal: { badge: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-600' },
  High: { badge: 'bg-amber-100 text-amber-800', bar: 'bg-amber-500' },
}

export default function FertilizerGuidance() {
  const [form, setForm] = useState({
    N: 42,
    P: 38,
    K: 50,
    ph: 6.2,
    crop_name: 'Rice',
  })
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleAnalyze = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const data = await getFertilizerGuidance({
        N: Number(form.N),
        P: Number(form.P),
        K: Number(form.K),
        ph: Number(form.ph),
        crop_name: form.crop_name.trim(),
      })
      setResult(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Fertilizer & Soil Nutrient Guidance</h1>
        <p className="text-sm text-slate-500">
          Analyze soil N-P-K and pH balance against crop targets for preliminary amendment advice.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1"
        >
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Soil Test Parameters</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Target Crop</label>
            <select
              value={form.crop_name}
              onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            >
              {TARGET_CROPS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Nitrogen (N, kg/ha)</label>
              <input
                type="number"
                min="0"
                max="300"
                value={form.N}
                onChange={(e) => setForm({ ...form, N: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Phosphorus (P, kg/ha)</label>
              <input
                type="number"
                min="0"
                max="300"
                value={form.P}
                onChange={(e) => setForm({ ...form, P: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Potassium (K, kg/ha)</label>
              <input
                type="number"
                min="0"
                max="350"
                value={form.K}
                onChange={(e) => setForm({ ...form, K: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Soil pH</label>
              <input
                type="number"
                min="0"
                max="14"
                step="0.1"
                value={form.ph}
                onChange={(e) => setForm({ ...form, ph: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? 'Analyzing Nutrients...' : 'Analyze Soil Nutrients'}
          </button>
        </form>

        {/* Results */}
        <div className="space-y-4 lg:col-span-2">
          {result ? (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Nutrient Profile for {result.crop_name}
                    </h2>
                    <p className="text-xs text-slate-500">{result.summary}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                    pH {result.ph_value} · {result.ph_status}
                  </span>
                </div>

                {/* N-P-K Status Bars */}
                <div className="mt-5 space-y-4">
                  {result.nutrient_statuses.map((item) => {
                    const style = STATUS_STYLES[item.status] || STATUS_STYLES.Optimal
                    return (
                      <div key={item.nutrient} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900">
                            {item.label}: {item.current_value} kg/ha
                          </span>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}>
                            {item.status}
                          </span>
                        </div>
                        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all ${style.bar}`}
                            style={{ width: `${item.fill_percent}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600">{item.guidance}</p>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <span className="font-semibold">Soil pH Assessment: </span>
                  {result.ph_guidance}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <FlaskConical className="h-4 w-4 text-emerald-700" />
                    NPK & Mineral Suggestions
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
                    {result.inorganic_suggestions.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Leaf className="h-4 w-4 text-emerald-700" />
                    Organic & Bio-Amendments
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700">
                    {result.organic_amendments.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <FlaskConical className="mx-auto h-10 w-10 text-emerald-600/50" />
              <p className="mt-3 text-sm font-medium text-slate-700">Enter Soil Test Values</p>
              <p className="mt-1 text-xs text-slate-500">
                Provide N, P, K, pH, and target crop to inspect nutrient status bars and amendment guidance.
              </p>
            </div>
          )}

          <DisclaimerBanner text={result?.disclaimer} />
        </div>
      </div>
    </div>
  )
}
