import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CloudRain,
  Droplets,
  FlaskConical,
  History,
  MapPin,
  ScanSearch,
  Sprout,
  Thermometer,
  Wheat,
} from 'lucide-react'
import { fetchCrops, fetchFarms, fetchHistory, fetchWeather, getErrorMessage } from '../api/client'
import DisclaimerBanner from '../components/DisclaimerBanner'
import MetricCards from '../components/MetricCards'

const MODULE_BADGES = {
  crop: 'bg-emerald-100 text-emerald-800',
  fertilizer: 'bg-amber-100 text-amber-800',
  disease: 'bg-rose-100 text-rose-800',
  irrigation: 'bg-sky-100 text-sky-800',
}

export default function Dashboard() {
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [history, setHistory] = useState([])
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadDashboard = async () => {
      setLoading(true)
      setError('')
      try {
        const [farmsData, cropsData, historyData, weatherData] = await Promise.all([
          fetchFarms(),
          fetchCrops(),
          fetchHistory({ limit: 8 }),
          fetchWeather({ city: 'Pune', save_history: false }),
        ])
        if (!active) return
        setFarms(farmsData)
        setCrops(cropsData)
        setHistory(historyData)
        setWeather(weatherData)
      } catch (err) {
        if (active) setError(getErrorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    loadDashboard()
    return () => {
      active = false
    }
  }, [])

  const totalAcres = farms.reduce((sum, f) => sum + Number(f.area_acres || 0), 0)
  const activeCrops = crops.filter((c) => c.status?.toLowerCase() === 'active').length

  const metrics = [
    {
      label: 'Registered Farms',
      value: loading ? '...' : farms.length,
      subtext: `${totalAcres.toFixed(1)} total acres managed`,
      icon: MapPin,
      accentClass: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Active Crops',
      value: loading ? '...' : activeCrops,
      subtext: `${crops.length} total seasonal records`,
      icon: Wheat,
      accentClass: 'bg-lime-50 text-lime-700',
    },
    {
      label: 'Advisory Queries',
      value: loading ? '...' : history.length,
      subtext: 'Recent ML & guidance runs',
      icon: History,
      accentClass: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Weather Snapshot',
      value: weather ? `${weather.temperature_c}°C` : '...',
      subtext: weather ? `${weather.location} · ${weather.irrigation_action}` : 'Loading forecast...',
      icon: CloudRain,
      accentClass: 'bg-sky-50 text-sky-700',
    },
  ]

  const quickModules = [
    {
      to: '/recommend-crop',
      title: 'Crop Recommendation',
      desc: 'Predict optimal crops using soil NPK, pH, temperature, humidity & rainfall.',
      icon: Sprout,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      to: '/fertilizer-guidance',
      title: 'Fertilizer Guidance',
      desc: 'Evaluate soil nutrient deficits/surpluses with organic & NPK suggestions.',
      icon: FlaskConical,
      color: 'text-amber-700 bg-amber-50',
    },
    {
      to: '/disease-screening',
      title: 'Leaf Disease Screening',
      desc: 'Upload leaf photos for MobileNetV2-based preliminary disease screening.',
      icon: ScanSearch,
      color: 'text-rose-700 bg-rose-50',
    },
    {
      to: '/weather-irrigation',
      title: 'Weather & Irrigation',
      desc: 'Check 3-day rainfall outlooks and smart watering schedules by city.',
      icon: CloudRain,
      color: 'text-sky-700 bg-sky-50',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agricultural Operations Overview</h1>
          <p className="text-sm text-slate-500">
            Monitor farm assets, seasonal crops, weather risks, and ML advisory history.
          </p>
        </div>
        <Link
          to="/farms"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800"
        >
          Manage Farms
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <MetricCards items={metrics} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Quick Modules */}
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Decision-Support Modules</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {quickModules.map(({ to, title, desc, icon: Icon, color }) => (
              <Link
                key={to}
                to={to}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-emerald-300 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className={`rounded-xl p-2.5 ${color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-emerald-700" />
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
              </Link>
            ))}
          </div>
        </div>

        {/* Weather & Irrigation Quick Widget */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Field Weather Widget</h2>
            <Link to="/weather-irrigation" className="text-xs font-semibold text-emerald-700 hover:underline">
              Full Outlook
            </Link>
          </div>

          {weather ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {weather.location}, {weather.country} ({weather.source})
                  </p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{weather.temperature_c}°C</p>
                  <p className="text-xs text-slate-600">{weather.condition}</p>
                </div>
                <div className="space-y-1 text-right text-xs text-slate-600">
                  <div className="flex items-center justify-end gap-1">
                    <Droplets className="h-3.5 w-3.5 text-sky-600" />
                    <span>{weather.humidity_pct}% RH</span>
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-amber-600" />
                    <span>Feels {weather.feels_like_c}°C</span>
                  </div>
                  <p>Rain 24h: {weather.rainfall_mm_24h} mm</p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                  {weather.irrigation_action}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-800">{weather.irrigation_advice}</p>
              </div>
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500">Loading weather summary...</p>
          )}
        </div>
      </div>

      {/* Recent Recommendation History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Recommendation History</h2>
            <p className="text-xs text-slate-500">Latest queries logged across ML & advisory modules</p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
            No advisory queries logged yet. Try Crop Recommendation, Fertilizer Guidance, or Disease Screening.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Module</th>
                  <th className="py-2.5 pr-4">Prediction / Output</th>
                  <th className="py-2.5 pr-4">Confidence / Notes</th>
                  <th className="py-2.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          MODULE_BADGES[item.module_type] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.module_type}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-800">{item.prediction_output}</td>
                    <td className="py-3 pr-4 text-slate-600">{item.confidence_or_notes || '—'}</td>
                    <td className="py-3 text-xs text-slate-500">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DisclaimerBanner />
    </div>
  )
}
