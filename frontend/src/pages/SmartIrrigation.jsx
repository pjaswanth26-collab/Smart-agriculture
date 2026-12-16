import React, { useEffect, useState } from 'react'
import { Droplets, History } from 'lucide-react'
import { fetchIrrigationHistory, fetchSmartIrrigation, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import { getSavedUserLocation } from '../utils/location'

const STAGES = [
  { value: 'initial', label: 'Initial (Germination / Early)' },
  { value: 'development', label: 'Vegetative Development' },
  { value: 'mid_season', label: 'Mid-Season (Flowering / Grain Fill)' },
  { value: 'late_season', label: 'Late Season (Maturation)' },
]

export default function SmartIrrigation() {
  const savedLoc = getSavedUserLocation()
  const [form, setForm] = useState({
    city: savedLoc?.city || 'Pune',
    crop_name: 'Rice',
    growth_stage: 'mid_season',
    soil_type: 'Black Cotton',
    area_acres: 2.5,
    soil_moisture_pct: '',
  })
  const [plan, setPlan] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadHistory = () => {
    fetchIrrigationHistory(10)
      .then((rows) => setHistory(Array.isArray(rows) ? rows : []))
      .catch(() => {})
  }

  useEffect(() => {
    loadHistory()
  }, [])

  const handleCalculate = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const payload = {
        city: form.city.trim(),
        crop_name: form.crop_name.trim(),
        growth_stage: form.growth_stage,
        soil_type: form.soil_type,
        area_acres: Number(form.area_acres),
        soil_moisture_pct: form.soil_moisture_pct === '' ? null : Number(form.soil_moisture_pct),
      }
      const res = await fetchSmartIrrigation(payload)
      setPlan(res)
      loadHistory()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Smart Irrigation (FAO-56 ET0)</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Calculate crop evapotranspiration (ETc), rainfall deficit, and optimal watering schedule from live weather.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCalculate}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-1"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Location (City)</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Crop Name</label>
            <input
              type="text"
              value={form.crop_name}
              onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Growth Stage</label>
            <select
              value={form.growth_stage}
              onChange={(e) => setForm({ ...form, growth_stage: e.target.value })}
              className="form-control-contrast mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
            >
              {STAGES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Soil Type</label>
              <select
                value={form.soil_type}
                onChange={(e) => setForm({ ...form, soil_type: e.target.value })}
                className="form-control-contrast mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              >
                {['Black Cotton', 'Alluvial', 'Red Loamy', 'Sandy Loam', 'Clay Loam', 'Laterite'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">Soil Moisture (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="Optional"
                value={form.soil_moisture_pct}
                onChange={(e) => setForm({ ...form, soil_moisture_pct: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Droplets size={16} />
            {loading ? 'Calculating ET0...' : 'Calculate Irrigation Schedule'}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          {plan ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                    {plan.weather_location} ({plan.weather_source})
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{plan.action}</h2>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  ETc: {plan.etc_mm_day} mm/day
                </span>
              </div>

              <p className="mt-3 text-sm text-slate-700 dark:text-zinc-300">{plan.suggested_timing}</p>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Ref. ET0</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{plan.et0_mm_day} mm</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Crop Kc</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{plan.crop_coefficient_kc}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">3-Day Rain</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{plan.effective_3day_rain_mm} mm</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-zinc-800">
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Net Deficit</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{plan.net_3day_deficit_mm} mm</p>
                </div>
              </div>

              <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-zinc-400">
                <p><strong>Soil Guidance:</strong> {plan.soil_guidance}</p>
                <p><strong>Drainage / Drought:</strong> {plan.waterlogging_and_drought_notes}</p>
                <p className="italic">{plan.methodology_note}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <Droplets className="mx-auto h-10 w-10 text-emerald-600/60" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-zinc-200">
                Enter crop & soil details to compute FAO-56 ET0 irrigation requirements.
              </p>
            </div>
          )}

          {history.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <History size={16} />
                Recent Irrigation Calculations
              </h3>
              <div className="space-y-2 text-xs">
                {history.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-zinc-800"
                  >
                    <span className="font-semibold text-slate-800 dark:text-zinc-100">
                      {h.crop_name} ({h.soil_type}) — {h.action}
                    </span>
                    <span className="text-slate-500 dark:text-zinc-400">ET0 {h.et0_mm} mm</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <DisclaimerBanner text={plan?.disclaimer} />
        </div>
      </div>
    </div>
  )
}
