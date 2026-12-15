
import React from 'react'
import { Activity, Menu, Sprout, Bell, Search } from 'lucide-react'

export default function Navbar({ onMenuToggle, health, onLogout }) {
  const isHealthy = health?.status === 'healthy'

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-100/10 bg-[#0A2B20] shadow-lg shadow-black/10">
      <div className="flex h-[76px] items-center justify-between gap-3 px-4 sm:px-7">

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            className="rounded-xl p-2 text-emerald-100 transition hover:bg-emerald-100/10 lg:hidden"
            aria-label="Toggle navigation"
          >
            <Menu size={21} />
          </button>

          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200/15 bg-[#174C36] text-[#B7D88B]">
            <Sprout size={23} />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-[#E4EEDC]">
                AgroNexa
              </span>
              <span className="rounded-md border border-emerald-200/10 bg-[#174C36] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B7D88B]">
                SmartAgri
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-emerald-100/45 sm:block">
              Smart Agriculture Platform
            </p>
          </div>
        </div>

        <div className="hidden max-w-sm flex-1 items-center rounded-xl border border-emerald-100/10 bg-[#061E16] px-3 py-2.5 md:flex">
          <Search size={16} className="text-emerald-100/40" />
          <span className="ml-2 text-xs text-emerald-100/35">
            Search your farm...
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-semibold ${
              health === null
                ? 'border-emerald-100/10 bg-[#103B2B] text-emerald-100/60'
                : isHealthy
                  ? 'border-emerald-300/15 bg-emerald-400/10 text-[#B7D88B]'
                  : 'border-amber-300/15 bg-amber-400/10 text-amber-200'
            }`}
            title={
              health
                ? `DB: ${health.database_connected ? 'OK' : 'Down'} | Crop ML: ${health.crop_model_status}`
                : 'Checking backend connectivity...'
            }
          >
            <Activity size={14} />
            <span>
              {health === null
                ? 'Connecting...'
                : isHealthy
                  ? 'System Online'
                  : health?.status === 'offline' ? 'Offline' : 'System Degraded'}
            </span>
            <span
              className={`h-2 w-2 rounded-full ${
                isHealthy ? 'bg-lime-400' : 'bg-amber-400'
              }`}
            />
          </div>

          <button
            type="button"
            aria-label="Logout"
            onClick={onLogout}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-100/10 bg-[#103B2B] text-emerald-100/70 transition hover:bg-[#174C36]"
          >
            <span className="text-xs">Exit</span>
          </button>
        </div>
      </div>
    </header>
  )
}
