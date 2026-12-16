import React, { useEffect, useState } from 'react'
import { CloudRain, Droplets, Search, Sun, Wind } from 'lucide-react'
import { fetchWeather, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import { getSavedUserLocation } from '../utils/location'

const QUICK_CITIES = ['Pune', 'Ludhiana', 'Indore', 'Coimbatore', 'Varanasi', 'Nagpur']

const ACTION_BADGES = {
  'Delay Irrigation': 'bg-sky-100 text-sky-900 border-sky-200',
  'Schedule Light Irrigation': 'bg-emerald-100 text-emerald-900 border-emerald-200',
  'Standard Irrigation': 'bg-amber-100 text-amber-900 border-amber-200',
  'Monitor Soil Moisture': 'bg-slate-100 text-slate-800 border-slate-200',
}

export default function WeatherIrrigation() {
  const initialCity = getSavedUserLocation()?.city || 'Pune'
  const [city, setCity] = useState(initialCity)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadWeather = async (targetCity, saveHistory = false) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchWeather({ city: targetCity, save_history: saveHistory })
      setData(res)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWeather(initialCity, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSearch = (e) => {
    e.preventDefault()
    if (!city.trim()) return
    loadWeather(city.trim(), true)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Weather & Irrigation Support</h1>
        <p className="text-sm text-slate-500">
          Inspect live or fallback local weather, 3-day rainfall outlook, and actionable watering advice.
        </p>
      </div>

      {/* City Lookup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Enter city or agricultural hub (e.g., Pune, Ludhiana)..."
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Check Weather & Advice'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Quick Hubs:</span>
          {QUICK_CITIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCity(c)
                loadWeather(c, true)
              }}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Current Conditions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {data.location} {data.country ? `(${data.country})` : ''}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Data source: <span className="font-semibold uppercase">{data.source}</span>
                  </p>
                </div>
                <Sun className="h-8 w-8 text-amber-500" />
              </div>

              <div className="mt-5 flex items-baseline gap-2">
                <span className="text-4xl font-bold text-slate-900">{data.temperature_c}°C</span>
                <span className="text-sm text-slate-500">{data.condition}</span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                <div>
                  <Droplets className="mx-auto h-4 w-4 text-sky-600" />
                  <p className="mt-1 font-semibold text-slate-800">{data.humidity_pct}%</p>
                  <p className="text-slate-500">Humidity</p>
                </div>
                <div>
                  <Wind className="mx-auto h-4 w-4 text-slate-600" />
                  <p className="mt-1 font-semibold text-slate-800">{data.wind_kmh} km/h</p>
                  <p className="text-slate-500">Wind</p>
                </div>
                <div>
                  <CloudRain className="mx-auto h-4 w-4 text-emerald-700" />
                  <p className="mt-1 font-semibold text-slate-800">{data.rainfall_mm_24h} mm</p>
                  <p className="text-slate-500">Recent Rain</p>
                </div>
              </div>
            </div>

            {/* Irrigation Scheduling Recommendation */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Irrigation Decision Support
                </p>
                <div className="mt-2">
                  <span
                    className={`inline-flex rounded-full border px-3.5 py-1 text-sm font-bold ${
                      ACTION_BADGES[data.irrigation_action] || ACTION_BADGES['Monitor Soil Moisture']
                    }`}
                  >
                    {data.irrigation_action}
                  </span>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-slate-700">{data.irrigation_advice}</p>
              </div>

              {/* 3-Day Forecast Cards */}
              <div className="mt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  3-Day Agricultural Outlook
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {data.forecast_3day.map((day) => (
                    <div key={day.day} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <p className="text-xs font-bold text-slate-800">{day.day}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{day.condition}</p>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {day.temp_min_c}° – {day.temp_max_c}°C
                      </p>
                      <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                        <span>RH {day.humidity_pct}%</span>
                        <span>Rain {day.rain_mm} mm</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <DisclaimerBanner text={data.disclaimer} />
        </>
      )}
    </div>
  )
}
