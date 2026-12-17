
import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, ArrowRight, ArrowUpRight, Cloud, CloudRain, Droplets,
  FlaskConical, Gauge, History, Leaf, MapPin, Mountain, ScanSearch,
  Sprout, Sun, Thermometer, Wheat
} from 'lucide-react'

import {
  fetchCrops,
  fetchFarms,
  fetchHistory,
  fetchWeather,
  getErrorMessage,
} from '../api/client'

import DisclaimerBanner from '../components/DisclaimerBanner'
import { getSavedUserLocation } from '../utils/location'

const panel =
  'rounded-2xl border border-emerald-200/10 bg-[#103b2b] shadow-[0_8px_28px_rgba(0,0,0,0.18)]'

const muted = 'text-emerald-100/55'

function SectionTitle({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-white">{title}</h2>
        {subtitle && <p className={`mt-1 text-xs ${muted}`}>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

function MetricCard({ title, value, subtitle, icon: Icon, iconColor = '#b7d98b' }) {
  return (
    <div className={`${panel} min-w-0 p-4 transition hover:-translate-y-1 hover:border-emerald-200/25`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100/60">
          {title}
        </p>
        <span className="rounded-xl bg-emerald-200/10 p-2" style={{ color: iconColor }}>
          <Icon size={17} />
        </span>
      </div>

      <p className="mt-3 text-2xl font-extrabold text-white">{value}</p>
      <p className={`mt-1 text-[10px] ${muted}`}>{subtitle}</p>
    </div>
  )
}

function EmptyPanel({ icon: Icon, title, description }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200/15 bg-[#092d20]/60 p-5 text-center">
      <Icon size={24} className="text-emerald-300/65" />
      <p className="mt-3 text-sm font-semibold text-white">{title}</p>
      <p className={`mt-1 max-w-xs text-xs leading-5 ${muted}`}>
        {description}
      </p>
    </div>
  )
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

    async function loadDashboard() {
      setLoading(true)
      setError('')

      try {
        const savedLoc = getSavedUserLocation()
        const weatherQuery = savedLoc?.city
          ? { city: savedLoc.city, save_history: false }
          : savedLoc?.lat != null && savedLoc?.lon != null
            ? { lat: savedLoc.lat, lon: savedLoc.lon, save_history: false }
            : { city: 'Pune', save_history: false }

        const [farmsData, cropsData, historyData, weatherData] =
          await Promise.all([
            fetchFarms(),
            fetchCrops(),
            fetchHistory({ limit: 8 }),
            fetchWeather(weatherQuery),
          ])

        if (!active) return

        setFarms(Array.isArray(farmsData) ? farmsData : [])
        setCrops(Array.isArray(cropsData) ? cropsData : [])
        setHistory(Array.isArray(historyData) ? historyData : [])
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

  const totalAcres = farms.reduce(
    (sum, farm) => sum + Number(farm.area_acres || 0),
    0
  )

  const activeCrops = crops.filter(
    crop => crop.status?.toLowerCase() === 'active'
  ).length

  const otherCrops = Math.max(crops.length - activeCrops, 0)

  const activePercentage = crops.length
    ? Math.round((activeCrops / crops.length) * 100)
    : 0

  const recentHistory = useMemo(
    () => history.slice(0, 5),
    [history]
  )

  const metrics = [
    {
      title: 'Registered Farms',
      value: loading ? '...' : farms.length,
      subtitle: `${totalAcres.toFixed(1)} acres managed`,
      icon: MapPin,
      iconColor: '#b7d98b',
    },
    {
      title: 'Active Crops',
      value: loading ? '...' : activeCrops,
      subtitle: `${crops.length} crop records`,
      icon: Wheat,
      iconColor: '#e2d58b',
    },
    {
      title: 'Advisory Queries',
      value: loading ? '...' : history.length,
      subtitle: 'Recent AI guidance records',
      icon: Activity,
      iconColor: '#8bd9a9',
    },
    {
      title: 'Weather Snapshot',
      value: weather ? `${weather.temperature_c}°C` : loading ? '...' : '—',
      subtitle: weather?.location || 'Weather unavailable',
      icon: Cloud,
      iconColor: '#91d5df',
    },
  ]

  const modules = [
    {
      title: 'Crop Recommendation',
      description: 'Find suitable crops using soil and climate information.',
      icon: Sprout,
      to: '/recommend-crop',
    },
    {
      title: 'Fertilizer Guidance',
      description: 'Get nutrient guidance for better soil management.',
      icon: FlaskConical,
      to: '/fertilizer-guidance',
    },
    {
      title: 'Disease Screening',
      description: 'Screen leaf images for possible plant diseases.',
      icon: ScanSearch,
      to: '/disease-screening',
    },
    {
      title: 'Weather & Irrigation',
      description: 'Check weather conditions and irrigation guidance.',
      icon: CloudRain,
      to: '/weather-irrigation',
    },
  ]

  return (
    <main className="ag-dashboard min-h-screen space-y-5 rounded-2xl bg-[#061e16] p-3 text-emerald-50 sm:space-y-6 sm:p-5 lg:p-6">

      {/* Welcome Banner - Reduced Height */}
      <section className="relative min-h-[170px] overflow-hidden rounded-2xl border border-emerald-100/10 bg-gradient-to-r from-[#42b985] via-[#16845a] to-[#075238] p-5 shadow-xl sm:min-h-[180px] sm:p-6">

        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-lime-200/10 blur-3xl" />

        <div className="pointer-events-none absolute bottom-[-90px] right-[25%] h-56 w-56 rounded-full bg-emerald-100/10 blur-3xl" />

        <div className="relative z-10 flex min-h-[130px] items-center justify-between gap-5 sm:min-h-[140px]">

          <div className="max-w-2xl">

            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wide text-white">
              <Sun size={13} />
              SMART AGRICULTURE PLATFORM
            </div>

            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              Grow smarter.
              <br />
              Farm better.
            </h1>

            <p className="mt-2 max-w-lg text-xs leading-5 text-white/80 sm:text-sm">
              Your intelligent farming workspace for crop insights,
              soil guidance and weather-based decisions.
            </p>

            <div className="mt-4 flex flex-wrap gap-3">

              <Link
                to="/recommend-crop"
                className="dashboard-explore-btn inline-flex items-center gap-2 rounded-xl bg-[#e2f0bd] px-4 py-2.5 text-xs font-bold text-[#17432e] transition hover:bg-white"
              >
                Explore Recommendations
                <ArrowUpRight size={14} />
              </Link>

              <Link
                to="/farms"
                className="dashboard-manage-btn inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Manage Farms
                <ArrowRight size={14} />
              </Link>

            </div>
          </div>

          <div className="hidden h-28 w-28 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/60 lg:flex">
            <Sprout size={72} strokeWidth={0.9} />
          </div>

        </div>
      </section>

      {/* Error Message */}
      {error && (
        <div className="rounded-xl border border-rose-300/20 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Farm Overview */}
      <section>

        <SectionTitle
          title="Farm Overview"
          subtitle="Your agricultural activity at a glance"
          action={
            <span className="rounded-full border border-emerald-200/10 bg-emerald-200/5 px-3 py-1.5 text-[10px] font-semibold text-emerald-200">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-lime-400" />
              LIVE OVERVIEW
            </span>
          }
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(item => (
            <MetricCard key={item.title} {...item} />
          ))}
        </div>

      </section>

      {/* Field Health and Weather */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">

        {/* Field Health */}
        <div className={`${panel} p-5 xl:col-span-2`}>

          <SectionTitle
            title="Field Health Overview"
            subtitle="Your farm records and agricultural activity"
            action={<Gauge size={20} className="text-[#b7d98b]" />}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

            <div className="flex items-center gap-5 rounded-xl bg-[#092d20] p-4">

              <div
                className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#b7d98b ${activePercentage}%, #28543e ${activePercentage}% 100%)`,
                }}
              >
                <div className="flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full bg-[#103b2b]">

                  <span className="text-2xl font-extrabold text-white">
                    {crops.length ? `${activePercentage}%` : '—'}
                  </span>

                  <span className="text-[10px] text-emerald-100/55">
                    Active crops
                  </span>

                </div>
              </div>

              <div>
                <p className="text-sm font-bold text-white">
                  Crop Activity
                </p>

                <p className={`mt-1 text-xs ${muted}`}>
                  {activeCrops} active crop records
                </p>

                <p className={`mt-2 text-xs ${muted}`}>
                  {otherCrops} other records
                </p>

                <Link
                  to="/crops"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#c8e69b]"
                >
                  View crops <ArrowRight size={13} />
                </Link>
              </div>

            </div>

            <div className="flex flex-col justify-center rounded-xl bg-[#092d20] p-5">

              <div className="flex items-center gap-2 text-[#b7d98b]">
                <Mountain size={19} />
                <span className="text-xs font-semibold">
                  Farm Land Summary
                </span>
              </div>

              <p className="mt-3 text-3xl font-extrabold text-white">
                {totalAcres.toFixed(1)}
                <span className="ml-1 text-sm font-medium text-emerald-100/60">
                  acres
                </span>
              </p>

              <p className={`mt-1 text-xs ${muted}`}>
                Across {farms.length} registered farms
              </p>

              <Link
                to="/farms"
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#c8e69b]"
              >
                View farm details <ArrowRight size={13} />
              </Link>

            </div>

          </div>

          <div className="mt-4 rounded-xl border border-emerald-200/10 bg-[#0b3022] p-4">
            <p className="text-xs font-semibold text-emerald-50">
              Field Records
            </p>

            <p className={`mt-1 text-xs leading-5 ${muted}`}>
              {farms.length > 0
                ? `You have ${farms.length} registered farms covering ${totalAcres.toFixed(1)} acres.`
                : 'Add your farm details to start monitoring your fields here.'}
            </p>
          </div>

        </div>

        {/* Weather Today */}
        <div className={`${panel} overflow-hidden`}>

          <div className="bg-gradient-to-br from-[#1a6042] to-[#103b2b] p-5">

            <div className="flex items-center justify-between">

              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-100/65">
                  Weather Today
                </p>

                <h2 className="mt-1 text-base font-bold text-white">
                  Field Conditions
                </h2>
              </div>

              <Sun size={24} className="text-[#e7d987]" />

            </div>

            {weather ? (
              <>
                <p className="mt-5 text-xs text-emerald-100/65">
                  {weather.location}
                  {weather.country ? `, ${weather.country}` : ''}
                </p>

                <div className="mt-1 flex items-center justify-between">

                  <p className="text-5xl font-extrabold tracking-tight text-white">
                    {weather.temperature_c}°
                    <span className="text-2xl">C</span>
                  </p>

                  <Cloud size={48} className="text-emerald-100/75" />

                </div>

                <p className="mt-1 text-xs text-emerald-100/75">
                  {weather.condition}
                </p>
              </>
            ) : (
              <p className="py-8 text-sm text-emerald-100/65">
                {loading ? 'Loading weather...' : 'Weather information unavailable.'}
              </p>
            )}

          </div>

          {weather && (
            <>
              <div className="grid grid-cols-2 gap-3 p-4">

                <div className="rounded-xl bg-[#092d20] p-3">
                  <Droplets size={17} className="text-sky-300" />

                  <p className="mt-2 text-lg font-bold text-white">
                    {weather.humidity_pct}%
                  </p>

                  <p className={`text-[10px] ${muted}`}>
                    Humidity
                  </p>
                </div>

                <div className="rounded-xl bg-[#092d20] p-3">
                  <Thermometer size={17} className="text-amber-300" />

                  <p className="mt-2 text-lg font-bold text-white">
                    {weather.feels_like_c}°
                  </p>

                  <p className={`text-[10px] ${muted}`}>
                    Feels like
                  </p>
                </div>

              </div>

              <div className="mx-4 mb-4 rounded-xl border border-emerald-200/10 bg-emerald-300/5 p-3">

                <p className="text-xs font-bold text-[#c8e69b]">
                  {weather.irrigation_action}
                </p>

                <p className={`mt-1 text-[11px] leading-5 ${muted}`}>
                  {weather.irrigation_advice}
                </p>

                <Link
                  to="/weather-irrigation"
                  className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-[#1b6040] py-2.5 text-xs font-bold text-white hover:bg-[#24764d]"
                >
                  View Weather & Irrigation
                  <ArrowUpRight size={14} />
                </Link>

              </div>
            </>
          )}

        </div>

      </section>

      {/* Soil Health and Crop Distribution */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">

        <div className={`${panel} p-5`}>

          <SectionTitle
            title="Soil Health Summary"
            subtitle="Soil nutrient information"
            action={<Leaf size={20} className="text-[#b7d98b]" />}
          />

          <EmptyPanel
            icon={FlaskConical}
            title="Soil data not available"
            description="Add soil test readings to view nitrogen, phosphorus, potassium and organic matter."
          />

          <Link
            to="/fertilizer-guidance"
            className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-emerald-200/15 py-2.5 text-xs font-semibold text-[#c8e69b] transition hover:bg-emerald-200/10"
          >
            Open Fertilizer Guidance
            <ArrowRight size={14} />
          </Link>

        </div>

        <div className={`${panel} p-5`}>

          <SectionTitle
            title="Crop Distribution"
            subtitle="Your registered crop records"
            action={<Wheat size={20} className="text-[#c8e69b]" />}
          />

          {crops.length === 0 ? (
            <EmptyPanel
              icon={Wheat}
              title="No crop records yet"
              description="Add crops to see your crop activity summary here."
            />
          ) : (
            <div className="flex items-center gap-6 rounded-xl bg-[#092d20] p-4">

              <div
                className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#b7d98b ${activePercentage}%, #d5c66e ${activePercentage}% 100%)`,
                }}
              >
                <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full bg-[#103b2b]">

                  <span className="text-xl font-extrabold text-white">
                    {crops.length}
                  </span>

                  <span className="text-[9px] text-emerald-100/55">
                    Records
                  </span>

                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-3 text-xs">

                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#b7d98b]" />
                  <span className="text-emerald-100/70">Active</span>
                  <strong className="ml-auto text-white">{activeCrops}</strong>
                </div>

                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d5c66e]" />
                  <span className="text-emerald-100/70">Other</span>
                  <strong className="ml-auto text-white">{otherCrops}</strong>
                </div>

              </div>

            </div>
          )}

          <Link
            to="/crops"
            className="mt-4 flex items-center justify-between border-t border-emerald-100/10 pt-4 text-xs font-semibold text-[#c8e69b]"
          >
            View Crop Records
            <ArrowRight size={14} />
          </Link>

        </div>

      </section>

      {/* Smart Farming Tools */}
      <section>

        <SectionTitle
          title="Smart Farming Tools"
          subtitle="Quick access to your agriculture modules"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

          {modules.map(({ title, description, icon: Icon, to }) => (
            <Link
              key={to}
              to={to}
              className={`${panel} dashboard-module-card group p-4 transition hover:-translate-y-1 hover:border-emerald-200/25 hover:bg-[#164a34]`}
            >

              <div className="inline-flex rounded-xl border border-emerald-200/10 bg-emerald-200/10 p-3 text-[#c8e69b]">
                <Icon size={21} />
              </div>

              <h3 className="mt-4 text-sm font-bold text-white">
                {title}
              </h3>

              <p className={`mt-2 min-h-10 text-xs leading-5 ${muted}`}>
                {description}
              </p>

              <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-[#c8e69b]">
                Open module
                <ArrowRight size={13} className="transition group-hover:translate-x-1" />
              </span>

            </Link>
          ))}

        </div>

      </section>

      {/* Recent Advisory Activity */}
      <section className={`${panel} overflow-hidden`}>

        <div className="flex items-center justify-between border-b border-emerald-100/10 p-4">

          <div>
            <h2 className="text-sm font-bold text-white">
              Recent Advisory Activity
            </h2>

            <p className={`mt-1 text-[10px] ${muted}`}>
              Latest AI and agricultural guidance records
            </p>
          </div>

          <History size={19} className="text-[#b7d98b]" />

        </div>

        {recentHistory.length === 0 ? (
          <div className="p-4">
            <EmptyPanel
              icon={History}
              title="No advisory activity yet"
              description="Use Crop Recommendation or Fertilizer Guidance to see your records here."
            />
          </div>
        ) : (
          <div className="divide-y divide-emerald-100/10">

            {recentHistory.map((item, index) => (
              <div
                key={item.id ?? index}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >

                <div className="min-w-0">
                  <p className="text-xs font-semibold capitalize text-emerald-50">
                    {item.module_type}
                  </p>

                  <p className={`mt-1 truncate text-[11px] ${muted}`}>
                    {item.prediction_output}
                  </p>
                </div>

                <span className="text-[10px] text-emerald-100/40">
                  {item.created_at
                    ? new Date(item.created_at).toLocaleDateString()
                    : ''}
                </span>

              </div>
            ))}

          </div>
        )}

      </section>

      <DisclaimerBanner />

    </main>
  )
}
