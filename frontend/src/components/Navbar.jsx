import React from 'react'
import { Activity, Menu, Sprout } from 'lucide-react'

export default function Navbar({ onMenuToggle, health }) {
  const isHealthy = health?.status === 'healthy'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">AgroNexa</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  SmartAgri
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                Smart Agriculture Decision-Support Platform
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              health === null
                ? 'border-slate-200 bg-slate-100 text-slate-600'
                : isHealthy
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
            title={
              health
                ? `DB: ${health.database_connected ? 'OK' : 'Down'} | Crop ML: ${health.crop_model_status}`
                : 'Checking backend connectivity...'
            }
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              {health === null ? 'Connecting...' : isHealthy ? 'API Online' : 'API Offline / Degraded'}
            </span>
          </div>
        </div>
      </div>
    </header>
  )
}
