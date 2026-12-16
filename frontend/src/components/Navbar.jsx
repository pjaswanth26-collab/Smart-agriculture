import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  Bell,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
  Sprout,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'

const QUICK_ROUTES = [
  { label: 'AgroNexa AI Voice', path: '/ai-assistant' },
  { label: 'AI Plant Doctor', path: '/disease-screening' },
  { label: 'Live Weather', path: '/weather-irrigation' },
  { label: 'Smart Irrigation', path: '/smart-irrigation' },
  { label: 'Crop Recommendation', path: '/recommend-crop' },
  { label: 'Soil & Fertilizer', path: '/fertilizer-guidance' },
  { label: 'Market Intelligence', path: '/market-intelligence' },
  { label: 'Government Schemes', path: '/schemes' },
  { label: 'My Farms', path: '/farms' },
  { label: 'Reports & History', path: '/reports' },
  { label: 'Settings', path: '/settings' },
]

export default function Navbar({ onMenuToggle, health, onLogout, unreadCount = 0 }) {
  const navigate = useNavigate()
  const { theme, cycleTheme } = useTheme()
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [query, setQuery] = useState('')
  const [showSearchResults, setShowSearchResults] = useState(false)

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const isHealthy = health?.status === 'healthy'
  const filteredRoutes = query.trim()
    ? QUICK_ROUTES.filter((r) => r.label.toLowerCase().includes(query.trim().toLowerCase()))
    : []

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Menu + Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:hidden"
            aria-label="Toggle navigation"
          >
            <Menu size={20} />
          </button>

          <Link to="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <Sprout size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                  AgroNexa
                </span>
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                  3.0
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-500 dark:text-zinc-400 sm:block">
                Intelligent Farming. Healthier Crops.
              </p>
            </div>
          </Link>
        </div>

        {/* Center: Quick Module Jump Search */}
        <div className="relative hidden max-w-sm flex-1 md:block">
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-800">
            <Search size={15} className="text-slate-400 dark:text-zinc-400" />
            <input
              type="text"
              value={query}
              onFocus={() => setShowSearchResults(true)}
              onBlur={() => setTimeout(() => setShowSearchResults(false), 150)}
              onChange={(e) => {
                setQuery(e.target.value)
                setShowSearchResults(true)
              }}
              placeholder="Jump to module (Weather, Plant Doctor, AI...)"
              className="ml-2 w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none dark:text-zinc-100 dark:placeholder-zinc-400"
            />
          </div>

          {showSearchResults && filteredRoutes.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-40 mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
              {filteredRoutes.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onMouseDown={() => {
                    navigate(item.path)
                    setQuery('')
                    setShowSearchResults(false)
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span>{item.label}</span>
                  <span className="text-[10px] text-slate-400">{item.path}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Connectivity, API Health, Theme Switcher, Notifications, Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
              online
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
            title={online ? 'Internet connection active' : 'Offline mode — cached data only'}
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            <span>{online ? 'Online' : 'Offline'}</span>
          </span>

          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold lg:inline-flex ${
              health === null
                ? 'border-slate-200 bg-slate-100 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                : isHealthy
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
            title={
              health
                ? `DB: ${health.database_connected ? 'OK' : 'Down'} | Crop ML: ${health.crop_model_status}`
                : 'Checking backend...'
            }
          >
            <Activity size={13} />
            <span>{health === null ? 'Connecting' : isHealthy ? 'API Ready' : 'Degraded'}</span>
          </div>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`Theme: ${theme}. Click to switch`}
            title={`Theme: ${theme} (click to switch Light / Dark / System)`}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <ThemeIcon size={15} />
            <span className="hidden capitalize sm:inline">{theme}</span>
          </button>

          <Link
            to="/notifications"
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            aria-label="Logout"
            onClick={onLogout}
            title="Logout"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  )
}
